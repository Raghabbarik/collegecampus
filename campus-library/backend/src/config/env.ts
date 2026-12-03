import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  JWT_SECRET: z.string().optional().or(z.literal('')),
  JWT_EXPIRES_IN: z.string().default('8h'),
  SUPABASE_URL: z.string().url().optional().or(z.literal('')),
  SUPABASE_ANON_KEY: z.string().optional().or(z.literal('')),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().or(z.literal('')),
  SUPABASE_STORAGE_BUCKET: z.string().min(1).default('study-materials'),
  TELEGRAM_BOT_TOKEN: z.string().optional().or(z.literal('')),
  TELEGRAM_CHANNEL_ID: z.string().optional().or(z.literal('')),
  TELEGRAM_WEBHOOK_SECRET: z.string().optional().or(z.literal('')),
  TELEGRAM_WEBHOOK_URL: z.string().optional().or(z.literal('')),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;

const DEFAULT_ALLOWED_ORIGINS = [
  'https://collegecampus-nitbbsr.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

const configuredOrigins = data.CORS_ORIGIN.split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

const mergedOrigins = Array.from(new Set([...configuredOrigins, ...DEFAULT_ALLOWED_ORIGINS]));

const renderExternalUrl = process.env.RENDER_EXTERNAL_URL?.trim().replace(/\/+$/, '') || '';
const isRenderRuntime = Boolean(process.env.RENDER || renderExternalUrl);
const resolvedTelegramWebhookUrl =
  data.TELEGRAM_WEBHOOK_URL?.trim() ||
  (data.NODE_ENV === 'production' && isRenderRuntime
    ? `${renderExternalUrl || 'https://collegecampus-s65i.onrender.com'}/api/telegram/webhook`
    : '');

export const env = {
  nodeEnv: data.NODE_ENV,
  port: data.PORT,
  corsOrigins: mergedOrigins,
  jwtSecret: data.JWT_SECRET?.trim() || '',
  jwtExpiresIn: data.JWT_EXPIRES_IN,
  jwtCookieName: 'campus_library_token',
  supabaseUrl: data.SUPABASE_URL?.trim() || '',
  supabaseAnonKey: data.SUPABASE_ANON_KEY?.trim() || '',
  supabaseServiceRoleKey: data.SUPABASE_SERVICE_ROLE_KEY?.trim() || '',
  supabaseStorageBucket: data.SUPABASE_STORAGE_BUCKET,
  telegramBotToken: data.TELEGRAM_BOT_TOKEN?.trim() || '',
  telegramChannelId: data.TELEGRAM_CHANNEL_ID?.trim() || '',
  telegramWebhookSecret: data.TELEGRAM_WEBHOOK_SECRET?.trim() || '',
  telegramWebhookUrl: resolvedTelegramWebhookUrl,
};

export function isAllowedCorsOrigin(origin?: string): boolean {
  if (!origin) return true;
  if (mergedOrigins.includes('*')) return true;
  const clean = normalizeOrigin(origin);
  if (mergedOrigins.includes(clean)) return true;
  if (/^https:\/\/collegecampus(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(clean)) {
    return true;
  }
  return false;
}

export function getIntegrationConfigStatus() {
  return {
    jwtConfigured: env.jwtSecret.length >= 32,
    supabaseConfigured: Boolean(env.supabaseUrl && env.supabaseServiceRoleKey),
    telegramBotConfigured: Boolean(env.telegramBotToken),
    telegramChannelConfigured: Boolean(env.telegramChannelId),
  };
}
