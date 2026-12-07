import { Router } from 'express';
import {
  adminDeleteItem,
  createCategory,
  deleteCategory,
  getDashboardStats,
  handleReport,
  listAllItems,
  listAllUsers,
  listReports,
  toggleUserActive,
} from '../controllers/adminController.js';
import { protect, requireAdmin } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(protect, requireAdmin);
router.get('/stats', getDashboardStats);
router.get('/users', listAllUsers);
router.patch('/users/:id/status', toggleUserActive);
router.get('/items', listAllItems);
router.delete('/items/:id', adminDeleteItem);
router.post('/categories', createCategory);
router.delete('/categories/:id', deleteCategory);
router.get('/reports', listReports);
router.patch('/reports/:id', handleReport);

export default router;
