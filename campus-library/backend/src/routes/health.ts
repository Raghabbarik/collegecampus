import { Router, Request, Response } from 'express';
import { campusBotManager } from '../bot/campusBot';
import { getIntegrationConfigStatus } from '../config/env';
import { checkSupabaseHealth } from '../config/supabase';
import { getConfiguredChannelSettings } from '../services/channelService';

const healthRouter = Router();

healthRouter.get('/', async (_req: Request, res: Response) => {
  const integrations = getIntegrationConfigStatus();
  const [supabaseHealth, channelSettings] = await Promise.all([
    checkSupabaseHealth(),
    getConfiguredChannelSettings(),
  ]);
  const botStatus = campusBotManager.getStatus();

  const overallStatus =
    supabaseHealth.connected && integrations.jwtConfigured ? 'healthy' : 'degraded';
  const httpStatus = supabaseHealth.connected ? 200 : 503;

  res.status(httpStatus).json({
    status: overallStatus,
    service: 'campus-library-api',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    environment: process.env.NODE_ENV || 'development',
    integrations: {
      jwtAuth: {
        configured: integrations.jwtConfigured,
      },
      supabase: supabaseHealth,
      telegramBot: {
        configured: integrations.telegramBotConfigured,
        running: botStatus.running,
        mode: botStatus.mode,
        username: botStatus.username,
        status: botStatus.running ? 'connected' : integrations.telegramBotConfigured ? 'configured' : 'missing_credentials',
      },
      telegramChannel: {
        configured: Boolean(channelSettings.channelId),
        channelId: channelSettings.channelId || null,
        status: channelSettings.channelId ? 'configured' : 'missing_credentials',
      },
    },
  });
});

export { healthRouter };
