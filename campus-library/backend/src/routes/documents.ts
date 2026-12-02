import crypto from 'crypto';
import path from 'path';
import { NextFunction, Request, Response, Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../config/env';
import { getSupabaseAdmin } from '../config/supabase';
import { AuthenticatedRequest } from '../middleware/auth';
import {
  getConfiguredChannelSettings,
  publishDocumentToChannel,
} from '../services/channelService';
import { recordAdminActivity } from '../utils/activityLog';
import { sendSupabaseError } from '../utils/supabaseErrors';

const documentsRouter = Router();

const MAX_HARD_FILE_SIZE_BYTES = 50 * 1024 * 1024;
const MAX_BATCH_FILES = 10;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_HARD_FILE_SIZE_BYTES,
    files: MAX_BATCH_FILES,
  },
});

const uuidSchema = z.string().uuid();

const DOCUMENT_SELECT =
  'id, permanent_id, title, description, department_id, academic_year_id, semester_id, subject_id, category_id, exam_year, file_name, storage_bucket, storage_path, file_size_bytes, mime_type, telegram_file_id, is_published, published_at, download_count, uploaded_by, created_at, updated_at, departments(id, name, code), academic_years(id, name, year_number), semesters(id, name, semester_number), subjects(id, name, code), document_categories(id, name, slug)';

function sanitizeFilename(originalName: string): string {
  const base = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

function deriveTitleFromFilename(originalName: string): string {
  const withoutExt = path.basename(originalName, path.extname(originalName));
  return withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled Study Material';
}

function isValidPdfBuffer(file: Express.Multer.File): boolean {
  const hasPdfExtension = path.extname(file.originalname).toLowerCase() === '.pdf';
  const hasPdfMime = file.mimetype === 'application/pdf';
  const hasPdfMagicBytes =
    file.buffer.length >= 5 && file.buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  return hasPdfExtension && hasPdfMime && hasPdfMagicBytes;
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

async function getMaxUploadSizeMb(): Promise<number> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return 25;
  const { data } = await supabase
    .from('bot_settings')
    .select('max_upload_size_mb')
    .eq('setting_key', 'default')
    .maybeSingle();
  return data?.max_upload_size_mb ?? 25;
}

function handleMulterUpload(middleware: (req: Request, res: Response, next: NextFunction) => void) {
  return (req: Request, res: Response, next: NextFunction) => {
    middleware(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            error: 'File Too Large',
            message: 'Uploaded PDF exceeds the maximum allowed 50 MB limit.',
          });
          return;
        }
        if (err.code === 'LIMIT_FILE_COUNT') {
          res.status(400).json({
            error: 'Too Many Files',
            message: `You can upload at most ${MAX_BATCH_FILES} PDF files at once.`,
          });
          return;
        }
        res.status(400).json({ error: 'Upload Error', message: err.message });
        return;
      }
      if (err) {
        res.status(400).json({
          error: 'Upload Error',
          message: err instanceof Error ? err.message : 'File upload failed.',
        });
        return;
      }
      next();
    });
  };
}

