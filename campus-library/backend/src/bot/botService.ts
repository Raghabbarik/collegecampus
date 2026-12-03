import { env } from '../config/env';
import { getSupabaseAdmin } from '../config/supabase';
import { parseStudentSearchQuery } from './searchParser';

export const DEFAULT_WELCOME_MESSAGE =
  'Welcome to Campus Library!\n\nFind college study materials, previous-year question papers, notes, assignments and syllabus.\n\nChoose an option below.';

export interface BotDocument {
  id: string;
  permanent_id: string;
  title: string;
  description: string | null;
  exam_year: number | null;
  file_name: string;
  storage_bucket: string;
  storage_path: string;
  file_size_bytes: number;
  telegram_file_id: string | null;
  download_count: number;
  published_at: string | null;
  departments?: { id: string; name: string; code: string } | null;
  academic_years?: { id: string; name: string; year_number: number } | null;
  semesters?: { id: string; name: string; semester_number: number } | null;
  subjects?: { id: string; name: string; code: string } | null;
  document_categories?: { id: string; name: string; slug: string } | null;
}

const BOT_DOC_SELECT =
  'id, permanent_id, title, description, exam_year, file_name, storage_bucket, storage_path, file_size_bytes, telegram_file_id, download_count, published_at, departments(id, name, code), academic_years(id, name, year_number), semesters(id, name, semester_number), subjects(id, name, code), document_categories(id, name, slug)';

function unwrapSingle<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function normalizeDoc(row: Record<string, unknown>): BotDocument {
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
    departments: unwrapSingle(row.departments as BotDocument['departments']),
    academic_years: unwrapSingle(row.academic_years as BotDocument['academic_years']),
    semesters: unwrapSingle(row.semesters as BotDocument['semesters']),
    subjects: unwrapSingle(row.subjects as BotDocument['subjects']),
    document_categories: unwrapSingle(
      row.document_categories as BotDocument['document_categories'],
    ),
  };
}

export async function upsertTelegramUser(user: {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
  language_code?: string;
}): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('telegram_users')
    .upsert(
      {
        telegram_id: user.id,
        username: user.username ?? null,
        first_name: user.first_name ?? null,
        last_name: user.last_name ?? null,
        language_code: user.language_code ?? null,
        last_active_at: new Date().toISOString(),
      },
      { onConflict: 'telegram_id' },
    )
    .select('id')
    .single();

  if (error) {
    console.error('[BotService] Failed to upsert telegram_user:', error.message);
    return null;
  }
  return data.id;
}

export async function getWelcomeMessage(): Promise<string> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return DEFAULT_WELCOME_MESSAGE;

  const { data } = await supabase
    .from('bot_settings')
    .select('welcome_message')
    .eq('setting_key', 'default')
    .maybeSingle();

  return data?.welcome_message?.trim() || DEFAULT_WELCOME_MESSAGE;
}

