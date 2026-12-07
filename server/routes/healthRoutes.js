import { Router } from 'express';
import { testDbConnection } from '../config/db.js';

const router = Router();

/**
 * GET /api/health
 * Permet de vérifier que l'API Express et la base MySQL répondent correctement.
 */
router.get('/health', async (_req, res) => {
  const dbStatus = await testDbConnection();

  res.status(dbStatus.connected ? 200 : 503).json({
    success: true,
    service: 'ReUse API',
    timestamp: new Date().toISOString(),
    database: dbStatus,
  });
});

export default router;