// ============================================================================
// GET /documents — Search, filter, and paginate documents
// ============================================================================
documentsRouter.get('/documents', async (req: AuthenticatedRequest, res: Response) => {
  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let query = supabase
    .from('documents')
    .select(DOCUMENT_SELECT, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  const {
    search,
    departmentId,
    academicYearId,
    semesterId,
    subjectId,
    categoryId,
    examYear,
    isPublished,
  } = req.query;

  if (typeof departmentId === 'string' && uuidSchema.safeParse(departmentId).success) {
    query = query.eq('department_id', departmentId);
  }
  if (typeof academicYearId === 'string' && uuidSchema.safeParse(academicYearId).success) {
    query = query.eq('academic_year_id', academicYearId);
  }
  if (typeof semesterId === 'string' && uuidSchema.safeParse(semesterId).success) {
    query = query.eq('semester_id', semesterId);
  }
  if (typeof subjectId === 'string' && uuidSchema.safeParse(subjectId).success) {
    query = query.eq('subject_id', subjectId);
  }
  if (typeof categoryId === 'string' && uuidSchema.safeParse(categoryId).success) {
    query = query.eq('category_id', categoryId);
  }
  if (typeof examYear === 'string' && /^\d{4}$/.test(examYear.trim())) {
    query = query.eq('exam_year', Number(examYear.trim()));
  }
  if (isPublished === 'true') {
    query = query.eq('is_published', true);
  } else if (isPublished === 'false') {
    query = query.eq('is_published', false);
  }

  if (typeof search === 'string' && search.trim()) {
    const clean = search.trim().replace(/[,()%*]/g, ' ').replace(/\s+/g, ' ').trim();
    if (clean) {
      query = query.or(
        `title.ilike.%${clean}%,description.ilike.%${clean}%,permanent_id.ilike.%${clean}%,file_name.ilike.%${clean}%`,
      );
    }
  }

  const { data, count, error } = await query;
  if (error) {
    sendSupabaseError(res, error, 'Load documents');
    return;
  }

  res.json({
    documents: data ?? [],
    total: count ?? 0,
    page,
    limit,
  });
});

// ============================================================================
// POST /documents — Single or multi-PDF upload
// ============================================================================
const uploadMetadataSchema = z.object({
  title: z.string().trim().max(200).optional(),
  titles: z.string().optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  department_id: z.string().uuid('Valid department is required.'),
  academic_year_id: z.string().uuid('Valid academic year is required.'),
  semester_id: z.string().uuid('Valid semester is required.'),
  subject_id: z.string().uuid('Valid subject is required.'),
  category_id: z.string().uuid('Valid document category is required.'),
  exam_year: z
    .union([z.string(), z.number()])
    .optional()
    .transform((val) => {
      if (val === undefined || val === null || String(val).trim() === '') return null;
      const num = Number(val);
      return Number.isInteger(num) ? num : NaN;
    })
    .refine((val) => val === null || (val >= 1980 && val <= 2100), {
      message: 'Examination year must be between 1980 and 2100.',
    }),
  is_published: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === 'true'),
});

