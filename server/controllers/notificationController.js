import { pool } from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';

/**
 * GET /api/notifications
 * Retourne les notifications de l'utilisateur connecté et le compteur non lu.
 */
export async function listNotifications(req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT id, type, title, content, link, is_read, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );

    const unreadCount = rows.filter((n) => !n.is_read).length;

    res.json({
      success: true,
      unreadCount,
      notifications: rows.map((n) => ({ ...n, is_read: Boolean(n.is_read) })),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/notifications/:id/read
 */
export async function markNotificationRead(req, res, next) {
  try {
    const notifId = Number(req.params.id);
    if (!Number.isInteger(notifId) || notifId <= 0) {
      return next(new AppError('Notification invalide.', 400));
    }

    await pool.query(
      'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
      [notifId, req.user.id]
    );

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/notifications/read-all
 */
export async function markAllNotificationsRead(req, res, next) {
  try {
    await pool.query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
}
