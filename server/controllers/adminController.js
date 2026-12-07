import { z } from 'zod';
import { pool } from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';
import { deleteUploadedImage } from '../services/uploadService.js';

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Nom trop court').max(80),
  icon_name: z.string().trim().min(2).max(50).default('Tag'),
});

function toSlug(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/**
 * GET /api/admin/stats
 */
export async function getDashboardStats(_req, res, next) {
  try {
    const [[userStats]] = await pool.query(
      'SELECT COUNT(*) AS total_users, SUM(is_active = 1) AS active_users FROM users'
    );
    const [[itemStats]] = await pool.query(
      `SELECT COUNT(*) AS total_items,
              SUM(status = 'available') AS available_items,
              SUM(status = 'completed') AS completed_items,
              SUM(transaction_type = 'sale') AS sale_items,
              SUM(transaction_type = 'gift') AS gift_items,
              SUM(transaction_type = 'exchange') AS exchange_items
       FROM items`
    );
    const [[txStats]] = await pool.query(
      `SELECT COUNT(*) AS total_transactions,
              SUM(status = 'completed') AS completed_transactions
       FROM transactions`
    );
    const [[reportStats]] = await pool.query(
      "SELECT COUNT(*) AS pending_reports FROM reports WHERE status = 'pending'"
    );

    res.json({
      success: true,
      stats: {
        total_users: Number(userStats.total_users),
        active_users: Number(userStats.active_users || 0),
        total_items: Number(itemStats.total_items),
        available_items: Number(itemStats.available_items || 0),
        completed_items: Number(itemStats.completed_items || 0),
        sale_items: Number(itemStats.sale_items || 0),
        gift_items: Number(itemStats.gift_items || 0),
        exchange_items: Number(itemStats.exchange_items || 0),
        total_transactions: Number(txStats.total_transactions),
        completed_transactions: Number(txStats.completed_transactions || 0),
        pending_reports: Number(reportStats.pending_reports || 0),
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/admin/users
 */
export async function listAllUsers(_req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.city, u.role, u.is_active, u.created_at,
              (SELECT COUNT(*) FROM items i WHERE i.user_id = u.id) AS items_count
       FROM users u
       ORDER BY u.created_at DESC`
    );
    res.json({ success: true, users: rows });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/admin/users/:id/status
 */
export async function toggleUserActive(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return next(new AppError('Utilisateur invalide.', 400));
    }
    if (targetId === req.user.id) {
      return next(new AppError('Tu ne peux pas désactiver ton propre compte administrateur.', 400));
    }

    const [rows] = await pool.query('SELECT is_active FROM users WHERE id = ? LIMIT 1', [
      targetId,
    ]);
    if (rows.length === 0) {
      return next(new AppError('Utilisateur introuvable.', 404));
    }

    const nextActive = rows[0].is_active ? 0 : 1;
    await pool.query('UPDATE users SET is_active = ? WHERE id = ?', [nextActive, targetId]);

    res.json({
      success: true,
      is_active: Boolean(nextActive),
      message: nextActive ? 'Compte réactivé.' : 'Compte suspendu.',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/admin/items
 */
export async function listAllItems(_req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT i.id, i.title, i.transaction_type, i.price, i.status, i.city, i.created_at,
              c.name AS category_name, u.name AS seller_name, u.email AS seller_email
       FROM items i
       JOIN categories c ON c.id = i.category_id
       JOIN users u ON u.id = i.user_id
       ORDER BY i.created_at DESC`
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
 * DELETE /api/admin/items/:id
 */
export async function adminDeleteItem(req, res, next) {
  try {
    const itemId = Number(req.params.id);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      return next(new AppError('Annonce invalide.', 400));
    }

    const [images] = await pool.query(
      'SELECT image_url, public_id FROM item_images WHERE item_id = ?',
      [itemId]
    );
    const [del] = await pool.query('DELETE FROM items WHERE id = ?', [itemId]);
    if (del.affectedRows === 0) {
      return next(new AppError('Annonce introuvable.', 404));
    }

    for (const img of images) {
      await deleteUploadedImage(img.image_url, img.public_id);
    }

    res.json({ success: true, message: 'Annonce supprimée par modération.' });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/admin/categories
 */
export async function createCategory(req, res, next) {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new AppError(parsed.error.issues?.[0]?.message || 'Données invalides.', 400));
    }

    const { name, icon_name } = parsed.data;
    const slug = toSlug(name);

    const [dup] = await pool.query(
      'SELECT id FROM categories WHERE slug = ? OR name = ? LIMIT 1',
      [slug, name]
    );
    if (dup.length > 0) {
      return next(new AppError('Cette catégorie existe déjà.', 409));
    }

    const [result] = await pool.query(
      'INSERT INTO categories (name, slug, icon_name) VALUES (?, ?, ?)',
      [name, slug, icon_name]
    );

    res.status(201).json({
      success: true,
      category: { id: result.insertId, name, slug, icon_name, items_count: 0 },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/admin/categories/:id
 */
export async function deleteCategory(req, res, next) {
  try {
    const catId = Number(req.params.id);
    if (!Number.isInteger(catId) || catId <= 0) {
      return next(new AppError('Catégorie invalide.', 400));
    }

    const [[countRow]] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM items WHERE category_id = ?',
      [catId]
    );
    if (countRow.cnt > 0) {
      return next(
        new AppError(
          'Impossible de supprimer une catégorie qui contient encore des annonces.',
          400
        )
      );
    }

    await pool.query('DELETE FROM categories WHERE id = ?', [catId]);
    res.json({ success: true, message: 'Catégorie supprimée.' });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/admin/reports
 */
export async function listReports(_req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT r.*, u.name AS reporter_name,
              CASE WHEN r.target_type = 'item' THEN (SELECT title FROM items WHERE id = r.target_id)
                   ELSE (SELECT name FROM users WHERE id = r.target_id)
              END AS target_label
       FROM reports r
       JOIN users u ON u.id = r.reporter_id
       ORDER BY FIELD(r.status, 'pending', 'reviewed', 'resolved', 'dismissed'), r.created_at DESC`
    );

    res.json({ success: true, reports: rows });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/admin/reports/:id
 * Traite un signalement : change le statut et peut archiver l'annonce ou suspendre le compte ciblé.
 */
export async function handleReport(req, res, next) {
  try {
    const reportId = Number(req.params.id);
    const { status, action = 'none' } = req.body;

    if (!['reviewed', 'resolved', 'dismissed'].includes(status)) {
      return next(new AppError('Statut de signalement invalide.', 400));
    }

    const [rows] = await pool.query('SELECT * FROM reports WHERE id = ? LIMIT 1', [reportId]);
    if (rows.length === 0) {
      return next(new AppError('Signalement introuvable.', 404));
    }

    const report = rows[0];
    await pool.query('UPDATE reports SET status = ? WHERE id = ?', [status, reportId]);

    if (action === 'archive_item' && report.target_type === 'item') {
      await pool.query("UPDATE items SET status = 'archived' WHERE id = ?", [report.target_id]);
    } else if (action === 'suspend_user' && report.target_type === 'user') {
      if (report.target_id !== req.user.id) {
        await pool.query('UPDATE users SET is_active = 0 WHERE id = ?', [report.target_id]);
      }
    }

    res.json({ success: true, message: 'Signalement mis à jour.' });
  } catch (error) {
    next(error);
  }
}