documentsRouter.post(
  '/documents',
  handleMulterUpload(upload.array('files', MAX_BATCH_FILES)),
  async (req: AuthenticatedRequest, res: Response) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      res.status(400).json({
        error: 'Validation Error',
        message: 'At least one PDF file is required.',
      });
      return;
    }

    const parsed = uploadMetadataSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Validation Error',
        message: parsed.error.issues[0]?.message || 'Invalid document metadata.',
      });
      return;
    }

    const supabase = getSupabaseOrFail(res);
    if (!supabase) return;

    const maxSizeMb = await getMaxUploadSizeMb();
    const maxSizeBytes = maxSizeMb * 1024 * 1024;

    for (const file of files) {
      if (!isValidPdfBuffer(file)) {
        res.status(400).json({
          error: 'Invalid File Type',
          message: `"${file.originalname}" is not a valid PDF document.`,
        });
        return;
      }
      if (file.size > maxSizeBytes) {
        res.status(413).json({
          error: 'File Too Large',
          message: `"${file.originalname}" exceeds the configured ${maxSizeMb} MB limit.`,
        });
        return;
      }
    }

    let customTitles: string[] = [];
    if (parsed.data.titles) {
      try {
        const raw = JSON.parse(parsed.data.titles);
        if (Array.isArray(raw)) {
          customTitles = raw.map((item) => String(item ?? '').trim());
        }
      } catch {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Invalid titles format.',
        });
        return;
      }
    }

    // Verify subject matches department, academic year, and semester
    const { data: subjectRow, error: subjectError } = await supabase
      .from('subjects')
      .select('id, department_id, academic_year_id, semester_id')
      .eq('id', parsed.data.subject_id)
      .maybeSingle();

    if (subjectError) {
      sendSupabaseError(res, subjectError, 'Verify subject');
      return;
    }
    if (!subjectRow) {
      res.status(404).json({ error: 'Not Found', message: 'Selected subject was not found.' });
      return;
    }
    if (
      subjectRow.department_id !== parsed.data.department_id ||
      subjectRow.academic_year_id !== parsed.data.academic_year_id ||
      subjectRow.semester_id !== parsed.data.semester_id
    ) {
      res.status(400).json({
        error: 'Validation Error',
        message: 'Selected subject does not belong to the chosen department, academic year, and semester.',
      });
      return;
    }

    const createdDocuments = [];
    const uploadedStoragePaths: string[] = [];

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const safeName = sanitizeFilename(file.originalname);
        const storagePath = `${parsed.data.department_id}/${parsed.data.subject_id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName}`;

        const resolvedTitle =
          customTitles[i] ||
          (files.length === 1 && parsed.data.title?.trim()) ||
          deriveTitleFromFilename(file.originalname);

        const { error: uploadError } = await supabase.storage
          .from(env.supabaseStorageBucket)
          .upload(storagePath, file.buffer, {
            contentType: 'application/pdf',
            upsert: false,
          });

        if (uploadError) {
          throw new Error(`Storage upload failed for "${file.originalname}": ${uploadError.message}`);
        }

        uploadedStoragePaths.push(storagePath);

        const nowIso = new Date().toISOString();
        const { data: insertedDoc, error: insertError } = await supabase
          .from('documents')
          .insert({
            title: resolvedTitle,
            description: parsed.data.description || null,
            department_id: parsed.data.department_id,
            academic_year_id: parsed.data.academic_year_id,
            semester_id: parsed.data.semester_id,
            subject_id: parsed.data.subject_id,
            category_id: parsed.data.category_id,
            exam_year: parsed.data.exam_year,
            file_name: path.basename(file.originalname),
            storage_bucket: env.supabaseStorageBucket,
            storage_path: storagePath,
            file_size_bytes: file.size,
            mime_type: 'application/pdf',
            is_published: parsed.data.is_published,
            published_at: parsed.data.is_published ? nowIso : null,
            uploaded_by: req.admin?.id ?? null,
          })
          .select(DOCUMENT_SELECT)
          .single();

        if (insertError) {
          throw new Error(insertError.message);
        }

        createdDocuments.push(insertedDoc);

        if (req.admin) {
          await recordAdminActivity(supabase, {
            adminId: req.admin.id,
            action: 'document_uploaded',
            entityType: 'documents',
            entityId: insertedDoc.id,
            metadata: {
              permanent_id: insertedDoc.permanent_id,
              title: insertedDoc.title,
              file_name: insertedDoc.file_name,
            },
          });
        }
      }

      const channelSettings = await getConfiguredChannelSettings();
      const channelPublishResults: Array<{ documentId: string; status: string; message?: string }> =
        [];

      if (parsed.data.is_published && channelSettings.autoPublish && channelSettings.channelId) {
        for (const doc of createdDocuments) {
          const pubRes = await publishDocumentToChannel({
            documentId: String(doc.id),
            adminId: req.admin?.id ?? null,
            force: false,
          });
          channelPublishResults.push({
            documentId: String(doc.id),
            status: pubRes.status,
            message: pubRes.message,
          });
        }
      }

      res.status(201).json({
        documents: createdDocuments,
        count: createdDocuments.length,
        channelPublishResults,
      });
    } catch (err) {
      // Clean up any files uploaded before a failure in this batch
      const rollbackPaths = uploadedStoragePaths.slice(createdDocuments.length);
      if (rollbackPaths.length > 0) {
        await supabase.storage.from(env.supabaseStorageBucket).remove(rollbackPaths);
      }
      res.status(500).json({
        error: 'Upload Failed',
        message: err instanceof Error ? err.message : 'Failed to upload documents.',
        uploadedCount: createdDocuments.length,
      });
    }
  },
);

// ============================================================================
// PATCH /documents/:id — Edit document metadata
// ============================================================================
const documentUpdateSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters.').max(200).optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  department_id: z.string().uuid().optional(),
  academic_year_id: z.string().uuid().optional(),
  semester_id: z.string().uuid().optional(),
  subject_id: z.string().uuid().optional(),
  category_id: z.string().uuid().optional(),
  exam_year: z
    .union([z.number().int().min(1980).max(2100), z.null()])
    .optional(),
});

