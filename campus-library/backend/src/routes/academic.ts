import { Router, Response } from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../config/supabase';
import { AuthenticatedRequest } from '../middleware/auth';
import { recordAdminActivity } from '../utils/activityLog';
import { sendSupabaseError } from '../utils/supabaseErrors';

const academicRouter = Router();

const uuidParamSchema = z.string().uuid('Invalid record ID.');

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getSupabaseOrFail(res: Response) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({
      error: 'Service Unavailable',
      message: 'Database service is temporarily unavailable.',
    });
    return null;
  }
  return supabase;
}

function parseUuidParam(rawId: unknown, res: Response): string | null {
  const parsed = uuidParamSchema.safeParse(rawId);
  if (!parsed.success) {
    res.status(400).json({ error: 'Bad Request', message: 'Invalid UUID identifier.' });
    return null;
  }
  return parsed.data;
}

// ============================================================================
// DEPARTMENTS
// ============================================================================
const departmentCreateSchema = z.object({
  name: z.string().trim().min(2, 'Department name is required.').max(120),
  code: z
    .string()
    .trim()
    .min(1, 'Department code is required.')
    .max(20)
    .transform((v) => v.toUpperCase()),
  description: z.string().trim().max(500).optional().nullable(),
  is_active: z.boolean().optional().default(true),
});

const departmentUpdateSchema = departmentCreateSchema.partial();

academicRouter.get('/departments', async (_req: AuthenticatedRequest, res: Response) => {
  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('departments')
    .select('id, name, code, description, is_active, created_at, updated_at')
    .order('name', { ascending: true });

  if (error) {
    sendSupabaseError(res, error, 'Load departments');
    return;
  }
  res.json({ departments: data ?? [] });
});

academicRouter.post('/departments', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = departmentCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Invalid department data.',
    });
    return;
  }

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('departments')
    .insert({
      name: parsed.data.name,
      code: parsed.data.code,
      description: parsed.data.description || null,
      is_active: parsed.data.is_active,
    })
    .select()
    .single();

  if (error) {
    sendSupabaseError(res, error, 'Create department');
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'department_created',
      entityType: 'departments',
      entityId: data.id,
      metadata: { name: data.name, code: data.code },
    });
  }

  res.status(201).json({ department: data });
});

academicRouter.patch('/departments/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = parseUuidParam(req.params.id, res);
  if (!id) return;

  const parsed = departmentUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Invalid department update data.',
    });
    return;
  }

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const updates: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.code !== undefined) updates.code = parsed.data.code;
  if (parsed.data.description !== undefined) updates.description = parsed.data.description || null;
  if (parsed.data.is_active !== undefined) updates.is_active = parsed.data.is_active;

  const { data, error } = await supabase
    .from('departments')
    .update(updates)
    .eq('id', id)
    .select()
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Update department');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Department not found.' });
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'department_updated',
      entityType: 'departments',
      entityId: data.id,
      metadata: updates,
    });
  }

  res.json({ department: data });
});

academicRouter.delete('/departments/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = parseUuidParam(req.params.id, res);
  if (!id) return;

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('departments')
    .delete()
    .eq('id', id)
    .select('id, name, code')
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Delete department');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Department not found.' });
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'department_deleted',
      entityType: 'departments',
      entityId: data.id,
      metadata: { name: data.name, code: data.code },
    });
  }

  res.json({ success: true });
});

// ============================================================================
// ACADEMIC YEARS
// ============================================================================
const academicYearCreateSchema = z.object({
  name: z.string().trim().min(2, 'Academic year name is required.').max(80),
  year_number: z.coerce.number().int().min(1).max(10),
  sort_order: z.coerce.number().int().min(0).max(100).optional().default(0),
  is_active: z.boolean().optional().default(true),
});

const academicYearUpdateSchema = academicYearCreateSchema.partial();

academicRouter.get('/academic-years', async (_req: AuthenticatedRequest, res: Response) => {
  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('academic_years')
    .select('id, name, year_number, sort_order, is_active, created_at, updated_at')
    .order('sort_order', { ascending: true })
    .order('year_number', { ascending: true });

  if (error) {
    sendSupabaseError(res, error, 'Load academic years');
    return;
  }
  res.json({ academicYears: data ?? [] });
});

academicRouter.post('/academic-years', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = academicYearCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Invalid academic year data.',
    });
    return;
  }

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('academic_years')
    .insert(parsed.data)
    .select()
    .single();

  if (error) {
    sendSupabaseError(res, error, 'Create academic year');
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'academic_year_created',
      entityType: 'academic_years',
      entityId: data.id,
      metadata: { name: data.name, year_number: data.year_number },
    });
  }

  res.status(201).json({ academicYear: data });
});

