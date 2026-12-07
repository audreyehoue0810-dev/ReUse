import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { pool } from '../config/db.js';
import { AppError } from './errorHandler.js';

/**
 * Vérifie le token JWT envoyé dans l'en-tête Authorization: Bearer <token>
 * et charge les informations sécurisées de l'utilisateur dans req.user.
 */
export async function protect(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next(new AppError('Authentification requise. Connecte-toi pour continuer.', 401));
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, env.jwt.secret);

    const [rows] = await pool.query(
      `SELECT id, name, email, avatar_url, bio, phone, city, latitude, longitude, role, is_active, created_at
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [decoded.id]
    );

    if (rows.length === 0) {
      return next(new AppError('Compte utilisateur introuvable.', 401));
    }

    const user = rows[0];
    if (!user.is_active) {
      return next(new AppError('Ce compte a été désactivé par un administrateur.', 403));
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return next(new AppError('Ta session a expiré. Reconnecte-toi.', 401));
    }
    if (error.name === 'JsonWebTokenError') {
      return next(new AppError('Jeton d’authentification invalide.', 401));
    }
    next(error);
  }
}

/**
 * Middleware optionnel : attache req.user si un Bearer token valide est fourni,
 * mais laisse passer la requête sans erreur pour les visiteurs anonymes.
 */
export async function optionalAuth(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next();
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, env.jwt.secret);

    const [rows] = await pool.query(
      `SELECT id, name, email, avatar_url, role, is_active
       FROM users
       WHERE id = ? AND is_active = 1
       LIMIT 1`,
      [decoded.id]
    );

    if (rows.length > 0) {
      req.user = rows[0];
    }
  } catch {
    // En auth optionnelle, un token expiré/invalide ne bloque pas la consultation publique
  }
  next();
}

/**
 * Restreint l'accès aux administrateurs uniquement.
 */
export function requireAdmin(req, _res, next) {
  if (!req.user || req.user.role !== 'ADMIN') {
    return next(new AppError('Accès réservé aux administrateurs.', 403));
  }
  next();
}
