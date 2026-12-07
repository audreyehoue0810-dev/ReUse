import { pool } from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';
import { deleteUploadedImage, saveUploadedImage } from '../services/uploadService.js';
import { createItemSchema, updateItemStatusSchema } from '../validators/itemValidators.js';

function formatZodError(error) {
  return error.issues?.[0]?.message || 'Données invalides.';
}

function parseId(rawId) {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * POST /api/items
 * Crée une annonce avec jusqu'à 5 photos dans une transaction MySQL.
 */
export async function createItem(req, res, next) {
  let connection;
  try {
    const parsed = createItemSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new AppError(formatZodError(parsed.error), 400));
    }

    const files = req.files || [];
    if (files.length === 0) {
      return next(new AppError('Ajoute au moins une photo de ton objet.', 400));
    }

    const data = parsed.data;
    const finalPrice = data.transaction_type === 'sale' ? data.price : 0;

    // Vérifie que la catégorie choisie existe bien
    const [cats] = await pool.query('SELECT id FROM categories WHERE id = ? LIMIT 1', [
      data.category_id,
    ]);
    if (cats.length === 0) {
      return next(new AppError('Catégorie introuvable.', 404));
    }

    // Upload des images avant l'ouverture de la transaction SQL
    const uploadedImages = [];
    for (const file of files) {
      const uploaded = await saveUploadedImage(file, 'items');
      uploadedImages.push(uploaded);
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [insertResult] = await connection.query(
      `INSERT INTO items
       (user_id, category_id, title, description, transaction_type, price, item_condition, status, city, latitude, longitude)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'available', ?, ?, ?)`,
      [
        req.user.id,
        data.category_id,
        data.title,
        data.description,
        data.transaction_type,
        finalPrice,
        data.item_condition,
        data.city,
        data.latitude,
        data.longitude,
      ]
    );

    const itemId = insertResult.insertId;

    for (let idx = 0; idx < uploadedImages.length; idx += 1) {
      const img = uploadedImages[idx];
      await connection.query(
        `INSERT INTO item_images (item_id, image_url, public_id, is_primary, display_order)
         VALUES (?, ?, ?, ?, ?)`,
        [itemId, img.url, img.publicId, idx === 0 ? 1 : 0, idx]
      );
    }

    await connection.commit();

    res.status(201).json({
      success: true,
      message: 'Annonce publiée avec succès !',
      itemId,
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

/**
 * GET /api/items
 * Liste publique des annonces avec recherche, filtres multicritères, tri et distance GPS optionnelle.
 */
export async function listItems(req, res, next) {
  try {
    const {
      q = '',
      category = '',
      type = '',
      condition = '',
      minPrice = '',
      maxPrice = '',
      city = '',
      sort = 'newest',
      lat = '',
      lng = '',
      radius = '',
      userId = '',
      limit = '24',
      offset = '0',
    } = req.query;

    const whereClauses = ["i.status = 'available'"];
    const params = [];

    if (q.trim()) {
      whereClauses.push('(i.title LIKE ? OR i.description LIKE ?)');
      const term = `%${q.trim()}%`;
      params.push(term, term);
    }

    if (category) {
      whereClauses.push('(c.slug = ? OR c.id = ?)');
      params.push(category, Number(category) || 0);
    }

    if (['sale', 'gift', 'exchange'].includes(type)) {
      whereClauses.push('i.transaction_type = ?');
      params.push(type);
    }

    if (['new', 'like_new', 'good', 'fair'].includes(condition)) {
      whereClauses.push('i.item_condition = ?');
      params.push(condition);
    }

    if (minPrice !== '' && !Number.isNaN(Number(minPrice))) {
      whereClauses.push('i.price >= ?');
      params.push(Number(minPrice));
    }

    if (maxPrice !== '' && !Number.isNaN(Number(maxPrice))) {
      whereClauses.push('i.price <= ?');
      params.push(Number(maxPrice));
    }

    if (city.trim()) {
      whereClauses.push('i.city LIKE ?');
      params.push(`%${city.trim()}%`);
    }

    if (userId && parseId(userId)) {
      whereClauses.push('i.user_id = ?');
      params.push(parseId(userId));
    }

    const userLat = lat !== '' && !Number.isNaN(Number(lat)) ? Number(lat) : null;
    const userLng = lng !== '' && !Number.isNaN(Number(lng)) ? Number(lng) : null;
    const hasCoords = userLat !== null && userLng !== null;

    let distanceSelect = 'NULL AS distance_km';
    const selectParams = [];

    if (hasCoords) {
      distanceSelect = `
        CASE
          WHEN i.latitude IS NOT NULL AND i.longitude IS NOT NULL THEN
            ROUND(6371 * ACOS(
              LEAST(1, GREATEST(-1,
                COS(RADIANS(?)) * COS(RADIANS(i.latitude)) * COS(RADIANS(i.longitude) - RADIANS(?))
                + SIN(RADIANS(?)) * SIN(RADIANS(i.latitude))
              ))
            ), 1)
          ELSE NULL
        END AS distance_km`;
      selectParams.push(userLat, userLng, userLat);
    }

    const sortMap = {
      newest: 'i.created_at DESC',
      oldest: 'i.created_at ASC',
      price_asc: 'i.price ASC, i.created_at DESC',
      price_desc: 'i.price DESC, i.created_at DESC',
      popular: 'i.views_count DESC, i.created_at DESC',
      distance: hasCoords ? 'distance_km IS NULL ASC, distance_km ASC' : 'i.created_at DESC',
    };
    const orderBy = sortMap[sort] || sortMap.newest;

    const safeLimit = Math.min(Math.max(Number(limit) || 24, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const havingClause =
      hasCoords && radius !== '' && Number(radius) > 0
        ? 'HAVING distance_km IS NOT NULL AND distance_km <= ?'
        : '';
    const havingParams =
      hasCoords && radius !== '' && Number(radius) > 0 ? [Number(radius)] : [];

    const viewerId = req.user?.id || 0;

    const sql = `
      SELECT i.id, i.user_id, i.category_id, i.title, i.transaction_type, i.price,
             i.item_condition, i.status, i.city, i.latitude, i.longitude,
             i.views_count, i.created_at,
             c.name AS category_name, c.slug AS category_slug,
             u.name AS seller_name, u.avatar_url AS seller_avatar,
             (SELECT image_url FROM item_images WHERE item_id = i.id ORDER BY is_primary DESC, display_order ASC, id ASC LIMIT 1) AS primary_image,
             EXISTS(SELECT 1 FROM favorites f WHERE f.item_id = i.id AND f.user_id = ?) AS is_favorite,
             ${distanceSelect}
      FROM items i
      JOIN categories c ON c.id = i.category_id
      JOIN users u ON u.id = i.user_id
      WHERE ${whereClauses.join(' AND ')} AND u.is_active = 1
      ${havingClause}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?`;

    const allParams = [viewerId, ...selectParams, ...params, ...havingParams, safeLimit, safeOffset];
    const [rows] = await pool.query(sql, allParams);

    res.json({
      success: true,
      items: rows.map((row) => ({
        ...row,
        price: Number(row.price),
        is_favorite: Boolean(row.is_favorite),
      })),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/items/my
 * Liste toutes les annonces de l'utilisateur connecté (tous statuts confondus).
 */
export async function getMyItems(req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT i.id, i.category_id, i.title, i.description, i.transaction_type, i.price,
              i.item_condition, i.status, i.city, i.latitude, i.longitude,
              i.views_count, i.created_at, i.updated_at,
              c.name AS category_name,
              (SELECT image_url FROM item_images WHERE item_id = i.id ORDER BY is_primary DESC, display_order ASC, id ASC LIMIT 1) AS primary_image
       FROM items i
       JOIN categories c ON c.id = i.category_id
       WHERE i.user_id = ?
       ORDER BY i.created_at DESC`,
      [req.user.id]
    );

    res.json({
      success: true,
      items: rows.map((r) => ({ ...r, price: Number(r.price) })),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/items/:id
 * Détails complets d'une annonce, photos, vendeur et statut favori.
 */
export async function getItemById(req, res, next) {
  try {
    const itemId = parseId(req.params.id);
    if (!itemId) {
      return next(new AppError('Identifiant d’annonce invalide.', 400));
    }

    const viewerId = req.user?.id || 0;

    const [rows] = await pool.query(
      `SELECT i.*, c.name AS category_name, c.slug AS category_slug,
              u.name AS seller_name, u.avatar_url AS seller_avatar, u.city AS seller_city,
              u.created_at AS seller_joined_at,
              COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.reviewed_user_id = u.id), 0) AS seller_rating,
              (SELECT COUNT(*) FROM reviews r WHERE r.reviewed_user_id = u.id) AS seller_reviews_count,
              EXISTS(SELECT 1 FROM favorites f WHERE f.item_id = i.id AND f.user_id = ?) AS is_favorite
       FROM items i
       JOIN categories c ON c.id = i.category_id
       JOIN users u ON u.id = i.user_id
       WHERE i.id = ? AND u.is_active = 1
       LIMIT 1`,
      [viewerId, itemId]
    );

    if (rows.length === 0) {
      return next(new AppError('Annonce introuvable.', 404));
    }

    const item = rows[0];

    // Incrémente les vues uniquement si ce n'est pas le propriétaire
    if (item.user_id !== viewerId) {
      await pool.query('UPDATE items SET views_count = views_count + 1 WHERE id = ?', [itemId]);
      item.views_count += 1;
    }

    const [images] = await pool.query(
      `SELECT id, image_url, is_primary, display_order
       FROM item_images
       WHERE item_id = ?
       ORDER BY is_primary DESC, display_order ASC, id ASC`,
      [itemId]
    );

    res.json({
      success: true,
      item: {
        ...item,
        price: Number(item.price),
        seller_rating: Number(item.seller_rating),
        is_favorite: Boolean(item.is_favorite),
        images,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/items/:id
 * Met à jour une annonce existante (réservé au propriétaire).
 */
export async function updateItem(req, res, next) {
  let connection;
  try {
    const itemId = parseId(req.params.id);
    if (!itemId) {
      return next(new AppError('Identifiant d’annonce invalide.', 400));
    }

    const [existingRows] = await pool.query('SELECT * FROM items WHERE id = ? LIMIT 1', [
      itemId,
    ]);
    if (existingRows.length === 0) {
      return next(new AppError('Annonce introuvable.', 404));
    }
    if (existingRows[0].user_id !== req.user.id && req.user.role !== 'ADMIN') {
      return next(new AppError('Tu ne peux modifier que tes propres annonces.', 403));
    }

    const parsed = createItemSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new AppError(formatZodError(parsed.error), 400));
    }

    const data = parsed.data;
    const finalPrice = data.transaction_type === 'sale' ? data.price : 0;

    // Identifiants de photos existantes à supprimer (envoyés en JSON string ou tableau)
    let removedIds = [];
    if (req.body.removedImageIds) {
      try {
        const raw =
          typeof req.body.removedImageIds === 'string'
            ? JSON.parse(req.body.removedImageIds)
            : req.body.removedImageIds;
        if (Array.isArray(raw)) {
          removedIds = raw.map(Number).filter((n) => Number.isInteger(n) && n > 0);
        }
      } catch {
        return next(new AppError('Format invalide pour les photos supprimées.', 400));
      }
    }

    const [currentImages] = await pool.query(
      'SELECT id, image_url, public_id FROM item_images WHERE item_id = ?',
      [itemId]
    );
    const remainingImages = currentImages.filter((img) => !removedIds.includes(img.id));
    const newFiles = req.files || [];

    if (remainingImages.length + newFiles.length === 0) {
      return next(new AppError('L’annonce doit conserver au moins une photo.', 400));
    }
    if (remainingImages.length + newFiles.length > 5) {
      return next(new AppError('Maximum 5 photos par annonce.', 400));
    }

    const uploadedImages = [];
    for (const file of newFiles) {
      uploadedImages.push(await saveUploadedImage(file, 'items'));
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    await connection.query(
      `UPDATE items
       SET category_id = ?, title = ?, description = ?, transaction_type = ?,
           price = ?, item_condition = ?, city = ?, latitude = ?, longitude = ?
       WHERE id = ?`,
      [
        data.category_id,
        data.title,
        data.description,
        data.transaction_type,
        finalPrice,
        data.item_condition,
        data.city,
        data.latitude,
        data.longitude,
        itemId,
      ]
    );

    // Suppression des images retirées
    const toDelete = currentImages.filter((img) => removedIds.includes(img.id));
    if (toDelete.length > 0) {
      await connection.query('DELETE FROM item_images WHERE item_id = ? AND id IN (?)', [
        itemId,
        toDelete.map((img) => img.id),
      ]);
    }

    // Insertion des nouvelles images
    let orderStart = remainingImages.length;
    for (const img of uploadedImages) {
      await connection.query(
        `INSERT INTO item_images (item_id, image_url, public_id, is_primary, display_order)
         VALUES (?, ?, ?, 0, ?)`,
        [itemId, img.url, img.publicId, orderStart]
      );
      orderStart += 1;
    }

    // Garantit qu'il existe toujours une photo principale
    await connection.query('UPDATE item_images SET is_primary = 0 WHERE item_id = ?', [itemId]);
    await connection.query(
      `UPDATE item_images SET is_primary = 1
       WHERE id = (SELECT sub.id FROM (SELECT id FROM item_images WHERE item_id = ? ORDER BY display_order ASC, id ASC LIMIT 1) AS sub)`,
      [itemId]
    );

    await connection.commit();

    // Nettoyage des fichiers supprimés après commit réussi
    for (const img of toDelete) {
      await deleteUploadedImage(img.image_url, img.public_id);
    }

    res.json({
      success: true,
      message: 'Annonce mise à jour avec succès.',
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

/**
 * PATCH /api/items/:id/status
 * Permet au vendeur de changer la disponibilité de son article.
 * Si l'article passe en indisponible ('archived') ou terminé, les commandes ouvertes sont informées.
 */
export async function updateItemStatus(req, res, next) {
  let connection;
  try {
    const itemId = parseId(req.params.id);
    if (!itemId) {
      return next(new AppError('Identifiant d’annonce invalide.', 400));
    }

    const parsed = updateItemStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new AppError(formatZodError(parsed.error), 400));
    }

    const nextStatus = parsed.data.status;

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      'SELECT id, user_id, title FROM items WHERE id = ? LIMIT 1',
      [itemId]
    );
    if (rows.length === 0) {
      await connection.rollback();
      return next(new AppError('Annonce introuvable.', 404));
    }
    if (rows[0].user_id !== req.user.id && req.user.role !== 'ADMIN') {
      await connection.rollback();
      return next(new AppError('Action non autorisée.', 403));
    }

    await connection.query('UPDATE items SET status = ? WHERE id = ?', [nextStatus, itemId]);

    if (nextStatus === 'archived') {
      const [openTxs] = await connection.query(
        `SELECT id, buyer_id, status
         FROM transactions
         WHERE item_id = ? AND status IN ('pending', 'accepted')`,
        [itemId]
      );

      if (openTxs.length > 0) {
        await connection.query(
          `UPDATE transactions
           SET status = CASE WHEN status = 'pending' THEN 'rejected' ELSE 'cancelled' END
           WHERE item_id = ? AND status IN ('pending', 'accepted')`,
          [itemId]
        );

        const io = req.app.get('io');
        for (const tx of openTxs) {
          const [notifRes] = await connection.query(
            `INSERT INTO notifications (user_id, type, title, content, link)
             VALUES (?, 'status_update', ?, ?, '/transactions')`,
            [
              tx.buyer_id,
              'Article plus disponible',
              `Désolé, l’article « ${rows[0].title} » n’est plus disponible.`,
            ]
          );
          if (io) {
            io.to(`user:${tx.buyer_id}`).emit('notification:new', {
              id: notifRes.insertId,
              type: 'status_update',
              title: 'Article plus disponible',
              content: `Désolé, l’article « ${rows[0].title} » n’est plus disponible.`,
              link: '/transactions',
              is_read: 0,
              created_at: new Date().toISOString(),
            });
          }
        }
      }
    }

    await connection.commit();

    res.json({
      success: true,
      message:
        nextStatus === 'archived'
          ? 'Article marqué comme plus disponible.'
          : 'Statut de disponibilité mis à jour.',
      status: nextStatus,
    });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    next(error);
  } finally {
    if (connection) connection.release();
  }
}

/**
 * DELETE /api/items/:id
 * Supprime définitivement une annonce et ses photos associées.
 */
export async function deleteItem(req, res, next) {
  try {
    const itemId = parseId(req.params.id);
    if (!itemId) {
      return next(new AppError('Identifiant d’annonce invalide.', 400));
    }

    const [rows] = await pool.query('SELECT user_id FROM items WHERE id = ? LIMIT 1', [
      itemId,
    ]);
    if (rows.length === 0) {
      return next(new AppError('Annonce introuvable.', 404));
    }
    if (rows[0].user_id !== req.user.id && req.user.role !== 'ADMIN') {
      return next(new AppError('Tu ne peux supprimer que tes propres annonces.', 403));
    }

    const [images] = await pool.query(
      'SELECT image_url, public_id FROM item_images WHERE item_id = ?',
      [itemId]
    );

    await pool.query('DELETE FROM items WHERE id = ?', [itemId]);

    for (const img of images) {
      await deleteUploadedImage(img.image_url, img.public_id);
    }

    res.json({
      success: true,
      message: 'Annonce supprimée.',
    });
  } catch (error) {
    next(error);
  }
}