academicRouter.patch('/academic-years/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = parseUuidParam(req.params.id, res);
  if (!id) return;

  const parsed = academicYearUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Invalid academic year update.',
    });
    return;
  }

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('academic_years')
    .update(parsed.data)
    .eq('id', id)
    .select()
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Update academic year');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Academic year not found.' });
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'academic_year_updated',
      entityType: 'academic_years',
      entityId: data.id,
      metadata: parsed.data,
    });
  }

  res.json({ academicYear: data });
});

academicRouter.delete('/academic-years/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = parseUuidParam(req.params.id, res);
  if (!id) return;

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('academic_years')
    .delete()
    .eq('id', id)
    .select('id, name')
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Delete academic year');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Academic year not found.' });
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'academic_year_deleted',
      entityType: 'academic_years',
      entityId: data.id,
      metadata: { name: data.name },
    });
  }

  res.json({ success: true });
});

// ============================================================================
// SEMESTERS
// ============================================================================
const semesterCreateSchema = z.object({
  academic_year_id: z.string().uuid('Valid academic year is required.'),
  name: z.string().trim().min(2, 'Semester name is required.').max(80),
  semester_number: z.coerce.number().int().min(1).max(16),
  is_active: z.boolean().optional().default(true),
});

const semesterUpdateSchema = semesterCreateSchema.partial();

academicRouter.get('/semesters', async (req: AuthenticatedRequest, res: Response) => {
  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  let query = supabase
    .from('semesters')
    .select(
      'id, academic_year_id, name, semester_number, is_active, created_at, updated_at, academic_years(id, name, year_number)',
    )
    .order('semester_number', { ascending: true });

  const academicYearId = req.query.academicYearId;
  if (typeof academicYearId === 'string' && uuidParamSchema.safeParse(academicYearId).success) {
    query = query.eq('academic_year_id', academicYearId);
  }

  const { data, error } = await query;
  if (error) {
    sendSupabaseError(res, error, 'Load semesters');
    return;
  }

  res.json({ semesters: data ?? [] });
});

academicRouter.post('/semesters', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = semesterCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Invalid semester data.',
    });
    return;
  }

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('semesters')
    .insert(parsed.data)
    .select(
      'id, academic_year_id, name, semester_number, is_active, created_at, updated_at, academic_years(id, name, year_number)',
    )
    .single();

  if (error) {
    sendSupabaseError(res, error, 'Create semester');
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'semester_created',
      entityType: 'semesters',
      entityId: data.id,
      metadata: { name: data.name, semester_number: data.semester_number },
    });
  }

  res.status(201).json({ semester: data });
});

academicRouter.patch('/semesters/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = parseUuidParam(req.params.id, res);
  if (!id) return;

  const parsed = semesterUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Invalid semester update.',
    });
    return;
  }

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('semesters')
    .update(parsed.data)
    .eq('id', id)
    .select(
      'id, academic_year_id, name, semester_number, is_active, created_at, updated_at, academic_years(id, name, year_number)',
    )
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Update semester');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Semester not found.' });
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'semester_updated',
      entityType: 'semesters',
      entityId: data.id,
      metadata: parsed.data,
    });
  }

  res.json({ semester: data });
});

academicRouter.delete('/semesters/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = parseUuidParam(req.params.id, res);
  if (!id) return;

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('semesters')
    .delete()
    .eq('id', id)
    .select('id, name')
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Delete semester');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Semester not found.' });
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'semester_deleted',
      entityType: 'semesters',
      entityId: data.id,
      metadata: { name: data.name },
    });
  }

  res.json({ success: true });
});

// ============================================================================
// SUBJECTS
// ============================================================================
const subjectCreateSchema = z.object({
  department_id: z.string().uuid('Valid department is required.'),
  academic_year_id: z.string().uuid('Valid academic year is required.'),
  semester_id: z.string().uuid('Valid semester is required.'),
  name: z.string().trim().min(2, 'Subject name is required.').max(150),
  code: z
    .string()
    .trim()
    .min(1, 'Subject code is required.')
    .max(30)
    .transform((v) => v.toUpperCase()),
  description: z.string().trim().max(500).optional().nullable(),
  is_active: z.boolean().optional().default(true),
});

const subjectUpdateSchema = subjectCreateSchema.partial();

academicRouter.get('/subjects', async (req: AuthenticatedRequest, res: Response) => {
  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  let query = supabase
    .from('subjects')
    .select(
      'id, department_id, academic_year_id, semester_id, name, code, description, is_active, created_at, updated_at, departments(id, name, code), academic_years(id, name, year_number), semesters(id, name, semester_number)',
    )
    .order('code', { ascending: true });

  const { departmentId, academicYearId, semesterId } = req.query;
  if (typeof departmentId === 'string' && uuidParamSchema.safeParse(departmentId).success) {
    query = query.eq('department_id', departmentId);
  }
  if (typeof academicYearId === 'string' && uuidParamSchema.safeParse(academicYearId).success) {
    query = query.eq('academic_year_id', academicYearId);
  }
  if (typeof semesterId === 'string' && uuidParamSchema.safeParse(semesterId).success) {
    query = query.eq('semester_id', semesterId);
  }

  const { data, error } = await query;
  if (error) {
    sendSupabaseError(res, error, 'Load subjects');
    return;
  }

  res.json({ subjects: data ?? [] });
});

