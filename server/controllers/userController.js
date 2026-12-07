import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';
import { deleteUploadedImage, saveUploadedImage } from '../services/uploadService.js';
import {
  updateProfileSchema,
  changePasswordSchema,
} from '../validators/authValidators.js';

/**
 * GET /api/users/:id
 * Retourne le profil public d'un utilisateur (sans données privées comme email/téléphone),
 * ainsi que ses statistiques d'annonces et sa note moyenne.
 */
export async function getPublicProfile(req, res, next) {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return next(new AppError('Identifiant utilisateur invalide.', 400));
    }

    const [users] = await pool.query(
      `SELECT id, name, avatar_url, bio, city, role, created_at
       FROM users
       WHERE id = ? AND is_active = 1
       LIMIT 1`,
      [userId]
    );

    if (users.length === 0) {
      return next(new AppError('Utilisateur introuvable.', 404));
    }

    const [itemStats] = await pool.query(
      `SELECT COUNT(*) AS active_listings
       FROM items
       WHERE user_id = ? AND status = 'available'`,
      [userId]
    );

    const [reviewStats] = await pool.query(
      `SELECT COUNT(*) AS total_reviews, COALESCE(ROUND(AVG(rating), 1), 0) AS average_rating
       FROM reviews
       WHERE reviewed_user_id = ?`,
      [userId]
    );

    const [reviews] = await pool.query(
      `SELECT r.id, r.rating, r.comment, r.created_at,
              u.id AS reviewer_id, u.name AS reviewer_name, u.avatar_url AS reviewer_avatar
       FROM reviews r
       JOIN users u ON u.id = r.reviewer_id
       WHERE r.reviewed_user_id = ?
       ORDER BY r.created_at DESC
       LIMIT 10`,
      [userId]
    );

    res.json({
      success: true,
      user: {
        ...users[0],
        active_listings: itemStats[0].active_listings,
        total_reviews: reviewStats[0].total_reviews,
        average_rating: Number(reviewStats[0].average_rating),
      },
      reviews,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/users/me
 * Met à jour les informations personnelles de l'utilisateur connecté.
 */
export async function updateMyProfile(req, res, next) {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new AppError(parsed.error.issues?.[0]?.message || 'Données invalides.', 400)
      );
    }

    const { name, bio, phone, city } = parsed.data;

    await pool.query(
      `UPDATE users
       SET name = ?, bio = ?, phone = ?, city = ?
       WHERE id = ?`,
      [name, bio || null, phone || null, city || null, req.user.id]
    );

    const [rows] = await pool.query(
      `SELECT id, name, email, avatar_url, bio, phone, city, role, is_active, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [req.user.id]
    );

    res.json({
      success: true,
      message: 'Profil mis à jour avec succès.',
      user: rows[0],
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/users/me/avatar
 * Met à jour la photo de profil (Cloudinary ou stockage local sécurisé).
 */
export async function updateMyAvatar(req, res, next) {
  try {
    if (!req.file) {
      return next(new AppError('Sélectionne une image (JPG, PNG ou WebP).', 400));
    }

    const [[prevUser]] = await pool.query('SELECT avatar_url FROM users WHERE id = ? LIMIT 1', [
      req.user.id,
    ]);

    const uploaded = await saveUploadedImage(req.file, 'avatars');

    await pool.query('UPDATE users SET avatar_url = ? WHERE id = ?', [
      uploaded.url,
      req.user.id,
    ]);

    if (prevUser?.avatar_url && prevUser.avatar_url.startsWith('/uploads/')) {
      await deleteUploadedImage(prevUser.avatar_url);
    }

    const [rows] = await pool.query(
      `SELECT id, name, email, avatar_url, bio, phone, city, role, is_active, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [req.user.id]
    );

    res.json({
      success: true,
      message: 'Photo de profil mise à jour.',
      storage: uploaded.storage,
      user: rows[0],
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/users/me/avatar
 * Supprime la photo de profil de l'utilisateur connecté.
 */
export async function deleteMyAvatar(req, res, next) {
  try {
    const [[prevUser]] = await pool.query('SELECT avatar_url FROM users WHERE id = ? LIMIT 1', [
      req.user.id,
    ]);

    await pool.query('UPDATE users SET avatar_url = NULL WHERE id = ?', [req.user.id]);

    if (prevUser?.avatar_url && prevUser.avatar_url.startsWith('/uploads/')) {
      await deleteUploadedImage(prevUser.avatar_url);
    }

    const [rows] = await pool.query(
      `SELECT id, name, email, avatar_url, bio, phone, city, role, is_active, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [req.user.id]
    );

    res.json({
      success: true,
      message: 'Photo de profil supprimée.',
      user: rows[0],
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/users/me/password
 * Modifie le mot de passe après vérification de l'ancien mot de passe.
 */
export async function changeMyPassword(req, res, next) {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new AppError(parsed.error.issues?.[0]?.message || 'Données invalides.', 400)
      );
    }

    const { currentPassword, newPassword } = parsed.data;

    const [rows] = await pool.query(
      'SELECT password_hash FROM users WHERE id = ? LIMIT 1',
      [req.user.id]
    );

    const isValid = await bcrypt.compare(currentPassword, rows[0].password_hash);
    if (!isValid) {
      return next(new AppError('Le mot de passe actuel est incorrect.', 400));
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [
      newHash,
      req.user.id,
    ]);

    res.json({
      success: true,
      message: 'Mot de passe modifié avec succès.',
    });
  } catch (error) {
    next(error);
  }
}
