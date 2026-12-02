import { SupabaseClient } from '@supabase/supabase-js';

export async function recordAdminActivity(
  supabase: SupabaseClient,
  params: {
    adminId: string;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  try {
    await supabase.from('activity_logs').insert({
      actor_type: 'admin',
      admin_id: params.adminId,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      metadata: params.metadata ?? {},
    });
  } catch (err) {
    console.error('[ActivityLog] Failed to record event:', err);
  }
}
