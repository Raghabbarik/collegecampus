import { Router, Response } from 'express';
import { z } from 'zod';
import { campusBotManager } from '../bot/campusBot';
import { env } from '../config/env';
import { getSupabaseAdmin } from '../config/supabase';
import { AuthenticatedRequest } from '../middleware/auth';
import { verifyTelegramChannelPermissions } from '../services/channelService';
import { recordAdminActivity } from '../utils/activityLog';
import { sendSupabaseError } from '../utils/supabaseErrors';

const analyticsAndSettingsRouter = Router();
const uuidSchema = z.string().uuid();

// ============================================================================
// STUDENT ACTIVITY
// ============================================================================
analyticsAndSettingsRouter.get(
  '/student-activity',
  async (_req: AuthenticatedRequest, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      res.status(503).json({ error: 'Service Unavailable', message: 'Database unavailable.' });
      return;
    }

    const [usersRes, logsRes] = await Promise.all([
      supabase
        .from('telegram_users')
        .select('id, telegram_id, username, first_name, last_name, language_code, is_blocked, last_active_at, created_at')
        .order('last_active_at', { ascending: false })
        .limit(100),
      supabase
        .from('activity_logs')
        .select('id, actor_type, telegram_user_id, action, entity_type, entity_id, metadata, created_at, telegram_users(id, telegram_id, username, first_name, last_name)')
        .eq('actor_type', 'telegram_user')
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    if (usersRes.error) {
      sendSupabaseError(res, usersRes.error, 'Load Telegram users');
      return;
    }
    if (logsRes.error) {
      sendSupabaseError(res, logsRes.error, 'Load student activity logs');
      return;
    }

    res.json({
      users: usersRes.data ?? [],
      logs: logsRes.data ?? [],
    });
  },
);

analyticsAndSettingsRouter.patch(
  '/student-activity/users/:id/block',
  async (req: AuthenticatedRequest, res: Response) => {
    const idParsed = uuidSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      res.status(400).json({ error: 'Bad Request', message: 'Invalid user ID.' });
      return;
    }

    const bodyParsed = z.object({ is_blocked: z.boolean() }).safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({ error: 'Validation Error', message: 'is_blocked boolean required.' });
      return;
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      res.status(503).json({ error: 'Service Unavailable', message: 'Database unavailable.' });
      return;
    }

    const { data, error } = await supabase
      .from('telegram_users')
      .update({ is_blocked: bodyParsed.data.is_blocked })
      .eq('id', idParsed.data)
      .select()
      .maybeSingle();

    if (error) {
      sendSupabaseError(res, error, 'Update Telegram user block status');
      return;
    }
    if (!data) {
      res.status(404).json({ error: 'Not Found', message: 'Telegram user not found.' });
      return;
    }

    res.json({ user: data });
  },
);

// ============================================================================
// DOWNLOAD STATISTICS
// ============================================================================
analyticsAndSettingsRouter.get(
  '/download-stats',
  async (_req: AuthenticatedRequest, res: Response) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      res.status(503).json({ error: 'Service Unavailable', message: 'Database unavailable.' });
      return;
    }

    const [downloadsRes, docsRes, recentDownloadsRes] = await Promise.all([
      supabase.from('downloads').select('id, source, telegram_user_id'),
      supabase
        .from('documents')
        .select(
          'id, permanent_id, title, download_count, exam_year, departments(id, name, code), subjects(id, name, code), document_categories(id, name)',
        )
        .order('download_count', { ascending: false })
        .limit(100),
      supabase
        .from('downloads')
        .select(
          'id, source, downloaded_at, documents(id, permanent_id, title), telegram_users(id, telegram_id, username, first_name)',
        )
        .order('downloaded_at', { ascending: false })
        .limit(25),
    ]);

    if (downloadsRes.error) {
      sendSupabaseError(res, downloadsRes.error, 'Load downloads summary');
      return;
    }
    if (docsRes.error) {
      sendSupabaseError(res, docsRes.error, 'Load document download counts');
      return;
    }
    if (recentDownloadsRes.error) {
      sendSupabaseError(res, recentDownloadsRes.error, 'Load recent downloads');
      return;
    }

    const downloadRows = downloadsRes.data ?? [];
    const uniqueUsers = new Set(
      downloadRows.map((r) => r.telegram_user_id).filter((id): id is string => Boolean(id)),
    );
    const botDownloads = downloadRows.filter((r) => r.source === 'telegram_bot').length;
    const channelDownloads = downloadRows.filter((r) => r.source === 'telegram_channel').length;

    const deptCounts = new Map<string, { name: string; code: string; downloads: number; documents: number }>();
    const catCounts = new Map<string, { name: string; downloads: number; documents: number }>();

    for (const doc of docsRes.data ?? []) {
      const dept = Array.isArray(doc.departments) ? doc.departments[0] : doc.departments;
      if (dept) {
        const current = deptCounts.get(dept.id) ?? {
          name: dept.name,
          code: dept.code,
          downloads: 0,
          documents: 0,
        };
        current.downloads += Number(doc.download_count ?? 0);
        current.documents += 1;
        deptCounts.set(dept.id, current);
      }

      const cat = Array.isArray(doc.document_categories)
        ? doc.document_categories[0]
        : doc.document_categories;
      if (cat) {
        const current = catCounts.get(cat.id) ?? {
          name: cat.name,
          downloads: 0,
          documents: 0,
        };
        current.downloads += Number(doc.download_count ?? 0);
        current.documents += 1;
        catCounts.set(cat.id, current);
      }
    }

    res.json({
      summary: {
        totalDownloads: downloadRows.length,
        uniqueDownloaders: uniqueUsers.size,
        botDownloads,
        channelDownloads,
      },
      topDocuments: (docsRes.data ?? []).slice(0, 10),
      byDepartment: Array.from(deptCounts.values()).sort((a, b) => b.downloads - a.downloads),
      byCategory: Array.from(catCounts.values()).sort((a, b) => b.downloads - a.downloads),
      recentDownloads: recentDownloadsRes.data ?? [],
    });
  },
);

