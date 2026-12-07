import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Server as SocketIOServer } from 'socket.io';
import { env } from './config/env.js';
import { testDbConnection } from './config/db.js';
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
  new Set([env.clientUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'].filter(Boolean))
);

// Configuration de Socket.IO (prêt pour la messagerie et les notifications à l'étape 6)
const io = new SocketIOServer(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

app.set('io', io);

// Middlewares de sécurité et parsing
app.use(
  helmet({
    // Autorise le chargement des images locales (/uploads) par le frontend React
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: ALLOWED_ORIGINS,
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Dossier statique pour le stockage local de secours (quand Cloudinary n'est pas configuré)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
// Assets de démonstration locaux (disponibles même hors ligne pour le jury)
app.use('/demo-assets', express.static(path.join(__dirname, 'assets', 'demo')));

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

initSocketIO(io);

// Gestion des erreurs
app.use(notFoundHandler);
app.use(errorHandler);

server.listen(env.port, async () => {
  console.log(`\n[ReUse Server] Démarré sur http://localhost:${env.port}`);
  const dbStatus = await testDbConnection();
  if (dbStatus.connected) {
    console.log('[MySQL] Connexion réussie à la base', env.db.name);
  } else {
    console.warn('[MySQL] Non connecté :', dbStatus.message);
    console.warn('[MySQL] Importe server/database/schema.sql et vérifie server/.env');
  }
});
