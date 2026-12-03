import path from 'path';
import { Router, Response } from 'express';
import { z } from 'zod';
import { buildSuggestedAdminReply } from '../bot/autoReply';
import { campusBotManager } from '../bot/campusBot';
import { env } from '../config/env';
import { getSupabaseAdmin } from '../config/supabase';
import { AuthenticatedRequest } from '../middleware/auth';
import { recordAdminActivity } from '../utils/activityLog';
import { sendSupabaseError } from '../utils/supabaseErrors';

const messagesRouter = Router();
const uuidSchema = z.string().uuid();

messagesRouter.get('/messages', async (req: AuthenticatedRequest, res: Response) => {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({ error: 'Service Unavailable', message: 'Database unavailable.' });
    return;
  }

  const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';

  let query = supabase
    .from('student_messages')
    .select(
      'id, telegram_user_id, telegram_id, telegram_chat_id, sender_name, sender_username, message_type, message_text, telegram_file_id, file_name, mime_type, status, admin_reply, replied_by, replied_at, created_at, updated_at, admins(id, full_name, email)',
    )
    .order('created_at', { ascending: false })
    .limit(100);

  if (statusFilter === 'unread' || statusFilter === 'replied' || statusFilter === 'resolved') {
    query = query.eq('status', statusFilter);
  }

  const [listRes, unreadRes] = await Promise.all([
    query,
    supabase
      .from('student_messages')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'unread'),
  ]);

  if (listRes.error) {
    sendSupabaseError(res, listRes.error, 'Load student messages');
    return;
  }

  const enrichedMessages = (listRes.data ?? []).map((row) => ({
    ...row,
    suggestedReply: buildSuggestedAdminReply({
      messageType: row.message_type as 'request' | 'help' | 'document_submission',
      messageText: String(row.message_text || ''),
      fileName: (row.file_name as string | null) ?? null,
    }),
  }));

  res.json({
    messages: enrichedMessages,
    unreadCount: unreadRes.count ?? 0,
  });
});

const replySchema = z.object({
  replyText: z.string().trim().min(1, 'Reply message cannot be empty.').max(3500),
});

messagesRouter.post('/messages/:id/reply', async (req: AuthenticatedRequest, res: Response) => {
  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ error: 'Bad Request', message: 'Invalid message ID.' });
    return;
  }

  const bodyParsed = replySchema.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: bodyParsed.error.issues[0]?.message || 'Reply text is required.',
    });
    return;
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({ error: 'Service Unavailable', message: 'Database unavailable.' });
    return;
  }

  const { data: messageRow, error: fetchError } = await supabase
    .from('student_messages')
    .select('*')
    .eq('id', idParsed.data)
    .maybeSingle();

  if (fetchError) {
    sendSupabaseError(res, fetchError, 'Load student message');
    return;
  }
  if (!messageRow) {
    res.status(404).json({ error: 'Not Found', message: 'Student message not found.' });
    return;
  }

  const bot = await campusBotManager.ensureBotReady();
  if (!bot) {
    res.status(503).json({
      error: 'Telegram Bot Unavailable',
      message: 'Telegram bot is not configured on the server.',
    });
    return;
  }

  const previewQuote = String(messageRow.message_text || '').slice(0, 140);
  const formattedReply = [
    '💬 Reply from Campus Library Admin:',
    '',
    bodyParsed.data.replyText,
    '',
    `Re: "${previewQuote}${String(messageRow.message_text || '').length > 140 ? '...' : ''}"`,
  ].join('\n');

  try {
    await bot.api.sendMessage(Number(messageRow.telegram_chat_id), formattedReply);
  } catch (err) {
    res.status(502).json({
      error: 'Telegram Delivery Failed',
      message:
        err instanceof Error
          ? `Could not send reply to Telegram: ${err.message}`
          : 'Could not deliver reply via Telegram.',
    });
    return;
  }

  const { data: updatedRow, error: updateError } = await supabase
    .from('student_messages')
    .update({
      admin_reply: bodyParsed.data.replyText,
      status: 'replied',
      replied_by: req.admin?.id ?? null,
      replied_at: new Date().toISOString(),
    })
    .eq('id', messageRow.id)
    .select(
      'id, telegram_user_id, telegram_id, telegram_chat_id, sender_name, sender_username, message_type, message_text, telegram_file_id, file_name, mime_type, status, admin_reply, replied_by, replied_at, created_at, updated_at, admins(id, full_name, email)',
    )
    .single();

  if (updateError) {
    sendSupabaseError(res, updateError, 'Save admin reply');
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'admin_replied_message',
      entityType: 'student_messages',
      entityId: updatedRow.id,
      metadata: {
        telegram_id: messageRow.telegram_id,
        reply_preview: bodyParsed.data.replyText.slice(0, 100),
      },
    });
  }

  res.json({ message: updatedRow });
});