// ============================================================================
// BOT & CHANNEL SETTINGS
// ============================================================================
analyticsAndSettingsRouter.get('/settings', async (_req: AuthenticatedRequest, res: Response) => {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({ error: 'Service Unavailable', message: 'Database unavailable.' });
    return;
  }

  const { data, error } = await supabase
    .from('bot_settings')
    .select(
      'id, setting_key, channel_id, channel_username, auto_publish_on_document_publish, welcome_message, bot_mode, max_upload_size_mb, updated_at',
    )
    .eq('setting_key', 'default')
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Load settings');
    return;
  }

  res.json({
    settings: data ?? {
      setting_key: 'default',
      channel_id: env.telegramChannelId || '',
      channel_username: env.telegramChannelId.startsWith('@') ? env.telegramChannelId : '',
      auto_publish_on_document_publish: false,
      welcome_message:
        'Welcome to Campus Library!\n\nFind college study materials, previous-year question papers, notes, assignments and syllabus.\n\nChoose an option below.',
      bot_mode: 'polling',
      max_upload_size_mb: 25,
    },
    botRuntime: campusBotManager.getStatus(),
    envChannelConfigured: Boolean(env.telegramChannelId),
  });
});

const settingsUpdateSchema = z.object({
  channel_id: z.string().trim().max(120).optional().nullable(),
  channel_username: z.string().trim().max(120).optional().nullable(),
  auto_publish_on_document_publish: z.boolean().optional(),
  welcome_message: z.string().trim().min(10, 'Welcome message is too short.').max(2000).optional(),
  bot_mode: z.enum(['polling', 'webhook']).optional(),
  max_upload_size_mb: z.coerce.number().int().min(1).max(50).optional(),
});

analyticsAndSettingsRouter.patch('/settings', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = settingsUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Invalid settings payload.',
    });
    return;
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({ error: 'Service Unavailable', message: 'Database unavailable.' });
    return;
  }

  const updates: Record<string, unknown> = {
    ...parsed.data,
    updated_by: req.admin?.id ?? null,
  };
  if (parsed.data.channel_id !== undefined) {
    updates.channel_id = parsed.data.channel_id || null;
  }
  if (parsed.data.channel_username !== undefined) {
    updates.channel_username = parsed.data.channel_username || null;
  }

  const { data, error } = await supabase
    .from('bot_settings')
    .upsert({ setting_key: 'default', ...updates }, { onConflict: 'setting_key' })
    .select(
      'id, setting_key, channel_id, channel_username, auto_publish_on_document_publish, welcome_message, bot_mode, max_upload_size_mb, updated_at',
    )
    .single();

  if (error) {
    sendSupabaseError(res, error, 'Update settings');
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'settings_updated',
      entityType: 'bot_settings',
      entityId: data.id,
      metadata: {
        channel_id: data.channel_id,
        auto_publish_on_document_publish: data.auto_publish_on_document_publish,
        max_upload_size_mb: data.max_upload_size_mb,
      },
    });
  }

  res.json({ settings: data });
});

analyticsAndSettingsRouter.post(
  '/settings/verify-channel',
  async (req: AuthenticatedRequest, res: Response) => {
    const channelId = typeof req.body?.channel_id === 'string' ? req.body.channel_id : undefined;
    const verification = await verifyTelegramChannelPermissions(channelId);
    res.json({ verification });
  },
);

export { analyticsAndSettingsRouter };
