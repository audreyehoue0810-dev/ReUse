import { Router } from 'express';
import {
  getPublicProfile,
  updateMyProfile,
  updateMyAvatar,
  deleteMyAvatar,
  changeMyPassword,
} from '../controllers/userController.js';
import { protect } from '../middlewares/authMiddleware.js';
import { uploadImage } from '../services/uploadService.js';

const router = Router();

// Important : placer les routes /me/* AVANT /:id pour éviter que "me" soit lu comme un ID
router.put('/me', protect, updateMyProfile);
router.put('/me/avatar', protect, uploadImage.single('avatar'), updateMyAvatar);
router.delete('/me/avatar', protect, deleteMyAvatar);
router.put('/me/password', protect, changeMyPassword);
router.get('/:id', getPublicProfile);

export default router;
