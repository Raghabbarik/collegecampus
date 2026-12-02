import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import { webhookCallback } from 'grammy';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { campusBotManager } from './bot/campusBot';
import { authRouter } from './routes/auth';
import { healthRouter } from './routes/health';
import { adminRouter } from './routes/admin';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));

  app.get('/', (_req, res) => {
    res.json({
      name: 'Campus Library API',
      version: '1.0.0',
      health: '/api/health',
    });
  });

  app.post('/api/telegram/webhook', (req, res, next) => {
    const bot = campusBotManager.getBot();
    if (!bot) {
      res.status(503).json({ error: 'Telegram bot is not initialized.' });
      return;
    }
    const handler = webhookCallback(bot, 'express', {
      secretToken: env.telegramWebhookSecret || undefined,
    });
    handler(req, res).catch(next);
  });

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
