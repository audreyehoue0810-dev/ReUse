import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Server as SocketIOServer } from 'socket.io';
import { env } from './config/env.js';
import { testDbConnection } from './config/db.js';
import { ensureDatabaseReady } from './database/autoInit.js';
import { getUploadedImageFromDb, LOCAL_UPLOADS_DIR } from './services/uploadService.js';
import healthRoutes from './routes/healthRoutes.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import itemRoutes from './routes/itemRoutes.js';
import favoriteRoutes from './routes/favoriteRoutes.js';
import transactionRoutes from './routes/transactionRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { initSocketIO } from './sockets/socketHandler.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

const ALLOWED_ORIGINS = Array.from(
  new Set(
    [
      env.clientUrl,
      process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
      process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : '',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ].filter(Boolean)
  )
);

function isOriginAllowed(origin, callback) {
  if (!origin) return callback(null, true);
  if (ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
  if (process.env.VERCEL && origin.endsWith('.vercel.app')) return callback(null, true);
  return callback(null, false);
}

const io = new SocketIOServer(server, {
  cors: {
    origin: isOriginAllowed,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

app.set('io', io);

// Middlewares de sécurité et parsing
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: isOriginAllowed,
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Dossiers statiques (uploads locaux + /tmp Vercel + photos stockées en base MySQL + photos de démonstration)
app.use('/uploads', express.static(LOCAL_UPLOADS_DIR));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.get('/uploads/:folder/:filename', async (req, res, next) => {
  try {
    const folder = String(req.params.folder || '').replace(/[^a-z0-9_-]/gi, '');
    const filename = String(req.params.filename || '').replace(/[^a-z0-9._-]/gi, '');
    if (!folder || !filename) return next();

    await ensureDatabaseReady();
    const record = await getUploadedImageFromDb(`${folder}/${filename}`);
    if (!record) return next();

    res.setHeader('Content-Type', record.mime_type || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.send(record.data);
  } catch (err) {
    return next(err);
  }
});
app.use('/demo-assets', express.static(path.join(__dirname, 'assets', 'demo')));

// Auto-initialisation MySQL (utile dès la première requête sur une base Cloud vide)
app.use('/api', async (_req, _res, next) => {
  await ensureDatabaseReady();
  next();
});

// Routes API
app.use('/api', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/admin', adminRoutes);

const isDirectServerExecution =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (!process.env.VERCEL && isDirectServerExecution) {
  initSocketIO(io);
}

// Gestion des erreurs
app.use(notFoundHandler);
app.use(errorHandler);

if (!process.env.VERCEL && isDirectServerExecution) {
  server.listen(env.port, async () => {
    console.log(`\n[ReUse Server] Démarré sur http://localhost:${env.port}`);
    await ensureDatabaseReady();
    const dbStatus = await testDbConnection();
    if (dbStatus.connected) {
      console.log('[MySQL] Connexion réussie à la base', env.db.name);
    } else {
      console.warn('[MySQL] Non connecté :', dbStatus.message);
      console.warn('[MySQL] Importe server/database/schema.sql et vérifie server/.env');
    }
  });
}

export { app, ensureDatabaseReady };
export default app;
