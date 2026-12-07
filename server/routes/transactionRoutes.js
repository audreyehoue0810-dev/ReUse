import { Router } from 'express';
import {
  cancelTransaction,
  completeTransaction,
  createTransaction,
  listMyTransactions,
  respondToTransaction,
} from '../controllers/transactionController.js';
import { protect } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(protect);
router.get('/', listMyTransactions);
router.post('/', createTransaction);
router.patch('/:id/respond', respondToTransaction);
router.patch('/:id/complete', completeTransaction);
router.patch('/:id/cancel', cancelTransaction);

export default router;