documentsRouter.patch('/documents/:id', async (req: AuthenticatedRequest, res: Response) => {
  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ error: 'Bad Request', message: 'Invalid document ID.' });
    return;
  }

  const parsed = documentUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Invalid document update data.',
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
    .from('documents')
    .update(updates)
    .eq('id', idParsed.data)
    .select(DOCUMENT_SELECT)
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Update document');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Document not found.' });
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'document_updated',
      entityType: 'documents',
      entityId: data.id,
      metadata: { permanent_id: data.permanent_id, title: data.title },
    });
  }

  res.json({ document: data });
});

// ============================================================================
// PUT /documents/:id/file — Replace PDF file
// ============================================================================
documentsRouter.put(
  '/documents/:id/file',
  handleMulterUpload(upload.single('file')),
  async (req: AuthenticatedRequest, res: Response) => {
    const idParsed = uuidSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      res.status(400).json({ error: 'Bad Request', message: 'Invalid document ID.' });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Validation Error', message: 'A PDF file is required.' });
      return;
    }

    if (!isValidPdfBuffer(file)) {
      res.status(400).json({
        error: 'Invalid File Type',
        message: 'Uploaded file must be a valid PDF document.',
      });
      return;
    }

    const supabase = getSupabaseOrFail(res);
    if (!supabase) return;

    const maxSizeMb = await getMaxUploadSizeMb();
    if (file.size > maxSizeMb * 1024 * 1024) {
      res.status(413).json({
        error: 'File Too Large',
        message: `Uploaded PDF exceeds the configured ${maxSizeMb} MB limit.`,
      });
      return;
    }

    const { data: existingDoc, error: findError } = await supabase
      .from('documents')
      .select('id, permanent_id, department_id, subject_id, storage_bucket, storage_path')
      .eq('id', idParsed.data)
      .maybeSingle();

    if (findError) {
      sendSupabaseError(res, findError, 'Locate document');
      return;
    }
    if (!existingDoc) {
      res.status(404).json({ error: 'Not Found', message: 'Document not found.' });
      return;
    }

    const safeName = sanitizeFilename(file.originalname);
    const newStoragePath = `${existingDoc.department_id}/${existingDoc.subject_id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from(env.supabaseStorageBucket)
      .upload(newStoragePath, file.buffer, {
        contentType: 'application/pdf',
        upsert: false,
      });

    if (uploadError) {
      res.status(500).json({
        error: 'Storage Upload Failed',
        message: uploadError.message,
      });
      return;
    }

    const { data: updatedDoc, error: updateError } = await supabase
      .from('documents')
      .update({
        file_name: path.basename(file.originalname),
        storage_bucket: env.supabaseStorageBucket,
        storage_path: newStoragePath,
        file_size_bytes: file.size,
        mime_type: 'application/pdf',
        telegram_file_id: null,
      })
      .eq('id', existingDoc.id)
      .select(DOCUMENT_SELECT)
      .single();

    if (updateError) {
      await supabase.storage.from(env.supabaseStorageBucket).remove([newStoragePath]);
      sendSupabaseError(res, updateError, 'Replace PDF metadata');
      return;
    }

    if (existingDoc.storage_path) {
      await supabase.storage
        .from(existingDoc.storage_bucket || env.supabaseStorageBucket)
        .remove([existingDoc.storage_path]);
    }

    if (req.admin) {
      await recordAdminActivity(supabase, {
        adminId: req.admin.id,
        action: 'document_file_replaced',
        entityType: 'documents',
        entityId: updatedDoc.id,
        metadata: {
          permanent_id: updatedDoc.permanent_id,
          new_file_name: updatedDoc.file_name,
        },
      });
    }

    res.json({ document: updatedDoc });
  },
);

// ============================================================================
// PATCH /documents/:id/publish — Publish or unpublish document
// ============================================================================
const publishSchema = z.object({
  is_published: z.boolean(),
});

documentsRouter.patch('/documents/:id/publish', async (req: AuthenticatedRequest, res: Response) => {
  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ error: 'Bad Request', message: 'Invalid document ID.' });
    return;
  }

  const parsed = publishSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: 'is_published boolean is required.',
    });
    return;
  }

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from('documents')
    .update({
      is_published: parsed.data.is_published,
      published_at: parsed.data.is_published ? new Date().toISOString() : null,
    })
    .eq('id', idParsed.data)
    .select(DOCUMENT_SELECT)
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Update publish status');
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Not Found', message: 'Document not found.' });
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: parsed.data.is_published ? 'document_published' : 'document_unpublished',
      entityType: 'documents',
      entityId: data.id,
      metadata: { permanent_id: data.permanent_id, title: data.title },
    });
  }

  let channelPublish: { status: string; message?: string } | null = null;
  if (parsed.data.is_published) {
    const channelSettings = await getConfiguredChannelSettings();
    if (channelSettings.autoPublish && channelSettings.channelId) {
      const pubRes = await publishDocumentToChannel({
        documentId: String(data.id),
        adminId: req.admin?.id ?? null,
        force: false,
      });
      channelPublish = { status: pubRes.status, message: pubRes.message };
    }
  }

  res.json({ document: data, channelPublish });
});

// ============================================================================
// GET /documents/:id/download-url — Short-lived signed URL for admin preview
// ============================================================================
documentsRouter.get('/documents/:id/download-url', async (req: AuthenticatedRequest, res: Response) => {
  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ error: 'Bad Request', message: 'Invalid document ID.' });
    return;
  }

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data: doc, error } = await supabase
    .from('documents')
    .select('id, storage_bucket, storage_path, file_name')
    .eq('id', idParsed.data)
    .maybeSingle();

  if (error) {
    sendSupabaseError(res, error, 'Locate document');
    return;
  }
  if (!doc) {
    res.status(404).json({ error: 'Not Found', message: 'Document not found.' });
    return;
  }

  const { data: signedData, error: signedError } = await supabase.storage
    .from(doc.storage_bucket || env.supabaseStorageBucket)
    .createSignedUrl(doc.storage_path, 300);

  if (signedError || !signedData?.signedUrl) {
    res.status(500).json({
      error: 'Storage Error',
      message: signedError?.message || 'Unable to generate PDF download link.',
    });
    return;
  }

  res.json({ url: signedData.signedUrl, fileName: doc.file_name });
});

// ============================================================================
// DELETE /documents/:id — Delete storage object & database record
// ============================================================================
documentsRouter.delete('/documents/:id', async (req: AuthenticatedRequest, res: Response) => {
  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ error: 'Bad Request', message: 'Invalid document ID.' });
    return;
  }

  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data: existingDoc, error: findError } = await supabase
    .from('documents')
    .select('id, permanent_id, title, storage_bucket, storage_path')
    .eq('id', idParsed.data)
    .maybeSingle();

  if (findError) {
    sendSupabaseError(res, findError, 'Find document');
    return;
  }
  if (!existingDoc) {
    res.status(404).json({ error: 'Not Found', message: 'Document not found.' });
    return;
  }

  if (existingDoc.storage_path) {
    const { error: storageError } = await supabase.storage
      .from(existingDoc.storage_bucket || env.supabaseStorageBucket)
      .remove([existingDoc.storage_path]);

    if (storageError) {
      res.status(500).json({
        error: 'Storage Error',
        message: `Could not delete PDF from storage: ${storageError.message}`,
      });
      return;
    }
  }

  const { error: deleteError } = await supabase
    .from('documents')
    .delete()
    .eq('id', existingDoc.id);

  if (deleteError) {
    sendSupabaseError(res, deleteError, 'Delete document');
    return;
  }

  if (req.admin) {
    await recordAdminActivity(supabase, {
      adminId: req.admin.id,
      action: 'document_deleted',
      entityType: 'documents',
      entityId: existingDoc.id,
      metadata: {
        permanent_id: existingDoc.permanent_id,
        title: existingDoc.title,
      },
    });
  }

  res.json({ success: true });
});

export { documentsRouter };
