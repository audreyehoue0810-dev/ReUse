import { Router } from 'express';
import { listMyFavorites, toggleFavorite } from '../controllers/favoriteController.js';
import { protect } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(protect);
router.get('/', listMyFavorites);
router.post('/:itemId', toggleFavorite);

export default router;
