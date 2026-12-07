import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../validators/authValidators.js';

function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, env.jwt.secret, {
    expiresIn: env.jwt.expiresIn,
  });
}

function formatZodError(error) {
  return error.issues?.[0]?.message || 'Données invalides.';
}

/**
 * POST /api/auth/register
 * Crée un nouvel utilisateur avec mot de passe haché (bcrypt) et retourne un JWT.
 */
export async function register(req, res, next) {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new AppError(formatZodError(parsed.error), 400));
    }

    const { name, email, password, city } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const [existing] = await pool.query(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );
    if (existing.length > 0) {
      return next(new AppError('Un compte existe déjà avec cette adresse email.', 409));
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const [result] = await pool.query(
      `INSERT INTO users (name, email, password_hash, city)
       VALUES (?, ?, ?, ?)`,
      [name, normalizedEmail, passwordHash, city || null]
    );

    const [rows] = await pool.query(
      `SELECT id, name, email, avatar_url, bio, phone, city, role, is_active, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [result.insertId]
    );

    const user = rows[0];
    const token = signToken(user);

    res.status(201).json({
      success: true,
      message: 'Compte créé avec succès.',
      token,
      user,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/login
 * Vérifie les identifiants et retourne le token JWT + profil utilisateur.
 */
export async function login(req, res, next) {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new AppError(formatZodError(parsed.error), 400));
    }

    const { email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const [rows] = await pool.query(
      `SELECT id, name, email, password_hash, avatar_url, bio, phone, city, role, is_active, created_at
       FROM users WHERE email = ? LIMIT 1`,
      [normalizedEmail]
    );

    if (rows.length === 0) {
      return next(new AppError('Email ou mot de passe incorrect.', 401));
    }

    const userRecord = rows[0];
    if (!userRecord.is_active) {
      return next(new AppError('Ce compte a été désactivé.', 403));
    }

    const isMatch = await bcrypt.compare(password, userRecord.password_hash);
    if (!isMatch) {
      return next(new AppError('Email ou mot de passe incorrect.', 401));
    }

    const { password_hash: _removed, ...user } = userRecord;
    const token = signToken(user);

    res.json({
      success: true,
      message: 'Connexion réussie.',
      token,
      user,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/auth/me
 * Retourne le profil de l'utilisateur connecté.
 */
export async function getMe(req, res) {
  res.json({
    success: true,
    user: req.user,
  });
}

/**
 * POST /api/auth/forgot-password
 * Génère un jeton temporaire (stocké haché en SHA-256) valable 30 minutes.
 * En mode développement (sans serveur SMTP configuré), retourne le lien de réinitialisation de test.
 */
export async function forgotPassword(req, res, next) {
  try {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new AppError(formatZodError(parsed.error), 400));
    }

    const normalizedEmail = parsed.data.email.toLowerCase();
    const [rows] = await pool.query(
      'SELECT id, email FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );

    // Réponse générique pour ne pas révéler si un email existe en production
    if (rows.length === 0) {
      return res.json({
        success: true,
        message: 'Si cet email est enregistré, une procédure de réinitialisation a été générée.',
      });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    await pool.query(
      `UPDATE users
       SET reset_token = ?, reset_token_expires = DATE_ADD(NOW(), INTERVAL 30 MINUTE)
       WHERE id = ?`,
      [hashedToken, rows[0].id]
    );

    const resetUrl = `${env.clientUrl}/reset-password?token=${rawToken}`;

    const payload = {
      success: true,
      message: 'Lien de réinitialisation généré (valable 30 minutes).',
    };

    if (env.nodeEnv !== 'production') {
      console.log(`[Auth Dev] Lien reset password pour ${normalizedEmail} : ${resetUrl}`);
      payload.devResetUrl = resetUrl;
      payload.devToken = rawToken;
    }

    res.json(payload);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/reset-password
 * Valide le jeton de récupération et met à jour le mot de passe.
 */
export async function resetPassword(req, res, next) {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(new AppError(formatZodError(parsed.error), 400));
    }

    const { token, password } = parsed.data;
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const [rows] = await pool.query(
      `SELECT id FROM users
       WHERE reset_token = ? AND reset_token_expires > NOW()
       LIMIT 1`,
      [hashedToken]
    );

    if (rows.length === 0) {
      return next(new AppError('Lien de réinitialisation invalide ou expiré.', 400));
    }

    const passwordHash = await bcrypt.hash(password, 10);

    await pool.query(
      `UPDATE users
       SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL
       WHERE id = ?`,
      [passwordHash, rows[0].id]
    );

    res.json({
      success: true,
      message: 'Mot de passe mis à jour. Tu peux maintenant te connecter.',
    });
  } catch (error) {
    next(error);
  }
}
