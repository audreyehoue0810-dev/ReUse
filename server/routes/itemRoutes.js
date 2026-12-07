import { Router } from 'express';
import {
  createItem,
  listItems,
  getMyItems,
  getItemById,
  updateItem,
  updateItemStatus,
  deleteItem,
} from '../controllers/itemController.js';
import { optionalAuth, protect } from '../middlewares/authMiddleware.js';
import { uploadImage } from '../services/uploadService.js';

const router = Router();

router.get('/', optionalAuth, listItems);
router.get('/my', protect, getMyItems);
router.get('/:id', optionalAuth, getItemById);

router.post('/', protect, uploadImage.array('images', 5), createItem);
router.put('/:id', protect, uploadImage.array('images', 5), updateItem);
router.patch('/:id/status', protect, updateItemStatus);
router.delete('/:id', protect, deleteItem);

export default router;
