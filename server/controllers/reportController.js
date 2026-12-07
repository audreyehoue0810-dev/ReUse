import { z } from 'zod';
import { pool } from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';

const createReportSchema = z.object({
  target_type: z.enum(['item', 'user']),
  target_id: z.coerce.number().int().positive(),
  reason: z
    .string({ required_error: 'Le motif est requis' })
    .trim()
    .min(3, 'Précise le motif du signalement')
    .max(120),
  details: z.string().trim().max(1000).optional().nullable(),
});

/**
 * POST /api/reports
 * Permet à un utilisateur connecté de signaler une annonce ou un membre.
 */
export async function createReport(req, res, next) {
  try {
    const parsed = createReportSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new AppError(parsed.error.issues?.[0]?.message || 'Signalement invalide.', 400)
      );
    }

    const { target_type, target_id, reason, details } = parsed.data;

    if (target_type === 'user' && target_id === req.user.id) {
      return next(new AppError('Tu ne peux pas te signaler toi-même.', 400));
    }

    const table = target_type === 'item' ? 'items' : 'users';
    const [targets] = await pool.query(`SELECT id FROM ${table} WHERE id = ? LIMIT 1`, [
      target_id,
    ]);
    if (targets.length === 0) {
      return next(new AppError('Cible du signalement introuvable.', 404));
    }

    const [dup] = await pool.query(
      `SELECT id FROM reports
       WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'pending'
       LIMIT 1`,
      [req.user.id, target_type, target_id]
    );
    if (dup.length > 0) {
      return next(new AppError('Tu as déjà signalé cet élément.', 409));
    }

    await pool.query(
      `INSERT INTO reports (reporter_id, target_type, target_id, reason, details)
       VALUES (?, ?, ?, ?, ?)`,
      [req.user.id, target_type, target_id, reason, details || null]
    );

    res.status(201).json({
      success: true,
      message: 'Signalement transmis à l’équipe de modération. Merci !',
    });
  } catch (error) {
    next(error);
  }
}
