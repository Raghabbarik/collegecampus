import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  FileUp,
  Globe,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  AcademicYear,
  deleteDocument,
  Department,
  DocumentCategory,
  DocumentItem,
  fetchAcademicYears,
  fetchCategories,
  fetchDepartments,
  fetchDocuments,
  fetchSemesters,
  fetchSubjects,
  getDocumentDownloadUrl,
  replaceDocumentPdf,
  Semester,
  setDocumentPublishStatus,
  Subject,
  updateDocumentMetadata,
} from '../lib/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentsPage() {
  const { token } = useAuth();
  const { showToast } = useToast();

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 15;
  const [loading, setLoading] = useState(true);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [categories, setCategories] = useState<DocumentCategory[]>([]);

  // Filters
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [academicYearId, setAcademicYearId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [isPublished, setIsPublished] = useState<'' | 'true' | 'false'>('');

  // Edit metadata modal
  const [editTarget, setEditTarget] = useState<DocumentItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editDeptId, setEditDeptId] = useState('');
  const [editYearId, setEditYearId] = useState('');
  const [editSemId, setEditSemId] = useState('');
  const [editSubjectId, setEditSubjectId] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editExamYear, setEditExamYear] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Replace PDF modal
  const [replaceTarget, setReplaceTarget] = useState<DocumentItem | null>(null);
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [replacingFile, setReplacingFile] = useState(false);

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    Promise.all([
      fetchDepartments(token),
      fetchAcademicYears(token),
      fetchSemesters(undefined, token),
      fetchSubjects(undefined, token),
      fetchCategories(token),
    ])
      .then(([d, y, sem, subj, cat]) => {
        setDepartments(d);
        setYears(y);
        setSemesters(sem);
        setSubjects(subj);
        setCategories(cat);
      })
      .catch(() => {
        // Handled by document fetch toast if backend fails
      });
  }, [token]);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchDocuments(
        {
          page,
          limit,
          search: debouncedSearch,
          departmentId: departmentId || undefined,
          academicYearId: academicYearId || undefined,
          semesterId: semesterId || undefined,
          categoryId: categoryId || undefined,
          isPublished,
        },
        token,
      );
      setDocuments(res.documents);
      setTotal(res.total);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load documents.', 'error');
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    debouncedSearch,
    departmentId,
    academicYearId,
    semesterId,
    categoryId,
    isPublished,
    token,
    showToast,
  ]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const openEditModal = (doc: DocumentItem) => {
    setEditTarget(doc);
    setEditTitle(doc.title);
    setEditDescription(doc.description || '');
    setEditDeptId(doc.department_id);
    setEditYearId(doc.academic_year_id);
    setEditSemId(doc.semester_id);
    setEditSubjectId(doc.subject_id);
    setEditCategoryId(doc.category_id);
    setEditExamYear(doc.exam_year ? String(doc.exam_year) : '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    try {
      await updateDocumentMetadata(
        editTarget.id,
        {
          title: editTitle.trim(),
          description: editDescription.trim() || null,
          department_id: editDeptId,
          academic_year_id: editYearId,
          semester_id: editSemId,
          subject_id: editSubjectId,
          category_id: editCategoryId,
          exam_year: editExamYear.trim() ? Number(editExamYear.trim()) : null,
        },
        token,
      );
      showToast('Document metadata updated.', 'success');
      setEditTarget(null);
      await loadDocuments();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update document.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleReplacePdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceTarget || !replacementFile) return;
    setReplacingFile(true);
    try {
      await replaceDocumentPdf(replaceTarget.id, replacementFile, token);
      showToast('PDF file replaced successfully.', 'success');
      setReplaceTarget(null);
      setReplacementFile(null);
      await loadDocuments();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to replace PDF.', 'error');
    } finally {
      setReplacingFile(false);
    }
  };

  const handleTogglePublish = async (doc: DocumentItem) => {
    try {
      await setDocumentPublishStatus(doc.id, !doc.is_published, token);
      showToast(
        !doc.is_published ? `"${doc.title}" published.` : `"${doc.title}" unpublished.`,
        'success',
      );
      await loadDocuments();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update publish status.', 'error');
    }
  };

  const handleOpenPreview = async (doc: DocumentItem) => {
    try {
      const { url } = await getDocumentDownloadUrl(doc.id, token);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open PDF.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteDocument(deleteTarget.id, token);
      showToast(`Deleted "${deleteTarget.title}".`, 'success');
      setDeleteTarget(null);
      await loadDocuments();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete document.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">All Documents</h2>
          <p className="mt-1 text-sm text-slate-600">
            Search, filter, edit metadata, replace PDFs, publish/unpublish, or remove documents.
          </p>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center gap-2 self-start rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span>Upload PDF</span>
        </Link>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        {/* Search & Filter Bar */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, ID (DOC-...), or filename..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <select
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>

          <select
            value={academicYearId}
            onChange={(e) => {
              setAcademicYearId(e.target.value);
              setSemesterId('');
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="">All Academic Years</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </select>

          <select
            value={semesterId}
            onChange={(e) => {
              setSemesterId(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="">All Semesters</option>
            {semesters
              .filter((s) => !academicYearId || s.academic_year_id === academicYearId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {!academicYearId && s.academic_years?.name ? ` (${s.academic_years.name})` : ''}
                </option>
              ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="">All Types</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={isPublished}
              onChange={(e) => {
                setIsPublished(e.target.value as '' | 'true' | 'false');
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="">All Status</option>
              <option value="true">Published</option>
              <option value="false">Draft</option>
            </select>
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 w-full animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : documents.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No documents found"
            description="Upload your first study material PDF or adjust your search/filter criteria."
            action={
              <Link
                to="/upload"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                Upload PDF
              </Link>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Document</th>
                    <th className="py-3 pr-4">Academic Mapping</th>
                    <th className="py-3 pr-4">Category &amp; Year</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4">Downloads</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {documents.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 pr-4 max-w-xs">
                        <p className="font-semibold text-slate-900 truncate">{doc.title}</p>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono text-blue-700 font-medium">
                            {doc.permanent_id}
                          </span>
                          <span>·</span>
                          <span className="truncate">{doc.file_name}</span>
                          <span>({formatBytes(doc.file_size_bytes)})</span>
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-600">
                        <p className="font-medium text-slate-800">
                          {doc.departments?.code} · {doc.academic_years?.name} ·{' '}
                          {doc.semesters?.name}
                        </p>
                        <p className="mt-0.5">
                          {doc.subjects?.code} — {doc.subjects?.name}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-600">
                        <p className="font-medium text-slate-800">
                          {doc.document_categories?.name || '—'}
                        </p>
                        <p className="mt-0.5">{doc.exam_year ? `Exam ${doc.exam_year}` : '—'}</p>
                      </td>
                      <td className="py-3.5 pr-4">
                        <StatusBadge
                          active={doc.is_published}
                          activeLabel="Published"
                          inactiveLabel="Draft"
                        />
                      </td>
                      <td className="py-3.5 pr-4 font-medium text-slate-700">
                        {doc.download_count.toLocaleString()}
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenPreview(doc)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                            title="Preview / Download PDF"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(doc)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-600"
                            title={doc.is_published ? 'Unpublish document' : 'Publish document'}
                          >
                            {doc.is_published ? (
                              <Lock className="h-4 w-4" />
                            ) : (
                              <Globe className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(doc)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                            title="Edit metadata"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReplaceTarget(doc);
                              setReplacementFile(null);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                            title="Replace PDF file"
                          >
                            <FileUp className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(doc)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                            title="Delete document"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-xs text-slate-600">
              <p>
                Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}{' '}
                documents
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <span className="font-medium">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Edit Metadata Modal */}
      <Modal
        open={Boolean(editTarget)}
        title="Edit Document Information"
        subtitle={editTarget ? `Permanent ID: ${editTarget.permanent_id}` : undefined}
        onClose={() => setEditTarget(null)}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Title</label>
            <input
              type="text"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700">Department</label>
              <select
                required
                value={editDeptId}
                onChange={(e) => setEditDeptId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Academic Year</label>
              <select
                required
                value={editYearId}
                onChange={(e) => setEditYearId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Semester</label>
              <select
                required
                value={editSemId}
                onChange={(e) => setEditSemId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {semesters
                  .filter((s) => !editYearId || s.academic_year_id === editYearId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Subject</label>
              <select
                required
                value={editSubjectId}
                onChange={(e) => setEditSubjectId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {subjects
                  .filter(
                    (s) =>
                      (!editDeptId || s.department_id === editDeptId) &&
                      (!editSemId || s.semester_id === editSemId),
                  )
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Category</label>
              <select
                required
                value={editCategoryId}
                onChange={(e) => setEditCategoryId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Exam Year</label>
              <input
                type="number"
                min={1980}
                max={2100}
                value={editExamYear}
                onChange={(e) => setEditExamYear(e.target.value)}
                placeholder="Optional"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Description</label>
            <textarea
              rows={2}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {savingEdit ? 'Saving...' : 'Save Metadata'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Replace PDF Modal */}
      <Modal
        open={Boolean(replaceTarget)}
        title="Replace PDF File"
        subtitle={
          replaceTarget
            ? `Replaces the PDF for "${replaceTarget.title}" (${replaceTarget.permanent_id})`
            : undefined
        }
        onClose={() => setReplaceTarget(null)}
      >
        <form onSubmit={handleReplacePdf} className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            The document keeps its permanent ID and metadata, while the previous PDF in storage is
            replaced and any cached Telegram file ID is cleared.
          </p>
          <input
            type="file"
            accept="application/pdf,.pdf"
            required
            onChange={(e) => setReplacementFile(e.target.files?.[0] || null)}
            className="block w-full text-sm text-slate-700 file:mr-4 file:rounded-xl file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
          />
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setReplaceTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={replacingFile || !replacementFile}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {replacingFile ? 'Replacing...' : 'Replace PDF'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Document?"
        description={`Permanently delete "${deleteTarget?.title}" (${deleteTarget?.permanent_id}) and remove its PDF file from storage? This action cannot be undone.`}
        confirmLabel="Delete Document"
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
