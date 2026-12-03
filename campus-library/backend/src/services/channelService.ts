import { InlineKeyboard, InputFile } from 'grammy';
import { env } from '../config/env';
import { getSupabaseAdmin } from '../config/supabase';
import { BotDocument, downloadPdfFromStorage } from '../bot/botService';
import { campusBotManager, SMOOTH_CONVERT_URL } from '../bot/campusBot';
import { recordAdminActivity } from '../utils/activityLog';

const CHANNEL_DOC_SELECT =
  'id, permanent_id, title, description, exam_year, file_name, storage_bucket, storage_path, file_size_bytes, telegram_file_id, download_count, is_published, published_at, departments(id, name, code), academic_years(id, name, year_number), semesters(id, name, semester_number), subjects(id, name, code), document_categories(id, name, slug)';

function unwrapSingle<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function normalizeDoc(row: Record<string, unknown>): BotDocument & { is_published: boolean } {
  return {
    id: String(row.id),
    permanent_id: String(row.permanent_id),
    title: String(row.title),
    description: (row.description as string | null) ?? null,
    exam_year: (row.exam_year as number | null) ?? null,
    file_name: String(row.file_name),
    storage_bucket: String(row.storage_bucket),
    storage_path: String(row.storage_path),
    file_size_bytes: Number(row.file_size_bytes),
    telegram_file_id: (row.telegram_file_id as string | null) ?? null,
    download_count: Number(row.download_count ?? 0),
    published_at: (row.published_at as string | null) ?? null,
    is_published: Boolean(row.is_published),
    departments: unwrapSingle(row.departments as BotDocument['departments']),
    academic_years: unwrapSingle(row.academic_years as BotDocument['academic_years']),
    semesters: unwrapSingle(row.semesters as BotDocument['semesters']),
    subjects: unwrapSingle(row.subjects as BotDocument['subjects']),
    document_categories: unwrapSingle(
      row.document_categories as BotDocument['document_categories'],
    ),
  };
}

export async function getConfiguredChannelSettings(): Promise<{
  channelId: string;
  channelUsername: string | null;
  autoPublish: boolean;
}> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return {
      channelId: env.telegramChannelId,
      channelUsername: env.telegramChannelId.startsWith('@') ? env.telegramChannelId : null,
      autoPublish: false,
    };
  }

  const { data } = await supabase
    .from('bot_settings')
    .select('channel_id, channel_username, auto_publish_on_document_publish')
    .eq('setting_key', 'default')
    .maybeSingle();

  const channelId = data?.channel_id?.trim() || env.telegramChannelId || '';
  const channelUsername =
    data?.channel_username?.trim() || (channelId.startsWith('@') ? channelId : null);

  return {
    channelId,
    channelUsername,
    autoPublish: Boolean(data?.auto_publish_on_document_publish),
  };
}

export interface ChannelVerificationResult {
  configured: boolean;
  channelInput: string | null;
  reachable: boolean;
  chatId?: number;
  title?: string;
  username?: string | null;
  isBotAdmin: boolean;
  canPostMessages: boolean;
  error?: string;
}

export async function verifyTelegramChannelPermissions(
  overrideChannelId?: string,
): Promise<ChannelVerificationResult> {
  const settings = await getConfiguredChannelSettings();
  const targetChannel = overrideChannelId?.trim() || settings.channelId;

  if (!targetChannel) {
    return {
      configured: false,
      channelInput: null,
      reachable: false,
      isBotAdmin: false,
      canPostMessages: false,
      error: 'No Telegram channel ID or @username is configured.',
    };
  }

  const bot = campusBotManager.getBot();
  if (!bot) {
    return {
      configured: true,
      channelInput: targetChannel,
      reachable: false,
      isBotAdmin: false,
      canPostMessages: false,
      error: 'Telegram bot is not initialized on the server.',
    };
  }

  try {
    const me = await bot.api.getMe();
    const chat = await bot.api.getChat(targetChannel);
    const member = await bot.api.getChatMember(chat.id, me.id);

    const isBotAdmin = member.status === 'administrator' || member.status === 'creator';
    const canPostMessages =
      member.status === 'creator' ||
      (member.status === 'administrator' && Boolean(member.can_post_messages));

    return {
      configured: true,
      channelInput: targetChannel,
      reachable: true,
      chatId: chat.id,
      title: 'title' in chat ? chat.title : undefined,
      username: 'username' in chat ? (chat.username ?? null) : null,
      isBotAdmin,
      canPostMessages,
    };
  } catch (err) {
    return {
      configured: true,
      channelInput: targetChannel,
      reachable: false,
      isBotAdmin: false,
      canPostMessages: false,
      error: err instanceof Error ? err.message : 'Unable to reach Telegram channel.',
    };
  }
}

export function buildChannelPostCaption(doc: BotDocument): string {
  const lines = [
    `📚 ${doc.title}`,
    '',
    doc.departments ? `🏛 Department: ${doc.departments.name} (${doc.departments.code})` : null,
    doc.semesters ? `🗂 Semester: ${doc.semesters.name}` : null,
    doc.subjects ? `📘 Subject: ${doc.subjects.name} (${doc.subjects.code})` : null,
    doc.document_categories ? `📁 Type: ${doc.document_categories.name}` : null,
    doc.exam_year ? `📅 Exam Year: ${doc.exam_year}` : null,
    `🔖 ID: ${doc.permanent_id}`,
  ].filter((v): v is string => Boolean(v));

  if (doc.description) {
    lines.push('', doc.description.slice(0, 300));
  }

  return lines.join('\n').slice(0, 1024);
}

