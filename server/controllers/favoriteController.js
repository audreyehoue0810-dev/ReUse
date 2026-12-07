import { pool } from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';

/**
 * GET /api/favorites
 * Retourne toutes les annonces sauvegardées en favoris par l'utilisateur connecté.
 */
export async function listMyFavorites(req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT i.id, i.user_id, i.category_id, i.title, i.transaction_type, i.price,
              i.item_condition, i.status, i.city, i.latitude, i.longitude,
              i.views_count, i.created_at,
              c.name AS category_name, c.slug AS category_slug,
              u.name AS seller_name, u.avatar_url AS seller_avatar,
              (SELECT image_url FROM item_images WHERE item_id = i.id ORDER BY is_primary DESC, display_order ASC, id ASC LIMIT 1) AS primary_image,
              1 AS is_favorite
       FROM favorites f
       JOIN items i ON i.id = f.item_id
       JOIN categories c ON c.id = i.category_id
       JOIN users u ON u.id = i.user_id
       WHERE f.user_id = ? AND u.is_active = 1
       ORDER BY f.created_at DESC`,
      [req.user.id]
    );

    res.json({
      success: true,
      items: rows.map((row) => ({
        ...row,
        price: Number(row.price),
        is_favorite: true,
      })),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/favorites/:itemId
 * Ajoute ou retire un article des favoris (toggle).
 */
export async function toggleFavorite(req, res, next) {
  try {
    const itemId = Number(req.params.itemId);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      return next(new AppError('Identifiant d’annonce invalide.', 400));
    }

    const [items] = await pool.query('SELECT id FROM items WHERE id = ? LIMIT 1', [itemId]);
    if (items.length === 0) {
      return next(new AppError('Annonce introuvable.', 404));
    }

    const [existing] = await pool.query(
      'SELECT id FROM favorites WHERE user_id = ? AND item_id = ? LIMIT 1',
      [req.user.id, itemId]
    );

    if (existing.length > 0) {
      await pool.query('DELETE FROM favorites WHERE id = ?', [existing[0].id]);
      return res.json({
        success: true,
        is_favorite: false,
        message: 'Retiré des favoris.',
      });
    }

    await pool.query('INSERT INTO favorites (user_id, item_id) VALUES (?, ?)', [
      req.user.id,
      itemId,
    ]);

    res.status(201).json({
      success: true,
      is_favorite: true,
      message: 'Ajouté aux favoris.',
    });
  } catch (error) {
    next(error);
  }
}
