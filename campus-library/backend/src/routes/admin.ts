import { Router, Response } from 'express';
import { campusBotManager } from '../bot/campusBot';
import { getIntegrationConfigStatus } from '../config/env';
import { getSupabaseAdmin } from '../config/supabase';
import { AuthenticatedRequest, requireAdminAuth } from '../middleware/auth';
import { getConfiguredChannelSettings } from '../services/channelService';
import { academicRouter } from './academic';
import { analyticsAndSettingsRouter } from './analyticsAndSettings';
import { channelRouter } from './channel';
import { documentsRouter } from './documents';
import { messagesRouter } from './messages';

const adminRouter = Router();

adminRouter.use(requireAdminAuth);

adminRouter.get('/me', async (req: AuthenticatedRequest, res: Response) => {
  const supabase = getSupabaseAdmin();
  if (supabase && req.admin) {
    await supabase
      .from('admins')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', req.admin.id);
  }

  res.json({
    admin: req.admin,
  });
});

adminRouter.get('/dashboard/stats', async (_req: AuthenticatedRequest, res: Response) => {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({
      error: 'Database unavailable',
      message: 'Supabase client is not initialized.',
    });
    return;
  }

  try {
    const [
      documentsRes,
      departmentsRes,
      subjectsRes,
      telegramUsersRes,
      downloadsRes,
      channelPostsRes,
      recentLogsRes,
      channelSettings,
      unreadMessagesRes,
    ] = await Promise.all([
      supabase.from('documents').select('id', { count: 'exact', head: true }),
      supabase.from('departments').select('id', { count: 'exact', head: true }),
      supabase.from('subjects').select('id', { count: 'exact', head: true }),
      supabase.from('telegram_users').select('id', { count: 'exact', head: true }),
      supabase.from('downloads').select('id', { count: 'exact', head: true }),
      supabase
        .from('channel_posts')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'published'),
      supabase
        .from('activity_logs')
        .select('id, actor_type, action, entity_type, created_at')
        .order('created_at', { ascending: false })
        .limit(8),
      getConfiguredChannelSettings(),
      supabase
        .from('student_messages')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'unread'),
    ]);

    const errors = [
      documentsRes.error,
      departmentsRes.error,
      subjectsRes.error,
      telegramUsersRes.error,
      downloadsRes.error,
      channelPostsRes.error,
      recentLogsRes.error,
    ].filter(Boolean);

    if (errors.length > 0) {
      res.status(500).json({
        error: 'Database query failed',
        message: errors[0]?.message || 'Failed to load dashboard statistics.',
      });
      return;
    }

    const configStatus = getIntegrationConfigStatus();
    const botStatus = campusBotManager.getStatus();

    res.json({
      stats: {
        totalDocuments: documentsRes.count ?? 0,
        totalDepartments: departmentsRes.count ?? 0,
        totalSubjects: subjectsRes.count ?? 0,
        totalTelegramUsers: telegramUsersRes.count ?? 0,
        totalDownloads: downloadsRes.count ?? 0,
        totalChannelPublications: channelPostsRes.count ?? 0,
        unreadMessages: unreadMessagesRes.error ? 0 : (unreadMessagesRes.count ?? 0),
      },
      recentActivity: recentLogsRes.data ?? [],
      systemStatus: {
        databaseConnected: true,
        telegramBotConfigured: configStatus.telegramBotConfigured,
        telegramBotRunning: botStatus.running,
        telegramBotUsername: botStatus.username,
        telegramChannelConfigured: Boolean(channelSettings.channelId),
      },
    });
  } catch (err) {
    res.status(500).json({
      error: 'Dashboard stats failure',
      message: err instanceof Error ? err.message : 'Unable to fetch dashboard stats.',
    });
  }
});

adminRouter.use(academicRouter);
adminRouter.use(documentsRouter);
adminRouter.use(channelRouter);
adminRouter.use(analyticsAndSettingsRouter);
adminRouter.use(messagesRouter);

export { adminRouter };