export interface PublishToChannelResult {
  status: 'published' | 'skipped_duplicate' | 'failed';
  channelPost?: Record<string, unknown>;
  message?: string;
}

export async function publishDocumentToChannel(params: {
  documentId: string;
  adminId?: string | null;
  force?: boolean;
}): Promise<PublishToChannelResult> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { status: 'failed', message: 'Database client unavailable.' };
  }

  const bot = campusBotManager.getBot();
  if (!bot) {
    return { status: 'failed', message: 'Telegram bot is not initialized.' };
  }

  const { channelId } = await getConfiguredChannelSettings();
  if (!channelId) {
    return {
      status: 'failed',
      message: 'Telegram Channel ID is not configured in Settings.',
    };
  }

  // Check duplicate publication unless force === true
  if (!params.force) {
    const { data: existingPost } = await supabase
      .from('channel_posts')
      .select('id, telegram_message_id, published_at')
      .eq('document_id', params.documentId)
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingPost) {
      return {
        status: 'skipped_duplicate',
        channelPost: existingPost,
        message: 'Document has already been published to the Telegram channel.',
      };
    }
  }

  const { data: rawDoc, error: docError } = await supabase
    .from('documents')
    .select(CHANNEL_DOC_SELECT)
    .eq('id', params.documentId)
    .maybeSingle();

  if (docError || !rawDoc) {
    return { status: 'failed', message: docError?.message || 'Document not found.' };
  }

  const doc = normalizeDoc(rawDoc as Record<string, unknown>);
  if (!doc.is_published) {
    return {
      status: 'failed',
      message: 'Publish the document in the library before posting to the Telegram channel.',
    };
  }

  // Verify bot admin permission on channel
  const verification = await verifyTelegramChannelPermissions(channelId);
  if (!verification.reachable) {
    return {
      status: 'failed',
      message: verification.error || `Unable to reach Telegram channel "${channelId}".`,
    };
  }
  if (!verification.isBotAdmin || !verification.canPostMessages) {
    return {
      status: 'failed',
      message: `Bot must be an administrator with permission to post messages in "${channelId}".`,
    };
  }

  const caption = buildChannelPostCaption(doc);
  const targetChatId = verification.chatId ?? channelId;
  const botUsername = campusBotManager.getStatus().username || 'CampusLibraryStudyBot';
  const replyMarkup = new InlineKeyboard()
    .url('🔍 Browse & Search Materials', `https://t.me/${botUsername}?start=browse`)
    .url('📩 Request / Help', `https://t.me/${botUsername}?start=request`)
    .row()
    .url('🛠 File & PDF Conversion Tools (SmoothConvert)', SMOOTH_CONVERT_URL);

  try {
    let sentMessage;
    if (doc.telegram_file_id) {
      try {
        sentMessage = await bot.api.sendDocument(targetChatId, doc.telegram_file_id, {
          caption,
          reply_markup: replyMarkup,
        });
      } catch {
        const buffer = await downloadPdfFromStorage(doc.storage_bucket, doc.storage_path);
        sentMessage = await bot.api.sendDocument(
          targetChatId,
          new InputFile(buffer, doc.file_name),
          { caption, reply_markup: replyMarkup },
        );
      }
    } else {
      const buffer = await downloadPdfFromStorage(doc.storage_bucket, doc.storage_path);
      sentMessage = await bot.api.sendDocument(
        targetChatId,
        new InputFile(buffer, doc.file_name),
        { caption, reply_markup: replyMarkup },
      );
    }

    const newFileId = sentMessage.document?.file_id;
    if (newFileId && newFileId !== doc.telegram_file_id) {
      await supabase
        .from('documents')
        .update({ telegram_file_id: newFileId })
        .eq('id', doc.id);
    }

    const { data: postRecord, error: postInsertError } = await supabase
      .from('channel_posts')
      .insert({
        document_id: doc.id,
        channel_id: String(targetChatId),
        telegram_message_id: sentMessage.message_id,
        status: 'published',
        caption,
        published_by: params.adminId ?? null,
        published_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (postInsertError) {
      return { status: 'failed', message: postInsertError.message };
    }

    if (params.adminId) {
      await recordAdminActivity(supabase, {
        adminId: params.adminId,
        action: params.force ? 'channel_republished' : 'channel_published',
        entityType: 'channel_posts',
        entityId: postRecord.id,
        metadata: {
          document_id: doc.id,
          permanent_id: doc.permanent_id,
          channel_id: String(targetChatId),
          telegram_message_id: sentMessage.message_id,
        },
      });
    }

    return { status: 'published', channelPost: postRecord };
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : 'Telegram sendDocument failed.';
    await supabase.from('channel_posts').insert({
      document_id: doc.id,
      channel_id: String(targetChatId),
      status: 'failed',
      caption,
      error_message: errMessage,
      published_by: params.adminId ?? null,
      published_at: new Date().toISOString(),
    });
    return { status: 'failed', message: errMessage };
  }
}