academicRouter.post('/subjects', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = subjectCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Invalid subject data.',
    });
    return;
  }

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('subjects')
    .insert({
      ...parsed.data,
      description: parsed.data.description || null,
    })
    .select(
      'id, department_id, academic_year_id, semester_id, name, code, description, is_active, created_at, updated_at, departments(id, name, code), academic_years(id, name, year_number), semesters(id, name, semester_number)',
    )
    .single();

  if (error) {
    sendSupabaseError(res, error, 'Create subject');
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'subject_created',
      entityType: 'subjects',
      entityId: data.id,
      metadata: { name: data.name, code: data.code },
    });
  }

  res.status(201).json({ subject: data });
});

academicRouter.patch('/subjects/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = parseUuidParam(req.params.id, res);
  if (!id) return;

  const parsed = subjectUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Invalid subject update.',
    });
    return;
  }

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const updates: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.description !== undefined) {
    updates.description = parsed.data.description || null;
  }

  const { data, error } = await supabase
    .from('subjects')
    .update(updates)
    .eq('id', id)
    .select(
      'id, department_id, academic_year_id, semester_id, name, code, description, is_active, created_at, updated_at, departments(id, name, code), academic_years(id, name, year_number), semesters(id, name, semester_number)',
    )
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Update subject');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Subject not found.' });
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'subject_updated',
      entityType: 'subjects',
      entityId: data.id,
      metadata: updates,
    });
  }

  res.json({ subject: data });
});

academicRouter.delete('/subjects/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = parseUuidParam(req.params.id, res);
  if (!id) return;

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('subjects')
    .delete()
    .eq('id', id)
    .select('id, name, code')
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Delete subject');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Subject not found.' });
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'subject_deleted',
      entityType: 'subjects',
      entityId: data.id,
      metadata: { name: data.name, code: data.code },
    });
  }

  res.json({ success: true });
});

// ============================================================================
// DOCUMENT CATEGORIES
// ============================================================================
const categoryCreateSchema = z.object({
  name: z.string().trim().min(2, 'Category name is required.').max(100),
  slug: z.string().trim().max(100).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  sort_order: z.coerce.number().int().min(0).max(100).optional().default(0),
  is_active: z.boolean().optional().default(true),
});

const categoryUpdateSchema = categoryCreateSchema.partial();

academicRouter.get('/categories', async (_req: AuthenticatedRequest, res: Response) => {
  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('document_categories')
    .select('id, name, slug, description, sort_order, is_active, created_at, updated_at')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    sendSupabaseError(res, error, 'Load document categories');
    return;
  }

  res.json({ categories: data ?? [] });
});

academicRouter.post('/categories', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = categoryCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Invalid category data.',
    });
    return;
  }

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const computedSlug = slugify(parsed.data.slug || parsed.data.name);
  if (!computedSlug) {
    res.status(400).json({
      error: 'Validation Error',
      message: 'Category slug could not be generated from name.',
    });
    return;
  }

  const { data, error } = await supabase
    .from('document_categories')
    .insert({
      name: parsed.data.name,
      slug: computedSlug,
      description: parsed.data.description || null,
      sort_order: parsed.data.sort_order,
      is_active: parsed.data.is_active,
    })
    .select()
    .single();

  if (error) {
    sendSupabaseError(res, error, 'Create document category');
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'category_created',
      entityType: 'document_categories',
      entityId: data.id,
      metadata: { name: data.name, slug: data.slug },
    });
  }

  res.status(201).json({ category: data });
});

academicRouter.patch('/categories/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = parseUuidParam(req.params.id, res);
  if (!id) return;

  const parsed = categoryUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Invalid category update.',
    });
    return;
  }

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const updates: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.slug !== undefined) {
    updates.slug = slugify(parsed.data.slug);
  }
  if (parsed.data.description !== undefined) {
    updates.description = parsed.data.description || null;
  }

  const { data, error } = await supabase
    .from('document_categories')
    .update(updates)
    .eq('id', id)
    .select()
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Update document category');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Document category not found.' });
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'category_updated',
      entityType: 'document_categories',
      entityId: data.id,
      metadata: updates,
    });
  }

  res.json({ category: data });
});

academicRouter.delete('/categories/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = parseUuidParam(req.params.id, res);
  if (!id) return;

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('document_categories')
    .delete()
    .eq('id', id)
    .select('id, name')
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Delete document category');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Document category not found.' });
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'category_deleted',
      entityType: 'document_categories',
      entityId: data.id,
      metadata: { name: data.name },
    });
  }

  res.json({ success: true });
});

export { academicRouter };
