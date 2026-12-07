import mysql from 'mysql2/promise';
import { env } from './env.js';

/**
 * Pool de connexions MySQL réutilisable (compatible MySQL local et bases Cloud SSL).
 */
export const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.name,
  ...(env.db.ssl ? { ssl: { rejectUnauthorized: false } } : {}),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
});

/**
 * Vérifie que la connexion à MySQL est opérationnelle.
 */
export async function testDbConnection() {
  try {
    const connection = await pool.getConnection();
    await connection.ping();
    connection.release();
    return { connected: true, message: 'Connexion MySQL active' };
  } catch (error) {
    const details =
      error?.message ||
      error?.code ||
      (Array.isArray(error?.errors) ? error.errors.map((e) => e.message || e.code).join(', ') : '') ||
      'Erreur de connexion MySQL';
    return { connected: false, message: details };
  }
}
