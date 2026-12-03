import { Bot, Context, InlineKeyboard, InputFile } from 'grammy';
import { env } from '../config/env';
import {
  buildRequestAcknowledgement,
  detectAutoReplyIntent,
} from './autoReply';
import {
  BotDocument,
  clearCachedTelegramFileId,
  createStudentMessage,
  downloadPdfFromStorage,
  getPublishedDocumentById,
  getWelcomeMessage,
  listActiveAcademicYears,
  listActiveCategories,
  listActiveDepartments,
  listLatestPublishedDocuments,
  listPublishedDocumentsForSubjectCategory,
  listSemestersByYear,
  listSubjectsByHierarchy,
  logTelegramSearch,
  recordBotDownload,
  searchPublishedDocumentsByText,
  upsertTelegramUser,
} from './botService';

const PAGE_SIZE = 6;
export const SMOOTH_CONVERT_URL = 'https://smoothconvert.vercel.app/';

interface StudentNavState {
  deptId?: string;
  deptName?: string;
  yearId?: string;
  yearName?: string;
  semId?: string;
  semName?: string;
  subjectId?: string;
  subjectName?: string;
  categoryId?: string;
  categoryName?: string;
  lastSearchQuery?: string;
  awaitingSearch?: boolean;
  awaitingAdminMessage?: boolean;
}

const navStates = new Map<string, StudentNavState>();

function getStateKey(ctx: Context): string {
  const chatId = ctx.chat?.id ?? 0;
  const userId = ctx.from?.id ?? 'channel';
  return `${chatId}:${userId}`;
}

function getNavState(stateKey: string): StudentNavState {
  let state = navStates.get(stateKey);
  if (!state) {
    state = {};
    navStates.set(stateKey, state);
  }
  return state;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function buildMainMenuKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('📚 Browse Materials', 'menu:browse')
    .text('🔍 Search Materials', 'menu:search')
    .row()
    .text('🆕 Latest Uploads', 'menu:latest')
    .text('🏛 All Departments', 'menu:depts')
    .row()
    .text('📩 Request / Message Admin', 'menu:request')
    .url('🛠 Conversion Tools', SMOOTH_CONVERT_URL)
    .row()
    .text('❓ Help', 'menu:help');
}

function buildHelpText(): string {
  return [
    '📖 *Campus Library Bot Help*',
    '',
    '*Commands:*',
    '/start — Open main menu',
    '/search `<query>` — Search notes, PYQs & syllabus',
    '/latest — View recently uploaded PDFs',
    '/departments — Browse by department',
    '/request — Request a document or message admin',
    '/tools — Open file & PDF conversion tools',
    '/help — Show this help guide',
    '',
    '*Example text searches you can send anytime:*',
    '• `CSE 5th semester TOC 2024`',
    '• `ECE 3rd semester notes`',
    '• `Mechanical 2023 question paper`',
    '• `DOC-XXXXXXXXXX` (by permanent ID)',
    '',
    '📤 *Have notes or question papers to share?* Send a PDF or image directly here and it will be forwarded to the Admin Message Box for upload.',
  ].join('\n');
}

function formatDocumentLine(doc: BotDocument, index: number): string {
  const parts = [
    doc.departments?.code,
    doc.semesters?.name,
    doc.subjects?.code || doc.subjects?.name,
    doc.document_categories?.name,
    doc.exam_year ? String(doc.exam_year) : null,
  ].filter(Boolean);

  return `${index + 1}. *${escapeMarkdown(doc.title)}*\n   _${escapeMarkdown(parts.join(' · '))}_ · ${formatFileSize(doc.file_size_bytes)} · \`${doc.permanent_id}\``;
}

function buildDocumentCaption(doc: BotDocument): string {
  const lines = [`📄 ${doc.title}`];
  const details = [
    doc.departments ? `Department: ${doc.departments.name} (${doc.departments.code})` : null,
    doc.academic_years ? `Year: ${doc.academic_years.name}` : null,
    doc.semesters ? `Semester: ${doc.semesters.name}` : null,
    doc.subjects ? `Subject: ${doc.subjects.name} (${doc.subjects.code})` : null,
    doc.document_categories ? `Type: ${doc.document_categories.name}` : null,
    doc.exam_year ? `Exam Year: ${doc.exam_year}` : null,
    `ID: ${doc.permanent_id}`,
  ].filter((v): v is string => Boolean(v));

  lines.push('', ...details);
  if (doc.description) {
    lines.push('', doc.description.slice(0, 300));
  }
  return lines.join('\n').slice(0, 1024);
}

