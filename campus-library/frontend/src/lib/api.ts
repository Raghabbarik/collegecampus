const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/$/, '') ||
  'http://localhost:4000';

export interface HealthResponse {
  status: 'healthy' | 'degraded';
  service: string;
  timestamp: string;
  uptimeSeconds: number;
  environment: string;
  integrations: {
    jwtAuth: {
      configured: boolean;
    };
    supabase: {
      configured: boolean;
      connected: boolean;
      latencyMs: number | null;
      error?: string;
    };
    telegramBot: {
      configured: boolean;
      status: string;
    };
    telegramChannel: {
      configured: boolean;
      status: string;
    };
  };
}

export interface AdminProfile {
  id: string;
  authUserId: string;
  email: string;
  fullName: string;
  role: 'super_admin' | 'admin' | 'editor';
}

export interface LoginResponse {
  token: string;
  admin: AdminProfile;
}

export interface DashboardStatsResponse {
  stats: {
    totalDocuments: number;
    totalDepartments: number;
    totalSubjects: number;
    totalTelegramUsers: number;
    totalDownloads: number;
    totalChannelPublications: number;
    unreadMessages?: number;
  };
  recentActivity: Array<{
    id: string;
    actor_type: 'admin' | 'telegram_user' | 'system';
    action: string;
    entity_type: string | null;
    created_at: string;
  }>;
  systemStatus?: {
    databaseConnected: boolean;
    telegramBotConfigured: boolean;
    telegramBotRunning?: boolean;
    telegramBotUsername?: string | null;
    telegramChannelConfigured: boolean;
  };
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AcademicYear {
  id: string;
  name: string;
  year_number: number;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Semester {
  id: string;
  academic_year_id: string;
  name: string;
  semester_number: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  academic_years?: {
    id: string;
    name: string;
    year_number: number;
  } | null;
}

export interface Subject {
  id: string;
  department_id: string;
  academic_year_id: string;
  semester_id: string;
  name: string;
  code: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  departments?: { id: string; name: string; code: string } | null;
  academic_years?: { id: string; name: string; year_number: number } | null;
  semesters?: { id: string; name: string; semester_number: number } | null;
}

export interface DocumentCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DocumentItem {
  id: string;
  permanent_id: string;
  title: string;
  description: string | null;
  department_id: string;
  academic_year_id: string;
  semester_id: string;
  subject_id: string;
  category_id: string;
  exam_year: number | null;
  file_name: string;
  storage_bucket: string;
  storage_path: string;
  file_size_bytes: number;
  mime_type: string;
  telegram_file_id: string | null;
  is_published: boolean;
  published_at: string | null;
  download_count: number;
  created_at: string;
  updated_at: string;
  departments?: { id: string; name: string; code: string } | null;
  academic_years?: { id: string; name: string; year_number: number } | null;
  semesters?: { id: string; name: string; semester_number: number } | null;
  subjects?: { id: string; name: string; code: string } | null;
  document_categories?: { id: string; name: string; slug: string } | null;
}

export interface DocumentsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  departmentId?: string;
  academicYearId?: string;
  semesterId?: string;
  subjectId?: string;
  categoryId?: string;
  examYear?: string;
  isPublished?: '' | 'true' | 'false';
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  accessToken?: string | null,
): Promise<T> {
  const headers = new Headers(options.headers);
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isFormData && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  const effectiveToken =
    accessToken ??
    (typeof window !== 'undefined' ? sessionStorage.getItem('campus_library_token') : null);
  if (effectiveToken) {
    headers.set('Authorization', `Bearer ${effectiveToken}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      (payload as { message?: string; error?: string }).message ||
      (payload as { error?: string }).error ||
      `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message);
  }

  return payload as T;
}

export async function fetchHealth(): Promise<{ httpStatus: number; data: HealthResponse }> {
  const response = await fetch(`${API_BASE_URL}/api/health`, {
    credentials: 'include',
  });
  const data = (await response.json()) as HealthResponse;
  return { httpStatus: response.status, data };
}

export async function loginAdmin(email: string, password: string): Promise<LoginResponse> {
  return request<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim(), password }),
  });
}

export async function logoutAdmin(): Promise<void> {
  await request<{ success: boolean }>('/api/auth/logout', { method: 'POST' });
}

export async function fetchAuthMe(accessToken?: string | null): Promise<{ admin: AdminProfile }> {
  return request<{ admin: AdminProfile }>('/api/auth/me', { method: 'GET' }, accessToken);
}

