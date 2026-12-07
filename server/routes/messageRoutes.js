import { Router } from 'express';
import {
  deleteConversation,
  deleteMessage,
  getConversationMessages,
  listConversations,
  sendMessage,
  startOrGetConversation,
} from '../controllers/messageController.js';
import { protect } from '../middlewares/authMiddleware.js';
import { uploadImage } from '../services/uploadService.js';

const router = Router();

router.use(protect);
router.get('/conversations', listConversations);
router.post('/conversations', startOrGetConversation);
router.get('/conversations/:id', getConversationMessages);
router.delete('/conversations/:id', deleteConversation);
router.post('/conversations/:id', uploadImage.single('image'), sendMessage);
router.delete('/conversations/:id/messages/:messageId', deleteMessage);

export default router;
