import { pool } from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';
import { finalizeDueAcceptancesForUser } from './messageController.js';
import {
  createReviewSchema,
  createTransactionSchema,
  respondTransactionSchema,
} from '../validators/transactionValidators.js';

function formatZodError(error) {
  return error.issues?.[0]?.message || 'Données invalides.';
}

/**
 * Crée une notification en base (et l'émet en temps réel via Socket.IO si disponible).
 */
async function createNotification(db, { userId, type, title, content, link }, io = null) {
  const [res] = await db.query(
    `INSERT INTO notifications (user_id, type, title, content, link)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, type, title, content, link || null]
  );

  if (io) {
    io.to(`user:${userId}`).emit('notification:new', {
      id: res.insertId,
      type,
      title,
      content,
      link,
      is_read: 0,
      created_at: new Date().toISOString(),
    });
  }
}

function formatFCFA(n) {
  return Number(n || 0).toLocaleString('fr-FR');
}

const CONVERSATION_REPLY_DELAY_MS = 1400;
const CONCLUSION_ACCEPT_DELAY_MS = 10000;
const DIRECT_BUY_DELAY_MS = 2000;
const pendingConversationInits = new Map();
const activeAutoAcceptTimers = new Map();

function roundPriceNice(n) {
  const num = Number(n || 0);
  if (num >= 2000) return Math.round(num / 100) * 100;
  return Math.max(100, Math.round(num));
}

async function findOrCreateConversationId(userA, userB, itemId) {
  const [u1, u2] = [Math.min(userA, userB), Math.max(userA, userB)];
  const lockKey = `${u1}:${u2}:${itemId}`;
  if (pendingConversationInits.has(lockKey)) {
    return pendingConversationInits.get(lockKey);
  }

  const task = (async () => {
    const [existingConvs] = await pool.query(
      'SELECT id FROM conversations WHERE user1_id = ? AND user2_id = ? AND item_id = ? ORDER BY id ASC LIMIT 1',
      [u1, u2, itemId]
    );
    if (existingConvs[0]?.id) {
      return existingConvs[0].id;
    }
    const [createdConv] = await pool.query(
      'INSERT INTO conversations (item_id, user1_id, user2_id) VALUES (?, ?, ?)',
      [itemId, u1, u2]
    );
    return createdConv.insertId;
  })();

  pendingConversationInits.set(lockKey, task);
  try {
    return await task;
  } finally {
    pendingConversationInits.delete(lockKey);
  }
}

/**
 * Ouvre/récupère la conversation liée à l'article, publie le récapitulatif de l'offre
 * côté acheteur (si envoyé depuis la fiche article), puis déclenche sous quelques secondes
 * (au plus tard 20s) la validation du vendeur démo dans la Messagerie pour passer à l'achat.
 */
async function syncTransactionToMessaging({
  io,
  reqUser,
  item,
  txId,
  type,
  finalPrice,
  exchangeDescription,
  buyerMessage,
  source,
}) {
  const convId = await findOrCreateConversationId(reqUser.id, item.user_id, item.id);

  if (source === 'chat') {
    return convId;
  }

  const extraNote = buyerMessage ? `\n« ${buyerMessage} »` : '';
  const buyerChatText =
    type === 'offer'
      ? `Bonjour, je vous propose ${formatFCFA(finalPrice)} FCFA pour « ${item.title} ».${extraNote}`
      : type === 'buy'
      ? `Bonjour, je souhaite acheter « ${item.title} » au prix affiché (${formatFCFA(finalPrice)} FCFA).${extraNote}`
      : type === 'gift_request'
      ? `Bonjour, je suis intéressé(e) par le don « ${item.title} ».${extraNote}`
      : `Bonjour, je propose un échange pour « ${item.title} »${
          exchangeDescription ? ` : ${exchangeDescription}` : ''
        }.${extraNote}`;

  const [buyerMsgInsert] = await pool.query(
    'INSERT INTO messages (conversation_id, sender_id, content, is_assistant) VALUES (?, ?, ?, 0)',
    [convId, reqUser.id, buyerChatText]
  );
  await pool.query('UPDATE conversations SET last_message_at = NOW() WHERE id = ?', [convId]);

  if (io) {
    io.to(`conversation:${convId}`).emit('message:new', {
      id: buyerMsgInsert.insertId,
      conversation_id: convId,
      sender_id: reqUser.id,
      sender_name: reqUser.name,
      sender_avatar: reqUser.avatar_url,
      content: buyerChatText,
      image_url: null,
      is_assistant: false,
      is_read: 0,
      created_at: new Date().toISOString(),
    });
  }

  const [sellerRows] = await pool.query(
    'SELECT id, name, email, avatar_url FROM users WHERE id = ? LIMIT 1',
    [item.user_id]
  );
  const seller = sellerRows[0];
  if (!seller) return convId;

  const isDemoSeller = Boolean(seller.email && seller.email.toLowerCase().endsWith('@reuse.ci'));
  const cityLabel = item.city || 'Abidjan';

  const [[sellerTurnsRow]] = await pool.query(
    'SELECT COUNT(*) AS cnt FROM messages WHERE conversation_id = ? AND is_assistant = 1',
    [convId]
  );
  const hasPriorDiscussion = Number(sellerTurnsRow?.cnt || 0) > 0;

  if (activeAutoAcceptTimers.has(txId)) {
    clearTimeout(activeAutoAcceptTimers.get(txId));
    activeAutoAcceptTimers.delete(txId);
  }

  const pushSellerMessage = async ({ content, nextStatus = null }) => {
    const [itemNow] = await pool.query('SELECT status FROM items WHERE id = ? LIMIT 1', [item.id]);
    if (!itemNow.length || itemNow[0].status !== 'available') return;

    if (nextStatus) {
      await pool.query("UPDATE transactions SET status = ? WHERE id = ? AND status = 'pending'", [
        nextStatus,
        txId,
      ]);
    }

    const [replyInsert] = await pool.query(
      'INSERT INTO messages (conversation_id, sender_id, content, is_assistant) VALUES (?, ?, ?, 1)',
      [convId, seller.id, content]
    );
    await pool.query('UPDATE conversations SET last_message_at = NOW() WHERE id = ?', [convId]);

    const assistantMsg = {
      id: replyInsert.insertId,
      conversation_id: convId,
      sender_id: seller.id,
      sender_name: seller.name,
      sender_avatar: seller.avatar_url,
      content,
      image_url: null,
      is_assistant: true,
      is_read: 0,
      created_at: new Date().toISOString(),
    };

    const notifTitle =
      nextStatus === 'accepted'
        ? `Offre acceptée (${seller.name})`
        : `Message de ${seller.name}`;

    await createNotification(
      pool,
      {
        userId: reqUser.id,
        type: nextStatus === 'accepted' ? 'transaction' : 'message',
        title: notifTitle,
        content: content.slice(0, 120),
        link: nextStatus === 'accepted' ? `/checkout/${txId}` : `/messages?conversationId=${convId}`,
      },
      io
    );

    if (io) {
      io.to(`conversation:${convId}`).emit('message:new', assistantMsg);
      io.to(`user:${reqUser.id}`).emit('message:notify', {
        conversationId: convId,
        message: assistantMsg,
      });
      if (nextStatus) {
        const payload = { conversationId: convId, transactionId: txId, status: nextStatus };
        io.to(`conversation:${convId}`).emit('transaction:updated', payload);
        io.to(`user:${reqUser.id}`).emit('transaction:updated', payload);
        io.to(`user:${seller.id}`).emit('transaction:updated', payload);
      }
    }
  };

  const runSyncReply = async () => {
    try {
      if (type === 'offer') {
        const listed = Number(item.price || 0);
        const offered = Number(finalPrice || 0);
        const ratio = listed > 0 ? offered / listed : 1;
        const counter = roundPriceNice((offered + listed) / 2);
        const floorCounter = roundPriceNice(listed * 0.65);

        if (isDemoSeller && hasPriorDiscussion && ratio >= 0.65) {
          await pushSellerMessage({
            content: `Bien reçu ! Votre proposition de ${formatFCFA(offered)} FCFA pour « ${item.title} » a été envoyée, veuillez patienter un instant.`,
            nextStatus: null,
          });
          if (!process.env.VERCEL) {
            const acceptTimer = setTimeout(async () => {
              activeAutoAcceptTimers.delete(txId);
              await pushSellerMessage({
                content: `Parfait, votre offre de ${formatFCFA(offered)} FCFA pour « ${item.title} » est acceptée ! Vous allez être redirigé vers la page de paiement pour finaliser.`,
                nextStatus: 'accepted',
              });
            }, CONCLUSION_ACCEPT_DELAY_MS);
            activeAutoAcceptTimers.set(txId, acceptTimer);
          }
          return;
        }

        if (ratio >= 0.85) {
          await pushSellerMessage({
            content: `Bonjour ! Merci pour votre proposition de ${formatFCFA(offered)} FCFA pour « ${item.title} ». C’est un bon prix ! On peut conclure là-dessus — confirmez-moi simplement « ok » ou dites-moi si la remise vers ${cityLabel} vous convient pour finaliser.`,
          });
        } else if (ratio >= 0.65) {
          await pushSellerMessage({
            content: `Bonjour ! Merci pour l’intérêt. Pour « ${item.title} » (affiché à ${formatFCFA(listed)} FCFA), ${formatFCFA(offered)} FCFA fait un peu juste mais reste négociable : je peux vous le laisser à ${formatFCFA(counter)} FCFA, ça vous convient ?`,
          });
        } else {
          await pushSellerMessage({
            content: `Bonjour ! ${formatFCFA(offered)} FCFA est un peu bas par rapport au prix de « ${item.title} » (${formatFCFA(listed)} FCFA). Mon prix de négociation commence autour de ${formatFCFA(floorCounter)} FCFA — proposez un montant dans cette zone et on conclut !`,
          });
        }
        return;
      }

      if (type === 'buy') {
        if (isDemoSeller) {
          if (process.env.VERCEL) {
            await pushSellerMessage({
              content: `Votre demande d’achat pour « ${item.title} » (${formatFCFA(finalPrice)} FCFA) est acceptée. Vous pouvez finaliser la commande !`,
              nextStatus: 'accepted',
            });
          } else {
            await pushSellerMessage({
              content: `Bonjour ! Parfait pour l’achat direct de « ${item.title} » à ${formatFCFA(finalPrice)} FCFA. Je confirme tout de suite !`,
            });
            const buyTimer = setTimeout(async () => {
              activeAutoAcceptTimers.delete(txId);
              await pushSellerMessage({
                content: `Votre demande d’achat pour « ${item.title} » est acceptée. Vous pouvez finaliser la commande !`,
                nextStatus: 'accepted',
              });
            }, DIRECT_BUY_DELAY_MS);
            activeAutoAcceptTimers.set(txId, buyTimer);
          }
        } else {
          await pushSellerMessage({
            content: `Bonjour ! Votre demande d’achat pour « ${item.title} » a bien été transmise à ${seller.name}.`,
          });
        }
        return;
      }

      await pushSellerMessage({
        content: `Bonjour ! Votre demande concernant « ${item.title} » a bien été reçue. Discutons ici des modalités vers ${cityLabel} !`,
      });
    } catch {
      // Silencieux en arrière-plan
    }
  };

  if (process.env.VERCEL) {
    await runSyncReply();
  } else {
    setTimeout(runSyncReply, CONVERSATION_REPLY_DELAY_MS);
  }

  return convId;
}

/**
 * POST /api/transactions
 * Initie un achat, une offre de négociation, une demande de don ou un échange.
 */
export async function createTransaction(req, res, next) {
  try {
    const parsed = createTransactionSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new AppError(formatZodError(parsed.error), 400));
    }

    const { item_id, type, proposed_price, exchange_item_id, exchange_description, message, source } =
      parsed.data;

    const [items] = await pool.query(
      'SELECT id, user_id, title, transaction_type, price, status, city FROM items WHERE id = ? LIMIT 1',
      [item_id]
    );

    if (items.length === 0) {
      return next(new AppError('Annonce introuvable.', 404));
    }

    const item = items[0];
    if (item.user_id === req.user.id) {
      return next(new AppError('Tu ne peux pas initier une transaction sur ta propre annonce.', 400));
    }
    if (item.status !== 'available') {
      return next(new AppError('Cet article n’est plus disponible.', 400));
    }

    // Vérifie la cohérence entre le type d'annonce et le type de transaction
    if (item.transaction_type === 'sale' && !['buy', 'offer'].includes(type)) {
      return next(new AppError('Pour une vente, choisis Achat ou Offre de prix.', 400));
    }
    if (item.transaction_type === 'gift' && type !== 'gift_request') {
      return next(new AppError('Pour un don, utilise une demande de don.', 400));
    }
    if (item.transaction_type === 'exchange' && type !== 'exchange') {
      return next(new AppError('Pour cette annonce, propose un échange.', 400));
    }

    if (exchange_item_id) {
      const [exItems] = await pool.query(
        'SELECT id, user_id, status FROM items WHERE id = ? LIMIT 1',
        [exchange_item_id]
      );
      if (exItems.length === 0 || exItems[0].user_id !== req.user.id) {
        return next(new AppError('L’article proposé en échange ne t’appartient pas.', 403));
      }
      if (exItems[0].status !== 'available') {
        return next(new AppError('L’article proposé en échange doit être disponible.', 400));
      }
    }

    const [dup] = await pool.query(
      `SELECT id, status, type FROM transactions
       WHERE item_id = ? AND buyer_id = ? AND status IN ('pending', 'accepted')
       LIMIT 1`,
      [item_id, req.user.id]
    );
    if (dup.length > 0) {
      const existingTx = dup[0];
      if (existingTx.status === 'accepted') {
        return next(
          new AppError('Une transaction est déjà acceptée sur cet article. Finalise-la dans Négociations.', 409)
        );
      }

      if (type === 'offer' || type === 'buy') {
        const updatedPrice = type === 'buy' ? Number(item.price) : proposed_price;
        await pool.query(
          `UPDATE transactions
           SET type = ?, proposed_price = ?, message = ?
           WHERE id = ?`,
          [type, updatedPrice, message || null, existingTx.id]
        );

        await createNotification(
          pool,
          {
            userId: item.user_id,
            type: 'transaction',
            title: type === 'buy' ? 'Demande d’achat directe' : 'Offre de négociation mise à jour',
            content: `${req.user.name} propose ${Number(updatedPrice).toLocaleString('fr-FR')} FCFA pour "${item.title}".`,
            link: '/transactions',
          },
          req.app.get('io')
        );

        const convId = await syncTransactionToMessaging({
          io: req.app.get('io'),
          reqUser: req.user,
          item,
          txId: existingTx.id,
          type,
          finalPrice: updatedPrice,
          exchangeDescription: null,
          buyerMessage: message,
          source,
        });

        return res.json({
          success: true,
          message: `Ton offre de ${Number(updatedPrice).toLocaleString('fr-FR')} FCFA a été envoyée ! Poursuis la discussion avec le vendeur en Messagerie.`,
          transactionId: existingTx.id,
          conversationId: convId,
        });
      }

      return next(
        new AppError('Tu as déjà une proposition en cours sur cet article.', 409)
      );
    }

    const finalPrice = type === 'buy' ? Number(item.price) : proposed_price;

    const [insertRes] = await pool.query(
      `INSERT INTO transactions
       (item_id, buyer_id, seller_id, type, proposed_price, exchange_item_id, exchange_description, message, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        item_id,
        req.user.id,
        item.user_id,
        type,
        finalPrice,
        exchange_item_id || null,
        exchange_description || null,
        message || null,
      ]
    );

    const actionText = {
      buy: `veut acheter "${item.title}"`,
      offer: `propose ${Number(finalPrice).toLocaleString('fr-FR')} FCFA pour "${item.title}"`,
      gift_request: `demande le don "${item.title}"`,
      exchange: `propose un échange pour "${item.title}"`,
    }[type];

    await createNotification(
      pool,
      {
        userId: item.user_id,
        type: 'transaction',
        title: 'Nouvelle proposition reçue',
        content: `${req.user.name} ${actionText}.`,
        link: '/transactions',
      },
      req.app.get('io')
    );

    const convId = await syncTransactionToMessaging({
      io: req.app.get('io'),
      reqUser: req.user,
      item,
      txId: insertRes.insertId,
      type,
      finalPrice,
      exchangeDescription: exchange_description,
      buyerMessage: message,
      source,
    });

    res.status(201).json({
      success: true,
      message:
        type === 'buy'
          ? 'Demande d’achat envoyée ! Validation en cours...'
          : 'Bien reçu ! Ta proposition a été envoyée en Messagerie, poursuis l’échange avec le vendeur.',
      transactionId: insertRes.insertId,
      conversationId: convId,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/transactions
 * Retourne les transactions reçues (vendeur) et envoyées (acheteur/demandeur).
 */
export async function listMyTransactions(req, res, next) {
  try {
    const userId = req.user.id;
    await finalizeDueAcceptancesForUser(userId);
    const [rows] = await pool.query(
      `SELECT t.*,
              i.title AS item_title, i.price AS item_price, i.transaction_type AS item_type,
              i.status AS item_status,
              (SELECT image_url FROM item_images WHERE item_id = i.id ORDER BY is_primary DESC, display_order ASC, id ASC LIMIT 1) AS item_image,
              ex.title AS exchange_item_title,
              buyer.name AS buyer_name, buyer.avatar_url AS buyer_avatar,
              seller.name AS seller_name, seller.avatar_url AS seller_avatar,
              EXISTS(SELECT 1 FROM reviews r WHERE r.transaction_id = t.id AND r.reviewer_id = ?) AS has_reviewed
       FROM transactions t
       JOIN items i ON i.id = t.item_id
       LEFT JOIN items ex ON ex.id = t.exchange_item_id
       JOIN users buyer ON buyer.id = t.buyer_id
       JOIN users seller ON seller.id = t.seller_id
       WHERE t.buyer_id = ? OR t.seller_id = ?
       ORDER BY t.created_at DESC`,
      [userId, userId, userId]
    );

    const formatted = rows.map((row) => ({
      ...row,
      item_price: Number(row.item_price),
      proposed_price: row.proposed_price !== null ? Number(row.proposed_price) : null,
      has_reviewed: Boolean(row.has_reviewed),
    }));

    res.json({
      success: true,
      received: formatted.filter((t) => t.seller_id === userId),
      sent: formatted.filter((t) => t.buyer_id === userId),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/transactions/:id/respond
 * Le vendeur accepte ou refuse une proposition en attente.
 */
export async function respondToTransaction(req, res, next) {
  let connection;
  try {
    const txId = Number(req.params.id);
    if (!Number.isInteger(txId) || txId <= 0) {
      return next(new AppError('Transaction invalide.', 400));
    }

    const parsed = respondTransactionSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new AppError(formatZodError(parsed.error), 400));
    }

    const { decision } = parsed.data;

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT t.*, i.title AS item_title, i.status AS item_status
       FROM transactions t
       JOIN items i ON i.id = t.item_id
       WHERE t.id = ?
       LIMIT 1`,
      [txId]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return next(new AppError('Transaction introuvable.', 404));
    }

    const tx = rows[0];
    if (tx.seller_id !== req.user.id) {
      await connection.rollback();
      return next(new AppError('Seul le propriétaire de l’annonce peut répondre.', 403));
    }
    if (tx.status !== 'pending') {
      await connection.rollback();
      return next(new AppError('Cette proposition a déjà été traitée.', 400));
    }
    if (decision === 'accepted' && tx.item_status !== 'available') {
      await connection.rollback();
      return next(new AppError('Cet article n’est plus disponible.', 400));
    }

    await connection.query('UPDATE transactions SET status = ? WHERE id = ?', [decision, txId]);

    if (decision === 'accepted') {
      await connection.query("UPDATE items SET status = 'reserved' WHERE id = ?", [tx.item_id]);
      // Refuse automatiquement les autres offres concurrentes sur le même article
      await connection.query(
        "UPDATE transactions SET status = 'rejected' WHERE item_id = ? AND id != ? AND status = 'pending'",
        [tx.item_id, txId]
      );
    }

    await createNotification(
      connection,
      {
        userId: tx.buyer_id,
        type: 'status_update',
        title: decision === 'accepted' ? 'Proposition acceptée !' : 'Proposition refusée',
        content:
          decision === 'accepted'
            ? `Bonne nouvelle : ta proposition pour "${tx.item_title}" a été acceptée.`
            : `Ta proposition pour "${tx.item_title}" n’a pas été retenue.`,
        link: '/transactions',
      },
      req.app.get('io')
    );

    await connection.commit();

    res.json({
      success: true,
      message: decision === 'accepted' ? 'Proposition acceptée.' : 'Proposition refusée.',
    });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

/**
 * PATCH /api/transactions/:id/complete
 * Clôture une transaction acceptée une fois l'objet remis.
 */
export async function completeTransaction(req, res, next) {
  let connection;
  try {
    const txId = Number(req.params.id);
    if (!Number.isInteger(txId) || txId <= 0) {
      return next(new AppError('Transaction invalide.', 400));
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT t.*, i.title AS item_title
       FROM transactions t
       JOIN items i ON i.id = t.item_id
       WHERE t.id = ? LIMIT 1`,
      [txId]
    );
    if (rows.length === 0) {
      await connection.rollback();
      return next(new AppError('Transaction introuvable.', 404));
    }

    const tx = rows[0];
    if (tx.buyer_id !== req.user.id && tx.seller_id !== req.user.id) {
      await connection.rollback();
      return next(new AppError('Accès non autorisé.', 403));
    }
    if (tx.status !== 'accepted') {
      await connection.rollback();
      return next(new AppError('Seule une transaction acceptée peut être terminée.', 400));
    }

    await connection.query("UPDATE transactions SET status = 'completed' WHERE id = ?", [txId]);
    await connection.query("UPDATE items SET status = 'completed' WHERE id = ?", [tx.item_id]);
    if (tx.exchange_item_id) {
      await connection.query("UPDATE items SET status = 'completed' WHERE id = ?", [
        tx.exchange_item_id,
      ]);
    }

    const otherUserId = req.user.id === tx.buyer_id ? tx.seller_id : tx.buyer_id;
    await createNotification(
      connection,
      {
        userId: otherUserId,
        type: 'status_update',
        title: 'Transaction terminée',
        content: `La remise de "${tx.item_title}" a été confirmée. Tu peux maintenant laisser un avis !`,
        link: '/transactions',
      },
      req.app.get('io')
    );

    await connection.commit();
    res.json({ success: true, message: 'Transaction marquée comme terminée.' });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

/**
 * PATCH /api/transactions/:id/cancel
 * L'acheteur peut annuler sa demande. Si elle était acceptée, l'annonce redevient disponible.
 */
export async function cancelTransaction(req, res, next) {
  let connection;
  try {
    const txId = Number(req.params.id);
    if (!Number.isInteger(txId) || txId <= 0) {
      return next(new AppError('Transaction invalide.', 400));
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query('SELECT * FROM transactions WHERE id = ? LIMIT 1', [
      txId,
    ]);
    if (rows.length === 0) {
      await connection.rollback();
      return next(new AppError('Transaction introuvable.', 404));
    }

    const tx = rows[0];
    if (tx.buyer_id !== req.user.id) {
      await connection.rollback();
      return next(new AppError('Seul le demandeur peut annuler cette demande.', 403));
    }
    if (!['pending', 'accepted'].includes(tx.status)) {
      await connection.rollback();
      return next(new AppError('Impossible d’annuler cette transaction.', 400));
    }

    await connection.query("UPDATE transactions SET status = 'cancelled' WHERE id = ?", [txId]);
    if (tx.status === 'accepted') {
      await connection.query("UPDATE items SET status = 'available' WHERE id = ?", [tx.item_id]);
    }

    await connection.commit();
    res.json({ success: true, message: 'Demande annulée.' });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

/**
 * POST /api/reviews
 * Laisse une note (1..5) et un commentaire après une transaction terminée.
 */
export async function createReview(req, res, next) {
  try {
    const parsed = createReviewSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new AppError(formatZodError(parsed.error), 400));
    }

    const { transaction_id, rating, comment } = parsed.data;
    const [txRows] = await pool.query('SELECT * FROM transactions WHERE id = ? LIMIT 1', [
      transaction_id,
    ]);
    if (txRows.length === 0) {
      return next(new AppError('Transaction introuvable.', 404));
    }

    const tx = txRows[0];
    if (tx.status !== 'completed') {
      return next(new AppError('Tu pourras évaluer une fois la transaction terminée.', 400));
    }
    if (tx.buyer_id !== req.user.id && tx.seller_id !== req.user.id) {
      return next(new AppError('Tu ne participes pas à cette transaction.', 403));
    }

    const reviewedUserId = tx.buyer_id === req.user.id ? tx.seller_id : tx.buyer_id;

    const [existing] = await pool.query(
      'SELECT id FROM reviews WHERE transaction_id = ? AND reviewer_id = ? LIMIT 1',
      [transaction_id, req.user.id]
    );
    if (existing.length > 0) {
      return next(new AppError('Tu as déjà évalué cette transaction.', 409));
    }

    await pool.query(
      `INSERT INTO reviews (transaction_id, reviewer_id, reviewed_user_id, rating, comment)
       VALUES (?, ?, ?, ?, ?)`,
      [transaction_id, req.user.id, reviewedUserId, rating, comment || null]
    );

    res.status(201).json({
      success: true,
      message: 'Merci pour ton évaluation !',
    });
  } catch (error) {
    next(error);
  }
}
