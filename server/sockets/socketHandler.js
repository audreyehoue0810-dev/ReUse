import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { pool } from '../config/db.js';

/**
 * Initialise l'authentification JWT et les rooms Socket.IO pour la messagerie
 * et les notifications en temps réel.
 */
export function initSocketIO(io) {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentification Socket requise'));
      }
      const decoded = jwt.verify(token, env.jwt.secret);
      const [rows] = await pool.query(
        'SELECT id, name, is_active FROM users WHERE id = ? LIMIT 1',
        [decoded.id]
      );
      if (rows.length === 0 || !rows[0].is_active) {
        return next(new Error('Utilisateur invalide'));
      }
      socket.user = rows[0];
      next();
    } catch {
      next(new Error('Token Socket invalide'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user.id;
    socket.join(`user:${userId}`);

    socket.on('conversation:join', async (conversationId) => {
      const convId = Number(conversationId);
      if (!Number.isInteger(convId) || convId <= 0) return;

      const [rows] = await pool.query(
        'SELECT id FROM conversations WHERE id = ? AND (user1_id = ? OR user2_id = ?) LIMIT 1',
        [convId, userId, userId]
      );
      if (rows.length > 0) {
        socket.join(`conversation:${convId}`);
      }
    });

    socket.on('conversation:leave', (conversationId) => {
      const convId = Number(conversationId);
      if (Number.isInteger(convId) && convId > 0) {
        socket.leave(`conversation:${convId}`);
      }
    });
  });
}
