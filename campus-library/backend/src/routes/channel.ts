import { Router, Response } from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../config/supabase';
import { AuthenticatedRequest } from '../middleware/auth';
import {
  getConfiguredChannelSettings,
  publishDocumentToChannel,
  verifyTelegramChannelPermissions,
} from '../services/channelService';
import { sendSupabaseError } from '../utils/supabaseErrors';

const channelRouter = Router();
const uuidSchema = z.string().uuid();

channelRouter.get('/channel/overview', async (_req: AuthenticatedRequest, res: Response) => {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({
      error: 'Service Unavailable',
      message: 'Database client unavailable.',
    });
    return;
  }

  try {
    const [settings, verification, docsRes, postsRes] = await Promise.all([
      getConfiguredChannelSettings(),
      verifyTelegramChannelPermissions(),
      supabase
        .from('documents')
        .select(
          'id, permanent_id, title, exam_year, file_name, is_published, published_at, departments(id, name, code), semesters(id, name), subjects(id, name, code), document_categories(id, name)',
        )
        .eq('is_published', true)
        .order('published_at', { ascending: false, nullsFirst: false })
        .limit(100),
      supabase
        .from('channel_posts')
        .select(
          'id, document_id, channel_id, telegram_message_id, status, error_message, published_at, documents(id, permanent_id, title)',
        )
        .order('published_at', { ascending: false })
        .limit(100),
    ]);

    if (docsRes.error) {
      sendSupabaseError(res, docsRes.error, 'Load published documents');
      return;
    }
    if (postsRes.error) {
      sendSupabaseError(res, postsRes.error, 'Load channel posts');
      return;
    }

    const latestPostByDoc = new Map<
      string,
      {
        id: string;
        status: string;
        telegram_message_id: number | null;
        published_at: string;
        error_message: string | null;
      }
    >();

    for (const post of postsRes.data ?? []) {
      const docId = String(post.document_id);
      if (!latestPostByDoc.has(docId)) {
        latestPostByDoc.set(docId, {
          id: String(post.id),
          status: String(post.status),
          telegram_message_id: (post.telegram_message_id as number | null) ?? null,
          published_at: String(post.published_at),
          error_message: (post.error_message as string | null) ?? null,
        });
      }
    }

    const documentsWithChannelStatus = (docsRes.data ?? []).map((doc) => ({
      ...doc,
      channelPost: latestPostByDoc.get(String(doc.id)) ?? null,
    }));

    res.json({
      settings,
      verification,
      documents: documentsWithChannelStatus,
      posts: postsRes.data ?? [],
    });
  } catch (err) {
    res.status(500).json({
      error: 'Channel Overview Failed',
      message: err instanceof Error ? err.message : 'Unable to load channel overview.',
    });
  }
});

const publishBodySchema = z.object({
  force: z.boolean().optional().default(false),
});

channelRouter.post(
  '/channel/publish/:documentId',
  async (req: AuthenticatedRequest, res: Response) => {
    const idParsed = uuidSchema.safeParse(req.params.documentId);
    if (!idParsed.success) {
      res.status(400).json({ error: 'Bad Request', message: 'Invalid document ID.' });
      return;
    }

    const bodyParsed = publishBodySchema.safeParse(req.body ?? {});
    if (!bodyParsed.success) {
      res.status(400).json({ error: 'Validation Error', message: 'Invalid publish parameters.' });
      return;
    }

    const result = await publishDocumentToChannel({
      documentId: idParsed.data,
      adminId: req.admin?.id ?? null,
      force: bodyParsed.data.force,
    });

    if (result.status === 'skipped_duplicate') {
      res.status(409).json({
        error: 'Duplicate Publication',
        message: result.message,
        channelPost: result.channelPost,
      });
      return;
    }

    if (result.status === 'failed') {
      res.status(400).json({
        error: 'Channel Publish Failed',
        message: result.message || 'Unable to publish document to Telegram channel.',
      });
      return;
    }

    res.status(201).json({
      status: 'published',
      channelPost: result.channelPost,
    });
  },
);

export { channelRouter };