export async function fetchDashboardStats(
  accessToken?: string | null,
): Promise<DashboardStatsResponse> {
  return request<DashboardStatsResponse>(
    '/api/admin/dashboard/stats',
    { method: 'GET' },
    accessToken,
  );
}

// ============================================================================
// Departments
// ============================================================================
export async function fetchDepartments(token?: string | null): Promise<Department[]> {
  const res = await request<{ departments: Department[] }>(
    '/api/admin/departments',
    { method: 'GET' },
    token,
  );
  return res.departments;
}

export async function createDepartment(
  payload: { name: string; code: string; description?: string; is_active?: boolean },
  token?: string | null,
): Promise<Department> {
  const res = await request<{ department: Department }>(
    '/api/admin/departments',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
  return res.department;
}

export async function updateDepartment(
  id: string,
  payload: Partial<{ name: string; code: string; description: string | null; is_active: boolean }>,
  token?: string | null,
): Promise<Department> {
  const res = await request<{ department: Department }>(
    `/api/admin/departments/${id}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
  return res.department;
}

export async function deleteDepartment(id: string, token?: string | null): Promise<void> {
  await request<{ success: boolean }>(`/api/admin/departments/${id}`, { method: 'DELETE' }, token);
}

// ============================================================================
// Academic Years
// ============================================================================
export async function fetchAcademicYears(token?: string | null): Promise<AcademicYear[]> {
  const res = await request<{ academicYears: AcademicYear[] }>(
    '/api/admin/academic-years',
    { method: 'GET' },
    token,
  );
  return res.academicYears;
}

export async function createAcademicYear(
  payload: { name: string; year_number: number; sort_order?: number; is_active?: boolean },
  token?: string | null,
): Promise<AcademicYear> {
  const res = await request<{ academicYear: AcademicYear }>(
    '/api/admin/academic-years',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
  return res.academicYear;
}

export async function updateAcademicYear(
  id: string,
  payload: Partial<{ name: string; year_number: number; sort_order: number; is_active: boolean }>,
  token?: string | null,
): Promise<AcademicYear> {
  const res = await request<{ academicYear: AcademicYear }>(
    `/api/admin/academic-years/${id}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
  return res.academicYear;
}

export async function deleteAcademicYear(id: string, token?: string | null): Promise<void> {
  await request<{ success: boolean }>(
    `/api/admin/academic-years/${id}`,
    { method: 'DELETE' },
    token,
  );
}

// ============================================================================
// Semesters
// ============================================================================
export async function fetchSemesters(
  academicYearId?: string,
  token?: string | null,
): Promise<Semester[]> {
  const qs = academicYearId ? `?academicYearId=${encodeURIComponent(academicYearId)}` : '';
  const res = await request<{ semesters: Semester[] }>(
    `/api/admin/semesters${qs}`,
    { method: 'GET' },
    token,
  );
  return res.semesters;
}

export async function createSemester(
  payload: {
    academic_year_id: string;
    name: string;
    semester_number: number;
    is_active?: boolean;
  },
  token?: string | null,
): Promise<Semester> {
  const res = await request<{ semester: Semester }>(
    '/api/admin/semesters',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
  return res.semester;
}

export async function updateSemester(
  id: string,
  payload: Partial<{
    academic_year_id: string;
    name: string;
    semester_number: number;
    is_active: boolean;
  }>,
  token?: string | null,
): Promise<Semester> {
  const res = await request<{ semester: Semester }>(
    `/api/admin/semesters/${id}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
  return res.semester;
}

export async function deleteSemester(id: string, token?: string | null): Promise<void> {
  await request<{ success: boolean }>(`/api/admin/semesters/${id}`, { method: 'DELETE' }, token);
}

// ============================================================================
// Subjects
// ============================================================================
export async function fetchSubjects(
  filters?: { departmentId?: string; academicYearId?: string; semesterId?: string },
  token?: string | null,
): Promise<Subject[]> {
  const params = new URLSearchParams();
  if (filters?.departmentId) params.set('departmentId', filters.departmentId);
  if (filters?.academicYearId) params.set('academicYearId', filters.academicYearId);
  if (filters?.semesterId) params.set('semesterId', filters.semesterId);
  const qs = params.toString() ? `?${params.toString()}` : '';

  const res = await request<{ subjects: Subject[] }>(
    `/api/admin/subjects${qs}`,
    { method: 'GET' },
    token,
  );
  return res.subjects;
}

export async function createSubject(
  payload: {
    department_id: string;
    academic_year_id: string;
    semester_id: string;
    name: string;
    code: string;
    description?: string;
    is_active?: boolean;
  },
  token?: string | null,
): Promise<Subject> {
  const res = await request<{ subject: Subject }>(
    '/api/admin/subjects',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
  return res.subject;
}

export async function updateSubject(
  id: string,
  payload: Partial<{
    department_id: string;
    academic_year_id: string;
    semester_id: string;
    name: string;
    code: string;
    description: string | null;
    is_active: boolean;
  }>,
  token?: string | null,
): Promise<Subject> {
  const res = await request<{ subject: Subject }>(
    `/api/admin/subjects/${id}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
  return res.subject;
}

export async function deleteSubject(id: string, token?: string | null): Promise<void> {
  await request<{ success: boolean }>(`/api/admin/subjects/${id}`, { method: 'DELETE' }, token);
}

// ============================================================================
// Document Categories
// ============================================================================
export async function fetchCategories(token?: string | null): Promise<DocumentCategory[]> {
  const res = await request<{ categories: DocumentCategory[] }>(
    '/api/admin/categories',
    { method: 'GET' },
    token,
  );
  return res.categories;
}

export async function createCategory(
  payload: {
    name: string;
    slug?: string;
    description?: string;
    sort_order?: number;
    is_active?: boolean;
  },
  token?: string | null,
): Promise<DocumentCategory> {
  const res = await request<{ category: DocumentCategory }>(
    '/api/admin/categories',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
  return res.category;
}

export async function updateCategory(
  id: string,
  payload: Partial<{
    name: string;
    slug: string;
    description: string | null;
    sort_order: number;
    is_active: boolean;
  }>,
  token?: string | null,
): Promise<DocumentCategory> {
  const res = await request<{ category: DocumentCategory }>(
    `/api/admin/categories/${id}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
  return res.category;
}

export async function deleteCategory(id: string, token?: string | null): Promise<void> {
  await request<{ success: boolean }>(`/api/admin/categories/${id}`, { method: 'DELETE' }, token);
}

// ============================================================================
// Documents
// ============================================================================
export async function fetchDocuments(
  query: DocumentsQueryParams = {},
  token?: string | null,
): Promise<{ documents: DocumentItem[]; total: number; page: number; limit: number }> {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.limit) params.set('limit', String(query.limit));
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.departmentId) params.set('departmentId', query.departmentId);
  if (query.academicYearId) params.set('academicYearId', query.academicYearId);
  if (query.semesterId) params.set('semesterId', query.semesterId);
  if (query.subjectId) params.set('subjectId', query.subjectId);
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.examYear?.trim()) params.set('examYear', query.examYear.trim());
  if (query.isPublished) params.set('isPublished', query.isPublished);

  const qs = params.toString() ? `?${params.toString()}` : '';
  return request<{ documents: DocumentItem[]; total: number; page: number; limit: number }>(
    `/api/admin/documents${qs}`,
    { method: 'GET' },
    token,
  );
}

export async function uploadDocuments(
  formData: FormData,
  token?: string | null,
): Promise<{ documents: DocumentItem[]; count: number }> {
  return request<{ documents: DocumentItem[]; count: number }>(
    '/api/admin/documents',
    { method: 'POST', body: formData },
    token,
  );
}

export async function updateDocumentMetadata(
  id: string,
  payload: Partial<{
    title: string;
    description: string | null;
    department_id: string;
    academic_year_id: string;
    semester_id: string;
    subject_id: string;
    category_id: string;
    exam_year: number | null;
  }>,
  token?: string | null,
): Promise<DocumentItem> {
  const res = await request<{ document: DocumentItem }>(
    `/api/admin/documents/${id}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
  return res.document;
}

export async function replaceDocumentPdf(
  id: string,
  file: File,
  token?: string | null,
): Promise<DocumentItem> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await request<{ document: DocumentItem }>(
    `/api/admin/documents/${id}/file`,
    { method: 'PUT', body: formData },
    token,
  );
  return res.document;
}

export async function setDocumentPublishStatus(
  id: string,
  isPublished: boolean,
  token?: string | null,
): Promise<DocumentItem> {
  const res = await request<{ document: DocumentItem }>(
    `/api/admin/documents/${id}/publish`,
    { method: 'PATCH', body: JSON.stringify({ is_published: isPublished }) },
    token,
  );
  return res.document;
}

export async function getDocumentDownloadUrl(
  id: string,
  token?: string | null,
): Promise<{ url: string; fileName: string }> {
  return request<{ url: string; fileName: string }>(
    `/api/admin/documents/${id}/download-url`,
    { method: 'GET' },
    token,
  );
}

export async function deleteDocument(id: string, token?: string | null): Promise<void> {
  await request<{ success: boolean }>(`/api/admin/documents/${id}`, { method: 'DELETE' }, token);
}

// ============================================================================
// Telegram Channel Management
// ============================================================================
export interface ChannelVerification {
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

export interface ChannelDocumentRow {
  id: string;
  permanent_id: string;
  title: string;
  exam_year: number | null;
  file_name: string;
  published_at: string | null;
  departments?: { id: string; name: string; code: string } | null;
  semesters?: { id: string; name: string } | null;
  subjects?: { id: string; name: string; code: string } | null;
  document_categories?: { id: string; name: string } | null;
  channelPost: {
    id: string;
    status: string;
    telegram_message_id: number | null;
    published_at: string;
    error_message: string | null;
  } | null;
}

export interface ChannelPostRow {
  id: string;
  document_id: string;
  channel_id: string;
  telegram_message_id: number | null;
  status: 'published' | 'failed' | 'deleted';
  error_message: string | null;
  published_at: string;
  documents?: { id: string; permanent_id: string; title: string } | null;
}

export interface ChannelOverviewResponse {
  settings: {
    channelId: string;
    channelUsername: string | null;
    autoPublish: boolean;
  };
  verification: ChannelVerification;
  documents: ChannelDocumentRow[];
  posts: ChannelPostRow[];
}

export async function fetchChannelOverview(
  token?: string | null,
): Promise<ChannelOverviewResponse> {
  return request<ChannelOverviewResponse>('/api/admin/channel/overview', { method: 'GET' }, token);
}

export async function publishDocumentToChannel(
  documentId: string,
  force = false,
  token?: string | null,
): Promise<{ status: string; channelPost: ChannelPostRow }> {
  return request<{ status: string; channelPost: ChannelPostRow }>(
    `/api/admin/channel/publish/${documentId}`,
    { method: 'POST', body: JSON.stringify({ force }) },
    token,
  );
}

// ============================================================================
// Student Activity
// ============================================================================
export interface TelegramUserRow {
  id: string;
  telegram_id: number;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  language_code: string | null;
  is_blocked: boolean;
  last_active_at: string;
  created_at: string;
}

export interface StudentActivityLogRow {
  id: string;
  action: string;
  entity_type: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  telegram_users?: {
    id: string;
    telegram_id: number;
    username: string | null;
    first_name: string | null;
    last_name: string | null;
  } | null;
}

export async function fetchStudentActivity(token?: string | null): Promise<{
  users: TelegramUserRow[];
  logs: StudentActivityLogRow[];
}> {
  return request<{ users: TelegramUserRow[]; logs: StudentActivityLogRow[] }>(
    '/api/admin/student-activity',
    { method: 'GET' },
    token,
  );
}

export async function setTelegramUserBlocked(
  id: string,
  isBlocked: boolean,
  token?: string | null,
): Promise<TelegramUserRow> {
  const res = await request<{ user: TelegramUserRow }>(
    `/api/admin/student-activity/users/${id}/block`,
    { method: 'PATCH', body: JSON.stringify({ is_blocked: isBlocked }) },
    token,
  );
  return res.user;
}

// ============================================================================
// Download Statistics
// ============================================================================
export interface DownloadStatsResponse {
  summary: {
    totalDownloads: number;
    uniqueDownloaders: number;
    botDownloads: number;
    channelDownloads: number;
  };
  topDocuments: Array<{
    id: string;
    permanent_id: string;
    title: string;
    download_count: number;
    exam_year: number | null;
    departments?: { id: string; name: string; code: string } | null;
    subjects?: { id: string; name: string; code: string } | null;
    document_categories?: { id: string; name: string } | null;
  }>;
  byDepartment: Array<{ name: string; code: string; downloads: number; documents: number }>;
  byCategory: Array<{ name: string; downloads: number; documents: number }>;
  recentDownloads: Array<{
    id: string;
    source: string;
    downloaded_at: string;
    documents?: { id: string; permanent_id: string; title: string } | null;
    telegram_users?: {
      id: string;
      telegram_id: number;
      username: string | null;
      first_name: string | null;
    } | null;
  }>;
}

export async function fetchDownloadStats(
  token?: string | null,
): Promise<DownloadStatsResponse> {
  return request<DownloadStatsResponse>('/api/admin/download-stats', { method: 'GET' }, token);
}

// ============================================================================
// Settings
// ============================================================================
export interface BotSettingsRecord {
  id?: string;
  setting_key: string;
  channel_id: string | null;
  channel_username: string | null;
  auto_publish_on_document_publish: boolean;
  welcome_message: string;
  bot_mode: 'polling' | 'webhook';
  max_upload_size_mb: number;
  updated_at?: string;
}

export interface SettingsResponse {
  settings: BotSettingsRecord;
  botRuntime: {
    configured: boolean;
    running: boolean;
    mode: string;
    username: string | null;
    error: string | null;
  };
  envChannelConfigured: boolean;
}

export async function fetchSettings(token?: string | null): Promise<SettingsResponse> {
  return request<SettingsResponse>('/api/admin/settings', { method: 'GET' }, token);
}

export async function updateSettings(
  payload: Partial<{
    channel_id: string | null;
    channel_username: string | null;
    auto_publish_on_document_publish: boolean;
    welcome_message: string;
    bot_mode: 'polling' | 'webhook';
    max_upload_size_mb: number;
  }>,
  token?: string | null,
): Promise<BotSettingsRecord> {
  const res = await request<{ settings: BotSettingsRecord }>(
    '/api/admin/settings',
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
  return res.settings;
}

export async function verifyChannelSettings(
  channelId?: string,
  token?: string | null,
): Promise<ChannelVerification> {
  const res = await request<{ verification: ChannelVerification }>(
    '/api/admin/settings/verify-channel',
    { method: 'POST', body: JSON.stringify({ channel_id: channelId }) },
    token,
  );
  return res.verification;
}

// ============================================================================
// Student Message Box
// ============================================================================
export interface StudentMessageItem {
  id: string;
  telegram_user_id: string | null;
  telegram_id: number;
  telegram_chat_id: number;
  sender_name: string | null;
  sender_username: string | null;
  message_type: 'request' | 'help' | 'document_submission';
  message_text: string;
  telegram_file_id: string | null;
  file_name: string | null;
  mime_type: string | null;
  status: 'unread' | 'replied' | 'resolved';
  admin_reply: string | null;
  replied_by: string | null;
  replied_at: string | null;
  created_at: string;
  updated_at: string;
  suggestedReply?: string;
  admins?: { id: string; full_name: string; email: string } | null;
}

export async function fetchStudentMessages(
  status: 'all' | 'unread' | 'replied' | 'resolved' = 'all',
  token?: string | null,
): Promise<{ messages: StudentMessageItem[]; unreadCount: number }> {
  return request<{ messages: StudentMessageItem[]; unreadCount: number }>(
    `/api/admin/messages?status=${encodeURIComponent(status)}`,
    { method: 'GET' },
    token,
  );
}

export async function replyToStudentMessage(
  id: string,
  replyText: string,
  token?: string | null,
): Promise<StudentMessageItem> {
  const res = await request<{ message: StudentMessageItem }>(
    `/api/admin/messages/${id}/reply`,
    { method: 'POST', body: JSON.stringify({ replyText }) },
    token,
  );
  return res.message;
}

export async function updateStudentMessageStatus(
  id: string,
  status: 'unread' | 'replied' | 'resolved',
  token?: string | null,
): Promise<StudentMessageItem> {
  const res = await request<{ message: StudentMessageItem }>(
    `/api/admin/messages/${id}/status`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
    token,
  );
  return res.message;
}

export async function deleteStudentMessage(id: string, token?: string | null): Promise<void> {
  await request<{ success: boolean }>(`/api/admin/messages/${id}`, { method: 'DELETE' }, token);
}

export async function fetchMessageAttachmentBlob(
  id: string,
  token?: string | null,
): Promise<{ blob: Blob; fileName: string }> {
  const headers = new Headers();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(`${API_BASE_URL}/api/admin/messages/${id}/attachment`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });
  if (!response.ok) {
    throw new ApiError(response.status, 'Unable to download attachment from Telegram.');
  }
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/);
  const fileName = match?.[1] || 'student-attachment';
  const blob = await response.blob();
  return { blob, fileName };
}