export async function listActiveDepartments() {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('departments')
    .select('id, name, code')
    .eq('is_active', true)
    .order('name', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listActiveAcademicYears() {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('academic_years')
    .select('id, name, year_number')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('year_number', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listSemestersByYear(academicYearId: string) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('semesters')
    .select('id, name, semester_number, academic_year_id')
    .eq('academic_year_id', academicYearId)
    .eq('is_active', true)
    .order('semester_number', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listSubjectsByHierarchy(
  departmentId: string,
  academicYearId: string,
  semesterId: string,
) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('subjects')
    .select('id, name, code')
    .eq('department_id', departmentId)
    .eq('academic_year_id', academicYearId)
    .eq('semester_id', semesterId)
    .eq('is_active', true)
    .order('code', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listActiveCategories() {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('document_categories')
    .select('id, name, slug')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listPublishedDocumentsForSubjectCategory(params: {
  subjectId: string;
  categoryId: string;
  page: number;
  pageSize: number;
}): Promise<{ documents: BotDocument[]; total: number }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { documents: [], total: 0 };

  const from = params.page * params.pageSize;
  const to = from + params.pageSize - 1;

  const { data, count, error } = await supabase
    .from('documents')
    .select(BOT_DOC_SELECT, { count: 'exact' })
    .eq('subject_id', params.subjectId)
    .eq('category_id', params.categoryId)
    .eq('is_published', true)
    .order('exam_year', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) throw new Error(error.message);
  return {
    documents: (data ?? []).map((row) => normalizeDoc(row as Record<string, unknown>)),
    total: count ?? 0,
  };
}

export async function listLatestPublishedDocuments(
  page: number,
  pageSize: number,
): Promise<{ documents: BotDocument[]; total: number }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { documents: [], total: 0 };

  const from = page * pageSize;
  const to = from + pageSize - 1;

  const { data, count, error } = await supabase
    .from('documents')
    .select(BOT_DOC_SELECT, { count: 'exact' })
    .eq('is_published', true)
    .order('published_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) throw new Error(error.message);
  return {
    documents: (data ?? []).map((row) => normalizeDoc(row as Record<string, unknown>)),
    total: count ?? 0,
  };
}

export async function searchPublishedDocumentsByText(
  queryText: string,
  page: number,
  pageSize: number,
): Promise<{ documents: BotDocument[]; total: number; summary: string }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { documents: [], total: 0, summary: '' };

  const [departmentsRes, subjectsRes, categoriesRes, semestersRes, yearsRes] = await Promise.all([
    supabase.from('departments').select('id, name, code').eq('is_active', true),
    supabase
      .from('subjects')
      .select('id, department_id, academic_year_id, semester_id, name, code')
      .eq('is_active', true),
    supabase.from('document_categories').select('id, name, slug').eq('is_active', true),
    supabase.from('semesters').select('id, semester_number, academic_year_id').eq('is_active', true),
    supabase.from('academic_years').select('id, year_number').eq('is_active', true),
  ]);

  const parsed = parseStudentSearchQuery(queryText, {
    departments: departmentsRes.data ?? [],
    subjects: subjectsRes.data ?? [],
    categories: categoriesRes.data ?? [],
  });

  if (parsed.permanentId) {
    const { data, error } = await supabase
      .from('documents')
      .select(BOT_DOC_SELECT)
      .eq('permanent_id', parsed.permanentId)
      .eq('is_published', true)
      .limit(1);

    if (error) throw new Error(error.message);
    const docs = (data ?? []).map((r) => normalizeDoc(r as Record<string, unknown>));
    return {
      documents: docs,
      total: docs.length,
      summary: `ID: ${parsed.permanentId}`,
    };
  }

  let query = supabase.from('documents').select(BOT_DOC_SELECT).eq('is_published', true);

  if (parsed.departmentIds.length > 0) {
    query = query.in('department_id', parsed.departmentIds);
  }
  if (parsed.subjectIds.length > 0) {
    query = query.in('subject_id', parsed.subjectIds);
  }
  if (parsed.categoryIds.length > 0) {
    query = query.in('category_id', parsed.categoryIds);
  }
  if (parsed.examYear) {
    query = query.eq('exam_year', parsed.examYear);
  }
  if (parsed.semesterNumber) {
    const matchingSemIds = (semestersRes.data ?? [])
      .filter((s) => s.semester_number === parsed.semesterNumber)
      .map((s) => s.id);
    if (matchingSemIds.length === 0) {
      return { documents: [], total: 0, summary: queryText };
    }
    query = query.in('semester_id', matchingSemIds);
  }
  if (parsed.yearNumber) {
    const matchingYearIds = (yearsRes.data ?? [])
      .filter((y) => y.year_number === parsed.yearNumber)
      .map((y) => y.id);
    if (matchingYearIds.length === 0) {
      return { documents: [], total: 0, summary: queryText };
    }
    query = query.in('academic_year_id', matchingYearIds);
  }

  const { data, error } = await query
    .order('exam_year', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw new Error(error.message);

  let docs = (data ?? []).map((r) => normalizeDoc(r as Record<string, unknown>));

  if (parsed.keywords.length > 0) {
    const keywordFiltered = docs.filter((doc) => {
      const haystack = [
        doc.title,
        doc.description || '',
        doc.file_name,
        doc.permanent_id,
        doc.subjects?.name || '',
        doc.subjects?.code || '',
        doc.departments?.name || '',
        doc.departments?.code || '',
      ]
        .join(' ')
        .toLowerCase();

      return parsed.keywords.every((kw) => haystack.includes(kw));
    });

    if (keywordFiltered.length > 0 || (parsed.departmentIds.length === 0 && parsed.subjectIds.length === 0 && parsed.categoryIds.length === 0 && !parsed.semesterNumber && !parsed.examYear)) {
      docs = keywordFiltered;
    }
  }

  const total = docs.length;
  const start = page * pageSize;
  return {
    documents: docs.slice(start, start + pageSize),
    total,
    summary: queryText,
  };
}

export async function getPublishedDocumentById(documentId: string): Promise<BotDocument | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('documents')
    .select(BOT_DOC_SELECT)
    .eq('id', documentId)
    .eq('is_published', true)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  return normalizeDoc(data as Record<string, unknown>);
}

export async function downloadPdfFromStorage(
  bucket: string,
  storagePath: string,
): Promise<Buffer> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error('Storage client unavailable.');
  }

  const { data, error } = await supabase.storage
    .from(bucket || env.supabaseStorageBucket)
    .download(storagePath);

  if (error || !data) {
    throw new Error(error?.message || 'Failed to download PDF from storage.');
  }

  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export async function recordBotDownload(params: {
  documentId: string;
  currentDownloadCount: number;
  telegramUserDbId: string | null;
  newTelegramFileId?: string;
  documentTitle: string;
}): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  const updateFields: Record<string, unknown> = {
    download_count: params.currentDownloadCount + 1,
  };
  if (params.newTelegramFileId) {
    updateFields.telegram_file_id = params.newTelegramFileId;
  }

  await Promise.all([
    supabase.from('documents').update(updateFields).eq('id', params.documentId),
    supabase.from('downloads').insert({
      document_id: params.documentId,
      telegram_user_id: params.telegramUserDbId,
      source: 'telegram_bot',
    }),
    supabase.from('activity_logs').insert({
      actor_type: 'telegram_user',
      telegram_user_id: params.telegramUserDbId,
      action: 'telegram_document_downloaded',
      entity_type: 'documents',
      entity_id: params.documentId,
      metadata: { title: params.documentTitle },
    }),
  ]);
}

export async function clearCachedTelegramFileId(documentId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  await supabase.from('documents').update({ telegram_file_id: null }).eq('id', documentId);
}

export async function logTelegramSearch(
  telegramUserDbId: string | null,
  queryText: string,
  resultCount: number,
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  await supabase.from('activity_logs').insert({
    actor_type: 'telegram_user',
    telegram_user_id: telegramUserDbId,
    action: 'telegram_search',
    entity_type: 'documents',
    metadata: { query: queryText, resultCount },
  });
}

export async function createStudentMessage(params: {
  telegramUserDbId: string | null;
  telegramId: number;
  telegramChatId: number;
  senderName: string | null;
  senderUsername: string | null;
  messageType: 'request' | 'help' | 'document_submission';
  messageText: string;
  telegramFileId?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
}): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('student_messages')
    .insert({
      telegram_user_id: params.telegramUserDbId,
      telegram_id: params.telegramId,
      telegram_chat_id: params.telegramChatId,
      sender_name: params.senderName,
      sender_username: params.senderUsername,
      message_type: params.messageType,
      message_text: params.messageText,
      telegram_file_id: params.telegramFileId ?? null,
      file_name: params.fileName ?? null,
      mime_type: params.mimeType ?? null,
      status: 'unread',
    })
    .select('id')
    .single();

  if (error) {
    console.error('[BotService] Failed to save student_message:', error.message);
    return null;
  }

  await supabase.from('activity_logs').insert({
    actor_type: 'telegram_user',
    telegram_user_id: params.telegramUserDbId,
    action:
      params.messageType === 'document_submission'
        ? 'telegram_document_submitted'
        : 'telegram_message_sent',
    entity_type: 'student_messages',
    entity_id: data.id,
    metadata: {
      message_type: params.messageType,
      preview: params.messageText.slice(0, 120),
      file_name: params.fileName ?? null,
    },
  });

  return data.id;
}
