import { Router } from 'express';
import * as lookupController from '../controllers/lookup.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

const router = Router();

/**
 * Lookup Endpoints for contact dropdowns and forms (Protected)
 * GET /api/cities
 * GET /api/sources
 * GET /api/activity-types
 */
router.get('/cities', authenticate, lookupController.getCities);
router.get('/sources', authenticate, lookupController.getSources);
router.get('/activity-types', authenticate, lookupController.getActivityTypes);

export default router;
