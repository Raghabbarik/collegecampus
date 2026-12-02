import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env';

let supabaseAdminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    return null;
  }

  if (!supabaseAdminClient) {
    supabaseAdminClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return supabaseAdminClient;
}

/**
 * Ephemeral server-side client for verifying admin email/password via Supabase Auth
 * without mutating the singleton service-role client's auth context.
 */
export function createSupabaseAuthClient(): SupabaseClient | null {
  const key = env.supabaseAnonKey || env.supabaseServiceRoleKey;
  if (!env.supabaseUrl || !key) {
    return null;
  }

  return createClient(env.supabaseUrl, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export interface SupabaseHealthResult {
  configured: boolean;
  connected: boolean;
  latencyMs: number | null;
  error?: string;
}

export async function checkSupabaseHealth(): Promise<SupabaseHealthResult> {
  const client = getSupabaseAdmin();
  if (!client) {
    return {
      configured: false,
      connected: false,
      latencyMs: null,
      error: 'Database service not yet configured on server',
    };
  }

  const startedAt = Date.now();
  try {
    const { error } = await client.from('departments').select('id', { count: 'exact', head: true });
    const latencyMs = Date.now() - startedAt;

    if (error) {
      return {
        configured: true,
        connected: false,
        latencyMs,
        error: error.message,
      };
    }

    return {
      configured: true,
      connected: true,
      latencyMs,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : 'Unknown Supabase connection error',
    };
  }
}
