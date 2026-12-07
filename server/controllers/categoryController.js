import { pool } from '../config/db.js';

/**
 * GET /api/categories
 * Retourne la liste de toutes les catégories avec le nombre d'annonces disponibles.
 */
export async function listCategories(_req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.name, c.slug, c.icon_name,
              COUNT(i.id) AS items_count
       FROM categories c
       LEFT JOIN items i ON i.category_id = c.id AND i.status = 'available'
       GROUP BY c.id, c.name, c.slug, c.icon_name
       ORDER BY c.id ASC`
    );

    res.json({
      success: true,
      categories: rows,
    });
  } catch (error) {
    next(error);
  }
}
