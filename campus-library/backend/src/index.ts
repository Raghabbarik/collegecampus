import { createApp } from './app';
import { campusBotManager } from './bot/campusBot';
import { env, getIntegrationConfigStatus } from './config/env';

const app = createApp();

const server = app.listen(env.port, () => {
  const status = getIntegrationConfigStatus();
  console.log(`[Campus Library API] Listening on http://localhost:${env.port}`);
  console.log(
    `[Integrations] Supabase: ${status.supabaseConfigured ? 'configured' : 'MISSING CREDENTIALS'} | Telegram Bot: ${status.telegramBotConfigured ? 'configured' : 'pending credentials'}`,
  );

  campusBotManager.start().catch((err) => {
    console.error('[TelegramBot] Startup error:', err);
  });
});

async function shutdown(signal: string) {
  console.log(`[Server] Received ${signal}, shutting down gracefully...`);
  await campusBotManager.stop().catch(() => {});
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
