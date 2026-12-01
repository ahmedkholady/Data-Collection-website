import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import healthRouter from './routes/health.routes.js';
import authRouter from './routes/auth.routes.js';
import contactRouter from './routes/contact.routes.js';
import lookupRouter from './routes/lookup.routes.js';
import * as importController from './controllers/import.controller.js';
import { authenticate } from './middlewares/auth.middleware.js';
import { notFoundHandler } from './middlewares/notFoundHandler.js';
import { errorHandler } from './middlewares/errorHandler.js';

const app = express();

// Basic Middleware setup
app.use(
  cors({
    origin: env.CORS_ORIGIN || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: env.JSON_LIMIT }));

// Public Routes (Monitoring, Health, Authentication)
app.use('/api', healthRouter);
app.use('/api/auth', authRouter);

// Protected Routes (Require valid authentication)
app.use('/api', lookupRouter); // Protected via authenticate middleware inside lookupRouter
app.post('/api/import', authenticate, importController.importContacts);
app.get('/api/import/history', authenticate, importController.getImportHistory);
app.use('/api/contacts', authenticate, contactRouter);

// Catch-all 404 Handler for undefined routes
app.use(notFoundHandler);

// Centralized Error Handling Middleware
app.use(errorHandler);

export default app;