const statusSchema = z.object({
  status: z.enum(['unread', 'replied', 'resolved']),
});

messagesRouter.patch('/messages/:id/status', async (req: AuthenticatedRequest, res: Response) => {
  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ error: 'Bad Request', message: 'Invalid message ID.' });
    return;
  }

  const bodyParsed = statusSchema.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: 'Validation Error', message: 'Invalid status.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({ error: 'Service Unavailable', message: 'Database unavailable.' });
    return;
  }

  const { data, error } = await supabase
    .from('student_messages')
    .update({ status: bodyParsed.data.status })
    .eq('id', idParsed.data)
    .select(
      'id, telegram_user_id, telegram_id, telegram_chat_id, sender_name, sender_username, message_type, message_text, telegram_file_id, file_name, mime_type, status, admin_reply, replied_by, replied_at, created_at, updated_at, admins(id, full_name, email)',
    )
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Update message status');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Student message not found.' });
    return;
  }

  res.json({ message: data });
});

messagesRouter.get('/messages/:id/attachment', async (req: AuthenticatedRequest, res: Response) => {
  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ error: 'Bad Request', message: 'Invalid message ID.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({ error: 'Service Unavailable', message: 'Database unavailable.' });
    return;
  }

  const { data: msg, error } = await supabase
    .from('student_messages')
    .select('telegram_file_id, file_name, mime_type')
    .eq('id', idParsed.data)
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Locate message attachment');
    return;
  }
  if (!msg || !msg.telegram_file_id) {
    res.status(404).json({ error: 'Not Found', message: 'No attachment found for this message.' });
    return;
  }

  const bot = await campusBotManager.ensureBotReady();
  if (!bot || !env.telegramBotToken) {
    res.status(503).json({ error: 'Service Unavailable', message: 'Telegram bot unavailable.' });
    return;
  }

  try {
    const fileInfo = await bot.api.getFile(msg.telegram_file_id);
    if (!fileInfo.file_path) {
      res.status(404).json({ error: 'Not Found', message: 'Telegram file path unavailable.' });
      return;
    }

    const telegramFileUrl = `https://api.telegram.org/file/bot${env.telegramBotToken}/${fileInfo.file_path}`;
    const upstream = await fetch(telegramFileUrl);
    if (!upstream.ok) {
      res.status(502).json({ error: 'Upstream Error', message: 'Unable to fetch file from Telegram.' });
      return;
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    const safeFileName = path.basename(msg.file_name || 'attachment').replace(/["\r\n]/g, '_');

    res.setHeader('Content-Type', msg.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${safeFileName}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({
      error: 'Attachment Proxy Failed',
      message: err instanceof Error ? err.message : 'Unable to download attachment.',
    });
  }
});

messagesRouter.delete('/messages/:id', async (req: AuthenticatedRequest, res: Response) => {
  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ error: 'Bad Request', message: 'Invalid message ID.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({ error: 'Service Unavailable', message: 'Database unavailable.' });
    return;
  }

  const { data, error } = await supabase
    .from('student_messages')
    .delete()
    .eq('id', idParsed.data)
    .select('id')
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Delete student message');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Student message not found.' });
    return;
  }

  res.json({ success: true });
});

export { messagesRouter };
