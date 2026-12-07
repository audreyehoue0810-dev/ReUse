import { Router } from 'express';
import { createReview } from '../controllers/transactionController.js';
import { protect } from '../middlewares/authMiddleware.js';

const router = Router();

router.post('/', protect, createReview);

export default router;
