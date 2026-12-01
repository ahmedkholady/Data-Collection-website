import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authenticate, loginRateLimiter } from '../middlewares/auth.middleware.js';

const router = Router();

/**
 * Public routes
 */
router.post('/login', loginRateLimiter, authController.login);
router.post('/logout', authController.logout);

/**
 * Protected session routes
 */
router.get('/me', authenticate, authController.getMe);
router.post('/change-password', authenticate, authController.changePassword);

export default router;
