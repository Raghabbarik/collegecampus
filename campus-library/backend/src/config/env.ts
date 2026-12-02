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

export const env = {
  nodeEnv: data.NODE_ENV,
  port: data.PORT,
  corsOrigins: data.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean),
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
  telegramWebhookUrl: data.TELEGRAM_WEBHOOK_URL?.trim() || '',
};

export function getIntegrationConfigStatus() {
  return {
    jwtConfigured: env.jwtSecret.length >= 32,
    supabaseConfigured: Boolean(env.supabaseUrl && env.supabaseServiceRoleKey),
    telegramBotConfigured: Boolean(env.telegramBotToken),
    telegramChannelConfigured: Boolean(env.telegramChannelId),
  };
}