function escapeMarkdown(text: string): string {
  return text.replace(/([_*`[\]])/g, '\\$1');
}

async function renderOrEdit(
  ctx: Context,
  text: string,
  keyboard: InlineKeyboard,
  parseMode: 'Markdown' | undefined = 'Markdown',
) {
  const options = {
    reply_markup: keyboard,
    ...(parseMode ? { parse_mode: parseMode } : {}),
  };

  if (ctx.callbackQuery?.message) {
    try {
      await ctx.editMessageText(text, options);
      return;
    } catch {
      // Fall back to replying if message cannot be edited
    }
  }
  await ctx.reply(text, options);
}

async function showMainMenu(ctx: Context) {
  const welcome = await getWelcomeMessage();
  await renderOrEdit(ctx, welcome, buildMainMenuKeyboard(), undefined);
}

async function showDepartments(ctx: Context, page = 0) {
  const depts = await listActiveDepartments();
  if (depts.length === 0) {
    const kb = new InlineKeyboard().text('⬅️ Main Menu', 'bk:home');
    await renderOrEdit(
      ctx,
      '🏛 No departments have been added yet. Please check back soon!',
      kb,
      undefined,
    );
    return;
  }

  const totalPages = Math.max(1, Math.ceil(depts.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(0, page), totalPages - 1);
  const slice = depts.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const kb = new InlineKeyboard();
  for (const d of slice) {
    kb.text(`${d.code} — ${d.name}`, `d:${d.id}`).row();
  }
  if (totalPages > 1) {
    if (safePage > 0) kb.text('◀️ Prev', `pg:depts:${safePage - 1}`);
    if (safePage < totalPages - 1) kb.text('Next ▶️', `pg:depts:${safePage + 1}`);
    kb.row();
  }
  kb.text('⬅️ Main Menu', 'bk:home');

  await renderOrEdit(ctx, '🏛 *Select a Department:*', kb);
}

async function showAcademicYears(ctx: Context, state: StudentNavState) {
  const years = await listActiveAcademicYears();
  if (years.length === 0) {
    const kb = new InlineKeyboard().text('⬅️ Back to Departments', 'bk:depts');
    await renderOrEdit(ctx, 'No academic years configured yet.', kb, undefined);
    return;
  }

  const kb = new InlineKeyboard();
  for (const y of years) {
    kb.text(y.name, `y:${y.id}`).row();
  }
  kb.text('⬅️ Back', 'bk:depts').text('🏠 Menu', 'bk:home');

  await renderOrEdit(
    ctx,
    `🏛 *${escapeMarkdown(state.deptName || 'Department')}*\n\n📅 *Select Academic Year:*`,
    kb,
  );
}

async function showSemesters(ctx: Context, state: StudentNavState) {
  if (!state.yearId) {
    await showDepartments(ctx);
    return;
  }
  const semesters = await listSemestersByYear(state.yearId);
  if (semesters.length === 0) {
    const kb = new InlineKeyboard()
      .text('⬅️ Back', 'bk:years')
      .text('🏠 Menu', 'bk:home');
    await renderOrEdit(ctx, 'No semesters configured for this academic year yet.', kb, undefined);
    return;
  }

  const kb = new InlineKeyboard();
  for (const s of semesters) {
    kb.text(s.name, `m:${s.id}`).row();
  }
  kb.text('⬅️ Back', 'bk:years').text('🏠 Menu', 'bk:home');

  await renderOrEdit(
    ctx,
    `🏛 ${escapeMarkdown(state.deptName || '')} › 📅 *${escapeMarkdown(state.yearName || '')}*\n\n🗂 *Select Semester:*`,
    kb,
  );
}

async function showSubjects(ctx: Context, state: StudentNavState, page = 0) {
  if (!state.deptId || !state.yearId || !state.semId) {
    await showDepartments(ctx);
    return;
  }

  const subjects = await listSubjectsByHierarchy(state.deptId, state.yearId, state.semId);
  if (subjects.length === 0) {
    const kb = new InlineKeyboard()
      .text('⬅️ Back', 'bk:sems')
      .text('🏠 Menu', 'bk:home');
    await renderOrEdit(
      ctx,
      'No subjects found for this department and semester yet.',
      kb,
      undefined,
    );
    return;
  }

  const totalPages = Math.max(1, Math.ceil(subjects.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(0, page), totalPages - 1);
  const slice = subjects.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const kb = new InlineKeyboard();
  for (const s of slice) {
    kb.text(`${s.code} — ${s.name}`, `s:${s.id}`).row();
  }
  if (totalPages > 1) {
    if (safePage > 0) kb.text('◀️ Prev', `pg:subjs:${safePage - 1}`);
    if (safePage < totalPages - 1) kb.text('Next ▶️', `pg:subjs:${safePage + 1}`);
    kb.row();
  }
  kb.text('⬅️ Back', 'bk:sems').text('🏠 Menu', 'bk:home');

  await renderOrEdit(
    ctx,
    `🏛 ${escapeMarkdown(state.deptName || '')} › ${escapeMarkdown(state.semName || '')}\n\n📘 *Select Subject:*`,
    kb,
  );
}

async function showCategories(ctx: Context, state: StudentNavState) {
  const categories = await listActiveCategories();
  if (categories.length === 0) {
    const kb = new InlineKeyboard().text('⬅️ Back', 'bk:subjs').text('🏠 Menu', 'bk:home');
    await renderOrEdit(ctx, 'No document categories found.', kb, undefined);
    return;
  }

  const kb = new InlineKeyboard();
  for (const c of categories) {
    kb.text(c.name, `c:${c.id}`).row();
  }
  kb.text('⬅️ Back', 'bk:subjs').text('🏠 Menu', 'bk:home');

  await renderOrEdit(
    ctx,
    `📘 *${escapeMarkdown(state.subjectName || 'Subject')}*\n\n📁 *Select Document Type:*`,
    kb,
  );
}

async function showBrowseDocuments(ctx: Context, state: StudentNavState, page = 0) {
  if (!state.subjectId || !state.categoryId) {
    await showDepartments(ctx);
    return;
  }

  const { documents, total } = await listPublishedDocumentsForSubjectCategory({
    subjectId: state.subjectId,
    categoryId: state.categoryId,
    page,
    pageSize: PAGE_SIZE,
  });

  if (total === 0) {
    const kb = new InlineKeyboard()
      .text('⬅️ Choose Other Type', 'bk:cats')
      .text('🔍 Search', 'menu:search')
      .row()
      .text('🏠 Main Menu', 'bk:home');

    await renderOrEdit(
      ctx,
      `No published PDFs found under *${escapeMarkdown(state.subjectName || '')}* › *${escapeMarkdown(state.categoryName || '')}* yet.`,
      kb,
    );
    return;
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const kb = new InlineKeyboard();
  for (const doc of documents) {
    const yearSuffix = doc.exam_year ? ` (${doc.exam_year})` : '';
    kb.text(`📥 ${doc.title}${yearSuffix}`.slice(0, 60), `doc:${doc.id}`).row();
  }
  if (totalPages > 1) {
    if (page > 0) kb.text('◀️ Prev', `dp:${page - 1}`);
    if (page < totalPages - 1) kb.text('Next ▶️', `dp:${page + 1}`);
    kb.row();
  }
  kb.text('⬅️ Back', 'bk:cats').text('🏠 Menu', 'bk:home');

  const lines = [
    `📘 *${escapeMarkdown(state.subjectName || '')}* › 📁 *${escapeMarkdown(state.categoryName || '')}*`,
    `Showing ${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, total)} of ${total} PDFs:`,
    '',
    ...documents.map((doc, i) => formatDocumentLine(doc, page * PAGE_SIZE + i)),
  ];

  await renderOrEdit(ctx, lines.join('\n'), kb);
}

async function showLatestDocuments(ctx: Context, page = 0) {
  const { documents, total } = await listLatestPublishedDocuments(page, PAGE_SIZE);
  if (total === 0) {
    const kb = new InlineKeyboard().text('⬅️ Main Menu', 'bk:home');
    await renderOrEdit(
      ctx,
      '🆕 No study materials have been published yet. Please check back later!',
      kb,
      undefined,
    );
    return;
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const kb = new InlineKeyboard();
  for (const doc of documents) {
    kb.text(`📥 ${doc.title}`.slice(0, 60), `doc:${doc.id}`).row();
  }
  if (totalPages > 1) {
    if (page > 0) kb.text('◀️ Prev', `lp:${page - 1}`);
    if (page < totalPages - 1) kb.text('Next ▶️', `lp:${page + 1}`);
    kb.row();
  }
  kb.text('🏠 Main Menu', 'bk:home');

  const lines = [
    `🆕 *Latest Study Materials* (${total} total)`,
    '',
    ...documents.map((doc, i) => formatDocumentLine(doc, page * PAGE_SIZE + i)),
  ];

  await renderOrEdit(ctx, lines.join('\n'), kb);
}

async function promptForSearch(ctx: Context, stateKey: string) {
  const state = getNavState(stateKey);
  state.awaitingSearch = true;

  const kb = new InlineKeyboard().text('❌ Cancel Search', 'search:cancel');
  await renderOrEdit(
    ctx,
    [
      '🔍 *Search Campus Library*',
      '',
      'Send your search query as a message. Examples:',
      '• `CSE 5th semester TOC 2024`',
      '• `ECE 3rd semester notes`',
      '• `Mechanical 2023 question paper`',
      '• `DOC-XXXXXXXXXX`',
    ].join('\n'),
    kb,
  );
}

async function promptForAdminMessage(ctx: Context, stateKey: string) {
  const state = getNavState(stateKey);
  state.awaitingSearch = false;
  state.awaitingAdminMessage = true;

  const kb = new InlineKeyboard()
    .url('🛠 Open SmoothConvert Tools', SMOOTH_CONVERT_URL)
    .row()
    .text('❌ Cancel', 'req:cancel')
    .text('🏠 Main Menu', 'bk:home');

  await renderOrEdit(
    ctx,
    [
      '📩 *Send a Message or Request to Admin*',
      '',
      'Type your message below (for example: _"Please add 2024 CSE 5th semester TOC question paper"_ or any help question).',
      '',
      '📎 You can also *send a PDF or image file* directly here and our admin will review and upload it to Campus Library.',
      '',
      '💡 Need to convert images, Word, or PPT files to PDF first? Use *SmoothConvert Tools* below.',
    ].join('\n'),
    kb,
  );
}

async function showToolsCard(ctx: Context) {
  const kb = new InlineKeyboard()
    .url('🛠 Open SmoothConvert Tools', SMOOTH_CONVERT_URL)
    .row()
    .text('📩 Request / Upload Document', 'menu:request')
    .text('🏠 Main Menu', 'bk:home');

  await renderOrEdit(
    ctx,
    [
      '🛠 *File & PDF Conversion Tools*',
      '',
      'Use *SmoothConvert* to convert images, Word, PPT, or documents into clean PDFs, compress files, or merge pages before uploading or sharing:',
      SMOOTH_CONVERT_URL,
    ].join('\n'),
    kb,
    undefined,
  );
}

async function submitStudentTextToInbox(
  ctx: Context,
  text: string,
  messageType: 'request' | 'help' = 'request',
  customReplyText?: string,
) {
  if (!ctx.chat) return;
  const userDbId = ctx.from ? await upsertTelegramUser(ctx.from) : null;
  const senderName = ctx.from
    ? [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ') || null
    : 'Channel Post';

  await createStudentMessage({
    telegramUserDbId: userDbId,
    telegramId: ctx.from?.id ?? ctx.chat.id,
    telegramChatId: ctx.chat.id,
    senderName,
    senderUsername: ctx.from?.username ?? null,
    messageType,
    messageText: text,
  });

  const kb = new InlineKeyboard()
    .url('🛠 Conversion Tools', SMOOTH_CONVERT_URL)
    .text('📩 Send Another', 'menu:request')
    .row()
    .text('🏠 Main Menu', 'bk:home');

  await ctx.reply(customReplyText || buildRequestAcknowledgement(text, messageType === 'help'), {
    parse_mode: 'Markdown',
    reply_markup: kb,
  });
}

async function handleIncomingTextMessage(ctx: Context, stateKey: string, text: string) {
  const state = getNavState(stateKey);

  if (state.awaitingAdminMessage) {
    state.awaitingAdminMessage = false;
    await submitStudentTextToInbox(ctx, text, 'request');
    return;
  }

  const intent = detectAutoReplyIntent(text, SMOOTH_CONVERT_URL);

  if (intent.kind === 'greeting') {
    await ctx.reply(intent.text, {
      parse_mode: 'Markdown',
      reply_markup: buildMainMenuKeyboard(),
    });
    return;
  }

  if (intent.kind === 'tools') {
    const kb = new InlineKeyboard()
      .url('🛠 Open SmoothConvert Tools', SMOOTH_CONVERT_URL)
      .row()
      .text('📩 Request / Upload Document', 'menu:request')
      .text('🏠 Main Menu', 'bk:home');
    await ctx.reply(intent.text, { parse_mode: 'Markdown', reply_markup: kb });
    return;
  }

  if (intent.kind === 'upload_guide' || intent.kind === 'help_guide') {
    const kb = new InlineKeyboard()
      .text('📩 Request / Message Admin', 'menu:request')
      .url('🛠 SmoothConvert Tools', SMOOTH_CONVERT_URL)
      .row()
      .text('🏠 Main Menu', 'bk:home');
    await ctx.reply(intent.text, { parse_mode: 'Markdown', reply_markup: kb });
    return;
  }

  if (intent.kind === 'direct_request') {
    // Check if matching materials already exist before filing a request
    const existing = await searchPublishedDocumentsByText(text, 0, PAGE_SIZE);
    if (existing.total > 0) {
      await runTextSearch(ctx, stateKey, text, 0);
      return;
    }
    await submitStudentTextToInbox(ctx, text, intent.messageType, intent.text);
    return;
  }

  await runTextSearch(ctx, stateKey, text, 0);
}

async function runTextSearch(ctx: Context, stateKey: string, queryText: string, page = 0) {
  const state = getNavState(stateKey);
  state.lastSearchQuery = queryText;
  state.awaitingSearch = false;
  state.awaitingAdminMessage = false;

  const { documents, total } = await searchPublishedDocumentsByText(queryText, page, PAGE_SIZE);

  if (page === 0 && ctx.from) {
    const userDbId = await upsertTelegramUser(ctx.from);
    await logTelegramSearch(userDbId, queryText, total);
  }

  if (total === 0) {
    const kb = new InlineKeyboard()
      .text('📩 Request This from Admin', 'req:last')
      .row()
      .url('🛠 File & PDF Tools', SMOOTH_CONVERT_URL)
      .text('🔍 Try Another Search', 'menu:search')
      .row()
      .text('📚 Browse', 'menu:browse')
      .text('🏠 Main Menu', 'bk:home');

    await renderOrEdit(
      ctx,
      `No matching published materials found for *"${escapeMarkdown(queryText)}"*.\n\nYou can send this request directly to the *Admin Message Box*, use *SmoothConvert Tools* to prepare documents, or browse by department.`,
      kb,
    );
    return;
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const kb = new InlineKeyboard();
  for (const doc of documents) {
    const yearSuffix = doc.exam_year ? ` (${doc.exam_year})` : '';
    kb.text(`📥 ${doc.title}${yearSuffix}`.slice(0, 60), `doc:${doc.id}`).row();
  }
  if (totalPages > 1) {
    if (page > 0) kb.text('◀️ Prev', `sp:${page - 1}`);
    if (page < totalPages - 1) kb.text('Next ▶️', `sp:${page + 1}`);
    kb.row();
  }
  kb.text('🔍 New Search', 'menu:search').text('🏠 Main Menu', 'bk:home');

  const lines = [
    `🔍 *Search Results for:* "${escapeMarkdown(queryText)}"`,
    `Found ${total} matching material${total === 1 ? '' : 's'} (Page ${page + 1}/${totalPages}):`,
    '',
    ...documents.map((doc, i) => formatDocumentLine(doc, page * PAGE_SIZE + i)),
  ];

  await renderOrEdit(ctx, lines.join('\n'), kb);
}

async function sendRequestedDocument(ctx: Context, documentId: string) {
  const doc = await getPublishedDocumentById(documentId);
  if (!doc) {
    await ctx.reply('Sorry, this document is no longer available or has been unpublished.');
    return;
  }

  const telegramUserDbId = ctx.from ? await upsertTelegramUser(ctx.from) : null;
  const caption = buildDocumentCaption(doc);

  let sentSuccessfully = false;
  let newFileId: string | undefined;

  // 1. Fast path: try cached Telegram file_id
  if (doc.telegram_file_id) {
    try {
      await ctx.replyWithDocument(doc.telegram_file_id, { caption });
      sentSuccessfully = true;
    } catch {
      // Cached file_id might be invalid/expired; fall back to Storage upload
      await clearCachedTelegramFileId(doc.id);
    }
  }

  // 2. Fallback / first-time path: stream PDF from Supabase Storage & cache file_id
  if (!sentSuccessfully) {
    const statusMsg = await ctx.reply(`⏳ Preparing *${escapeMarkdown(doc.title)}*...`, {
      parse_mode: 'Markdown',
    });

    try {
      const pdfBuffer = await downloadPdfFromStorage(doc.storage_bucket, doc.storage_path);
      const sentMessage = await ctx.replyWithDocument(
        new InputFile(pdfBuffer, doc.file_name),
        { caption },
      );
      newFileId = sentMessage.document?.file_id;
      sentSuccessfully = true;
    } finally {
      if (ctx.chat) {
        await ctx.api.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
      }
    }
  }

  if (sentSuccessfully) {
    await recordBotDownload({
      documentId: doc.id,
      currentDownloadCount: doc.download_count,
      telegramUserDbId,
      newTelegramFileId: newFileId,
      documentTitle: doc.title,
    });
  }
}

export interface BotRuntimeStatus {
  configured: boolean;
  running: boolean;
  mode: 'polling' | 'webhook' | 'inactive';
  username: string | null;
  error: string | null;
}

class CampusBotManager {
  private bot: Bot | null = null;
  private startPromise: Promise<void> | null = null;
  private pollingRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private isStopping = false;
  private status: BotRuntimeStatus = {
    configured: false,
    running: false,
    mode: 'inactive',
    username: null,
    error: null,
  };

  getStatus(): BotRuntimeStatus {
    return { ...this.status };
  }

  getBot(): Bot | null {
    return this.bot;
  }

  async ensureBotReady(): Promise<Bot | null> {
    if (this.bot && this.status.running) {
      return this.bot;
    }
    if (!this.startPromise) {
      await this.start();
    } else {
      await this.startPromise;
    }
    return this.bot;
  }

  private createBotInstance(token: string): Bot {
    const bot = new Bot(token);

    bot.catch((err) => {
      console.error('[TelegramBot] Error handling update:', err.error);
      err.ctx
        .reply('Something went wrong while processing your request. Please try again or use /start.')
        .catch(() => {});
    });

    // Record user activity for all commands/messages/callbacks
    bot.use(async (ctx, next) => {
      if (ctx.from) {
        upsertTelegramUser(ctx.from).catch(() => {});
      }
      await next();
    });

    bot.command('start', async (ctx) => {
      const stateKey = getStateKey(ctx);
      if (ctx.chat) {
        navStates.set(stateKey, {});
      }
      const payload = ctx.match?.trim().toLowerCase();
      if (payload === 'request') {
        await promptForAdminMessage(ctx, stateKey);
        return;
      }
      if (payload === 'tools') {
        await showToolsCard(ctx);
        return;
      }
      await showMainMenu(ctx);
    });

    bot.command('help', async (ctx) => {
      const kb = new InlineKeyboard()
        .text('📩 Request / Message Admin', 'menu:request')
        .url('🛠 Conversion Tools', SMOOTH_CONVERT_URL)
        .row()
        .text('🏠 Main Menu', 'bk:home');
      await ctx.reply(buildHelpText(), { parse_mode: 'Markdown', reply_markup: kb });
    });

    bot.command('tools', async (ctx) => {
      await showToolsCard(ctx);
    });

    bot.command('request', async (ctx) => {
      if (!ctx.chat) return;
      const inlineText = ctx.match?.trim();
      if (inlineText) {
        await submitStudentTextToInbox(ctx, inlineText, 'request');
      } else {
        await promptForAdminMessage(ctx, getStateKey(ctx));
      }
    });

    bot.command('departments', async (ctx) => {
      await showDepartments(ctx, 0);
    });

    bot.command('latest', async (ctx) => {
      await showLatestDocuments(ctx, 0);
    });

    bot.command('cancel', async (ctx) => {
      if (ctx.chat) {
        const state = getNavState(getStateKey(ctx));
        state.awaitingSearch = false;
        state.awaitingAdminMessage = false;
      }
      await showMainMenu(ctx);
    });

    bot.command('search', async (ctx) => {
      if (!ctx.chat) return;
      const stateKey = getStateKey(ctx);
      const inlineQuery = ctx.match?.trim();
      if (inlineQuery) {
        await runTextSearch(ctx, stateKey, inlineQuery, 0);
      } else {
        await promptForSearch(ctx, stateKey);
      }
    });

    bot.on('callback_query:data', async (ctx) => {
      const data = ctx.callbackQuery.data;
      const chatId = ctx.chat?.id;
      if (!chatId) {
        await ctx.answerCallbackQuery();
        return;
      }

      const stateKey = getStateKey(ctx);
      const state = getNavState(stateKey);
      let callbackAnswered = false;

      try {
        if (data === 'menu:browse' || data === 'menu:depts' || data === 'bk:depts') {
          state.awaitingSearch = false;
          state.awaitingAdminMessage = false;
          await showDepartments(ctx, 0);
        } else if (data === 'menu:search') {
          state.awaitingAdminMessage = false;
          await promptForSearch(ctx, stateKey);
        } else if (data === 'menu:request') {
          await promptForAdminMessage(ctx, stateKey);
        } else if (data === 'req:cancel' || data === 'search:cancel') {
          state.awaitingSearch = false;
          state.awaitingAdminMessage = false;
          await showMainMenu(ctx);
        } else if (data === 'req:last') {
          state.awaitingAdminMessage = false;
          const queryText = state.lastSearchQuery?.trim();
          if (queryText) {
            await submitStudentTextToInbox(ctx, `Requested material: ${queryText}`, 'request');
          } else {
            await promptForAdminMessage(ctx, stateKey);
          }
        } else if (data === 'menu:latest') {
          state.awaitingSearch = false;
          state.awaitingAdminMessage = false;
          await showLatestDocuments(ctx, 0);
        } else if (data === 'menu:help') {
          state.awaitingSearch = false;
          state.awaitingAdminMessage = false;
          const kb = new InlineKeyboard()
            .text('📩 Request / Message Admin', 'menu:request')
            .url('🛠 Conversion Tools', SMOOTH_CONVERT_URL)
            .row()
            .text('🏠 Main Menu', 'bk:home');
          await renderOrEdit(ctx, buildHelpText(), kb);
        } else if (data === 'bk:home') {
          state.awaitingSearch = false;
          state.awaitingAdminMessage = false;
          await showMainMenu(ctx);
        } else if (data === 'bk:years') {
          await showAcademicYears(ctx, state);
        } else if (data === 'bk:sems') {
          await showSemesters(ctx, state);
        } else if (data === 'bk:subjs') {
          await showSubjects(ctx, state, 0);
        } else if (data === 'bk:cats') {
          await showCategories(ctx, state);
        } else if (data.startsWith('pg:depts:')) {
          await showDepartments(ctx, Number(data.slice('pg:depts:'.length)) || 0);
        } else if (data.startsWith('pg:subjs:')) {
          await showSubjects(ctx, state, Number(data.slice('pg:subjs:'.length)) || 0);
        } else if (data.startsWith('lp:')) {
          await showLatestDocuments(ctx, Number(data.slice('lp:'.length)) || 0);
        } else if (data.startsWith('dp:')) {
          await showBrowseDocuments(ctx, state, Number(data.slice('dp:'.length)) || 0);
        } else if (data.startsWith('sp:')) {
          const page = Number(data.slice('sp:'.length)) || 0;
          if (state.lastSearchQuery) {
            await runTextSearch(ctx, stateKey, state.lastSearchQuery, page);
          } else {
            await promptForSearch(ctx, stateKey);
          }
        } else if (data.startsWith('d:')) {
          const deptId = data.slice(2);
          const depts = await listActiveDepartments();
          const match = depts.find((d) => d.id === deptId);
          state.deptId = deptId;
          state.deptName = match ? `${match.code} — ${match.name}` : 'Department';
          state.yearId = undefined;
          state.semId = undefined;
          state.subjectId = undefined;
          state.categoryId = undefined;
          await showAcademicYears(ctx, state);
        } else if (data.startsWith('y:')) {
          const yearId = data.slice(2);
          const years = await listActiveAcademicYears();
          const match = years.find((y) => y.id === yearId);
          state.yearId = yearId;
          state.yearName = match?.name || 'Academic Year';
          state.semId = undefined;
          state.subjectId = undefined;
          state.categoryId = undefined;
          await showSemesters(ctx, state);
        } else if (data.startsWith('m:')) {
          const semId = data.slice(2);
          const sems = state.yearId ? await listSemestersByYear(state.yearId) : [];
          const match = sems.find((s) => s.id === semId);
          state.semId = semId;
          state.semName = match?.name || 'Semester';
          state.subjectId = undefined;
          state.categoryId = undefined;
          await showSubjects(ctx, state, 0);
        } else if (data.startsWith('s:')) {
          const subjectId = data.slice(2);
          const subjs =
            state.deptId && state.yearId && state.semId
              ? await listSubjectsByHierarchy(state.deptId, state.yearId, state.semId)
              : [];
          const match = subjs.find((s) => s.id === subjectId);
          state.subjectId = subjectId;
          state.subjectName = match ? `${match.code} — ${match.name}` : 'Subject';
          state.categoryId = undefined;
          await showCategories(ctx, state);
        } else if (data.startsWith('c:')) {
          const categoryId = data.slice(2);
          const cats = await listActiveCategories();
          const match = cats.find((c) => c.id === categoryId);
          state.categoryId = categoryId;
          state.categoryName = match?.name || 'Documents';
          await showBrowseDocuments(ctx, state, 0);
        } else if (data.startsWith('doc:')) {
          const docId = data.slice(4);
          await ctx.answerCallbackQuery({ text: 'Sending PDF...' });
          callbackAnswered = true;
          await sendRequestedDocument(ctx, docId);
          return;
        }
      } catch (err) {
        console.error('[TelegramBot] Callback error:', err);
        if (!callbackAnswered) {
          await ctx
            .answerCallbackQuery({
              text: 'Could not load this step. Please try again.',
              show_alert: true,
            })
            .catch(() => {});
        } else {
          await ctx
            .reply('Unable to send that PDF right now. Please try again.')
            .catch(() => {});
        }
        return;
      }

      if (!callbackAnswered) {
        await ctx.answerCallbackQuery().catch(() => {});
      }
    });

    // Student document / photo submission handler (sends to Admin Message Box for review/upload)
    bot.on('message:document', async (ctx) => {
      const doc = ctx.message.document;
      const userDbId = ctx.from ? await upsertTelegramUser(ctx.from) : null;
      const senderName = ctx.from
        ? [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ') || null
        : null;
      const state = getNavState(getStateKey(ctx));
      state.awaitingAdminMessage = false;

      await createStudentMessage({
        telegramUserDbId: userDbId,
        telegramId: ctx.from?.id ?? ctx.chat.id,
        telegramChatId: ctx.chat.id,
        senderName,
        senderUsername: ctx.from?.username ?? null,
        messageType: 'document_submission',
        messageText: ctx.message.caption?.trim() || `Submitted document: ${doc.file_name || 'file'}`,
        telegramFileId: doc.file_id,
        fileName: doc.file_name ?? 'document',
        mimeType: doc.mime_type ?? 'application/octet-stream',
      });

      const kb = new InlineKeyboard()
        .url('🛠 Conversion Tools', SMOOTH_CONVERT_URL)
        .text('🏠 Main Menu', 'bk:home');

      await ctx.reply(
        '📎 Thank you! Your document has been received in the Admin Message Box for review and upload.',
        { reply_markup: kb },
      );
    });

    bot.on('message:photo', async (ctx) => {
      const photos = ctx.message.photo;
      const largest = photos[photos.length - 1];
      if (!largest) return;

      const userDbId = ctx.from ? await upsertTelegramUser(ctx.from) : null;
      const senderName = ctx.from
        ? [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ') || null
        : null;
      const state = getNavState(getStateKey(ctx));
      state.awaitingAdminMessage = false;

      await createStudentMessage({
        telegramUserDbId: userDbId,
        telegramId: ctx.from?.id ?? ctx.chat.id,
        telegramChatId: ctx.chat.id,
        senderName,
        senderUsername: ctx.from?.username ?? null,
        messageType: 'document_submission',
        messageText: ctx.message.caption?.trim() || 'Submitted image/notes photo',
        telegramFileId: largest.file_id,
        fileName: `photo_${largest.file_unique_id}.jpg`,
        mimeType: 'image/jpeg',
      });

      const kb = new InlineKeyboard()
        .url('🛠 Convert Image to PDF (SmoothConvert)', SMOOTH_CONVERT_URL)
        .row()
        .text('🏠 Main Menu', 'bk:home');

      await ctx.reply(
        '🖼 Thank you! Your image has been received in the Admin Message Box. Tip: you can also use SmoothConvert to turn images into PDFs.',
        { reply_markup: kb },
      );
    });

    // Natural-language text search, contextual auto-reply, or Admin Request handler
    bot.on('message:text', async (ctx) => {
      const text = ctx.message.text.trim();
      if (!text || text.startsWith('/')) return;

      await handleIncomingTextMessage(ctx, getStateKey(ctx), text);
    });

    // Public channel post handler (allows commands & search queries directly inside the channel)
    bot.on('channel_post:text', async (ctx) => {
      const rawText = ctx.channelPost.text.trim();
      if (!rawText) return;
      const stateKey = getStateKey(ctx);

      const lower = rawText.toLowerCase();
      if (lower === '/start' || lower.startsWith('/start@')) {
        navStates.set(stateKey, {});
        await showMainMenu(ctx);
        return;
      }
      if (lower === '/help' || lower.startsWith('/help@')) {
        const kb = new InlineKeyboard()
          .url('🛠 Conversion Tools', SMOOTH_CONVERT_URL)
          .text('🏠 Main Menu', 'bk:home');
        await ctx.reply(buildHelpText(), { parse_mode: 'Markdown', reply_markup: kb });
        return;
      }
      if (lower === '/tools' || lower.startsWith('/tools@')) {
        await showToolsCard(ctx);
        return;
      }
      if (lower === '/request' || lower.startsWith('/request@')) {
        const inlineText = rawText.replace(/^\/request(@\S+)?\s*/i, '').trim();
        if (inlineText) {
          await submitStudentTextToInbox(ctx, inlineText, 'request');
        } else {
          await promptForAdminMessage(ctx, stateKey);
        }
        return;
      }
      if (lower === '/departments' || lower.startsWith('/departments@')) {
        await showDepartments(ctx, 0);
        return;
      }
      if (lower === '/latest' || lower.startsWith('/latest@')) {
        await showLatestDocuments(ctx, 0);
        return;
      }
      if (lower === '/cancel' || lower.startsWith('/cancel@')) {
        const st = getNavState(stateKey);
        st.awaitingSearch = false;
        st.awaitingAdminMessage = false;
        await showMainMenu(ctx);
        return;
      }
      if (lower.startsWith('/search')) {
        const query = rawText.replace(/^\/search(@\S+)?\s*/i, '').trim();
        if (query) {
          await runTextSearch(ctx, stateKey, query, 0);
        } else {
          await promptForSearch(ctx, stateKey);
        }
        return;
      }

      if (rawText.startsWith('/')) return;
      await handleIncomingTextMessage(ctx, stateKey, rawText);
    });

    return bot;
  }

  async start(): Promise<void> {
    if (this.startPromise) {
      return this.startPromise;
    }
    this.isStopping = false;
    this.startPromise = this.performStart();
    try {
      await this.startPromise;
    } finally {
      this.startPromise = null;
    }
  }

  private async performStart(): Promise<void> {
    if (!env.telegramBotToken) {
      this.status = {
        configured: false,
        running: false,
        mode: 'inactive',
        username: null,
        error: 'TELEGRAM_BOT_TOKEN not set',
      };
      return;
    }

    try {
      const bot = this.bot ?? this.createBotInstance(env.telegramBotToken);
      await bot.init();
      const me = bot.botInfo;

      this.bot = bot;

      bot.api
        .setMyCommands([
          { command: 'start', description: 'Open main menu' },
          { command: 'search', description: 'Search study materials' },
          { command: 'latest', description: 'View latest uploads' },
          { command: 'departments', description: 'Browse by department' },
          { command: 'request', description: 'Request material or message admin' },
          { command: 'tools', description: 'Open SmoothConvert PDF tools' },
          { command: 'help', description: 'Show search examples & help' },
        ])
        .catch((cmdErr) => {
          console.warn('[TelegramBot] setMyCommands notice:', cmdErr);
        });

      if (env.nodeEnv === 'production' && env.telegramWebhookUrl) {
        await bot.api.setWebhook(env.telegramWebhookUrl, {
          secret_token: env.telegramWebhookSecret || undefined,
          allowed_updates: ['message', 'callback_query', 'channel_post'],
        });
        this.status = {
          configured: true,
          running: true,
          mode: 'webhook',
          username: me.username ?? null,
          error: null,
        };
        console.log(`[TelegramBot] Webhook configured (${env.telegramWebhookUrl}) for @${me.username}`);
      } else {
        // Never wipe an active remote HTTPS production webhook during local dev unless explicitly requested
        const existingWebhook = await bot.api.getWebhookInfo().catch(() => null);
        if (
          env.nodeEnv !== 'production' &&
          existingWebhook?.url &&
          process.env.ENABLE_LOCAL_BOT_POLLING !== 'true'
        ) {
          this.status = {
            configured: true,
            running: true,
            mode: 'webhook',
            username: me.username ?? null,
            error: null,
          };
          console.log(
            `[TelegramBot] Remote webhook active (${existingWebhook.url}); skipping local polling to avoid disconnecting production.`,
          );
          return;
        }

        // Ensure any leftover webhook is removed before starting long polling
        await bot.api.deleteWebhook({ drop_pending_updates: false });
        this.status = {
          configured: true,
          running: true,
          mode: 'polling',
          username: me.username ?? null,
          error: null,
        };
        console.log(`[TelegramBot] Connected via long polling as @${me.username}`);

        // bot.start() resolves only when stopped, so run without awaiting
        bot.start({
          allowed_updates: ['message', 'callback_query', 'channel_post'],
          onStart: (botInfo) => {
            this.status.running = true;
            this.status.username = botInfo.username ?? this.status.username;
          },
        }).catch((err) => {
          console.error('[TelegramBot] Polling stopped with error:', err);
          this.status.running = false;
          this.status.error = err instanceof Error ? err.message : 'Polling error';
          if (!this.isStopping) {
            if (this.pollingRetryTimer) clearTimeout(this.pollingRetryTimer);
            this.pollingRetryTimer = setTimeout(() => {
              this.start().catch(() => {});
            }, 6000);
          }
        });
      }
    } catch (err) {
      console.error('[TelegramBot] Failed to initialize bot:', err);
      this.status = {
        configured: true,
        running: false,
        mode: 'inactive',
        username: null,
        error: err instanceof Error ? err.message : 'Bot initialization failed',
      };
    }
  }

  async stop(): Promise<void> {
    this.isStopping = true;
    if (this.pollingRetryTimer) {
      clearTimeout(this.pollingRetryTimer);
      this.pollingRetryTimer = null;
    }
    if (this.bot && this.status.mode === 'polling') {
      await this.bot.stop();
      this.status.running = false;
      this.status.mode = 'inactive';
    }
  }
}

export const campusBotManager = new CampusBotManager();
