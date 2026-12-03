import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Trash2,
  Upload,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  AcademicYear,
  Department,
  DocumentCategory,
  fetchAcademicYears,
  fetchCategories,
  fetchDepartments,
  fetchSemesters,
  fetchSubjects,
  Semester,
  Subject,
  uploadDocuments,
} from '../lib/api';
import { useToast } from '../components/Toast';

interface QueuedPdf {
  id: string;
  file: File;
  title: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function deriveTitle(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function UploadDocumentsPage() {
  const { token } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [departments, setDepartments] = useState<Department[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(true);

  const [departmentId, setDepartmentId] = useState('');
  const [academicYearId, setAcademicYearId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [examYear, setExamYear] = useState('');
  const [description, setDescription] = useState('');
  const [isPublished, setIsPublished] = useState(true);

  const [queuedFiles, setQueuedFiles] = useState<QueuedPdf[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadMetadata = useCallback(async () => {
    setLoadingMeta(true);
    try {
      const [deptList, yearList, semList, subjList, catList] = await Promise.all([
        fetchDepartments(token),
        fetchAcademicYears(token),
        fetchSemesters(undefined, token),
        fetchSubjects(undefined, token),
        fetchCategories(token),
      ]);
      setDepartments(deptList.filter((d) => d.is_active));
      setYears(yearList.filter((y) => y.is_active));
      setSemesters(semList.filter((s) => s.is_active));
      setSubjects(subjList.filter((s) => s.is_active));
      setCategories(catList.filter((c) => c.is_active));

      if (catList.length > 0) {
        setCategoryId((prev) => prev || catList[0].id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load academic metadata.', 'error');
    } finally {
      setLoadingMeta(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  const filteredSemesters = useMemo(
    () => semesters.filter((s) => !academicYearId || s.academic_year_id === academicYearId),
    [semesters, academicYearId],
  );

  const filteredSubjects = useMemo(
    () =>
      subjects.filter(
        (s) =>
          (!departmentId || s.department_id === departmentId) &&
          (!academicYearId || s.academic_year_id === academicYearId) &&
          (!semesterId || s.semester_id === semesterId),
      ),
    [subjects, departmentId, academicYearId, semesterId],
  );

  const addFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const incoming = Array.from(fileList);
    const validPdfs: QueuedPdf[] = [];

    for (const file of incoming) {
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        showToast(`"${file.name}" skipped: only PDF files are allowed.`, 'error');
        continue;
      }
      validPdfs.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        title: deriveTitle(file.name),
      });
    }

    setQueuedFiles((prev) => {
      const combined = [...prev, ...validPdfs];
      if (combined.length > 10) {
        showToast('Maximum 10 PDFs can be uploaded per batch.', 'info');
        return combined.slice(0, 10);
      }
      return combined;
    });
  };

  const removeQueuedFile = (id: string) => {
    setQueuedFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const updateQueuedTitle = (id: string, nextTitle: string) => {
    setQueuedFiles((prev) =>
      prev.map((item) => (item.id === id ? { ...item, title: nextTitle } : item)),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (queuedFiles.length === 0) {
      showToast('Please select at least one PDF file to upload.', 'error');
      return;
    }
    if (!departmentId || !academicYearId || !semesterId || !subjectId || !categoryId) {
      showToast('Please select department, academic year, semester, subject, and category.', 'error');
      return;
    }

    const emptyTitle = queuedFiles.find((f) => !f.title.trim());
    if (emptyTitle) {
      showToast(`Please enter a title for "${emptyTitle.file.name}".`, 'error');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('department_id', departmentId);
      formData.append('academic_year_id', academicYearId);
      formData.append('semester_id', semesterId);
      formData.append('subject_id', subjectId);
      formData.append('category_id', categoryId);
      if (examYear.trim()) formData.append('exam_year', examYear.trim());
      if (description.trim()) formData.append('description', description.trim());
      formData.append('is_published', String(isPublished));
      formData.append(
        'titles',
        JSON.stringify(queuedFiles.map((item) => item.title.trim())),
      );
      queuedFiles.forEach((item) => {
        formData.append('files', item.file);
      });

      const result = await uploadDocuments(formData, token);
      showToast(
        `Uploaded ${result.count} PDF${result.count > 1 ? 's' : ''} successfully.`,
        'success',
      );
      setQueuedFiles([]);
      setDescription('');
      setExamYear('');
      navigate('/documents');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const missingSetup =
    !loadingMeta &&
    (departments.length === 0 || years.length === 0 || semesters.length === 0 || subjects.length === 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Upload Documents</h2>
          <p className="mt-1 text-sm text-slate-600">
            Upload one or multiple study material PDFs with full academic metadata and a unique permanent ID.
          </p>
        </div>
        <Link
          to="/tools"
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <span>Need to convert Word / Images to PDF? Open SmoothConvert →</span>
        </Link>
      </div>

      {missingSetup && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <p className="font-semibold">Academic Structure Setup Required</p>
            <p className="mt-1 text-xs leading-relaxed">
              Before uploading PDFs, ensure you have created at least one{' '}
              <Link to="/departments" className="underline font-semibold">
                Department
              </Link>
              ,{' '}
              <Link to="/academic-years" className="underline font-semibold">
                Academic Year
              </Link>
              ,{' '}
              <Link to="/semesters" className="underline font-semibold">
                Semester
              </Link>
              , and{' '}
              <Link to="/subjects" className="underline font-semibold">
                Subject
              </Link>
              .
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Academic Classification */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          <h3 className="text-base font-semibold text-slate-900">Academic Classification</h3>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Department</label>
              <select
                required
                value={departmentId}
                onChange={(e) => {
                  setDepartmentId(e.target.value);
                  setSubjectId('');
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="">Select Department</option>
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
                value={academicYearId}
                onChange={(e) => {
                  setAcademicYearId(e.target.value);
                  setSemesterId('');
                  setSubjectId('');
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="">Select Academic Year</option>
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
                value={semesterId}
                onChange={(e) => {
                  setSemesterId(e.target.value);
                  setSubjectId('');
                }}
                disabled={!academicYearId}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-100"
              >
                <option value="">
                  {academicYearId ? 'Select Semester' : 'Choose Academic Year First'}
                </option>
                {filteredSemesters.map((s) => (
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
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                disabled={!departmentId || !academicYearId || !semesterId}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-100"
              >
                <option value="">
                  {!departmentId || !academicYearId || !semesterId
                    ? 'Choose Dept, Year & Semester First'
                    : filteredSubjects.length === 0
                      ? 'No subjects mapped for this combination'
                      : 'Select Subject'}
                </option>
                {filteredSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Document Type</label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="">Select Category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Examination Year (Optional)
              </label>
              <input
                type="number"
                min={1980}
                max={2100}
                value={examYear}
                onChange={(e) => setExamYear(e.target.value)}
                placeholder="e.g. 2024"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Description (Optional)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Syllabus coverage, exam session (May/Nov), or notes for students..."
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>Publish immediately (make available to students in Telegram bot)</span>
          </label>
        </div>

        {/* Right: PDF Dropzone & Per-File Titles */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">PDF Files</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Select up to 10 PDF files at once. Edit individual document titles below.
              </p>
            </div>

            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                addFiles(e.dataTransfer.files);
              }}
              className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
                dragActive
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-slate-300 bg-slate-50 hover:border-blue-500 hover:bg-blue-50/30'
              }`}
            >
              <UploadCloud className="h-8 w-8 text-blue-600" />
              <p className="mt-2 text-sm font-semibold text-slate-800">
                Click or drag PDFs here
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Strict <code className="font-mono">.pdf</code> validation enforced server-side
              </p>
              <input
                type="file"
                accept="application/pdf,.pdf"
                multiple
                className="hidden"
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>

            {queuedFiles.length > 0 && (
              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {queuedFiles.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                        <span className="text-xs font-medium text-slate-700 truncate">
                          {item.file.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] text-slate-500">
                          {formatBytes(item.file.size)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeQueuedFile(item.id)}
                          className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Remove PDF"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      required
                      value={item.title}
                      onChange={(e) => updateQueuedTitle(item.id, e.target.value)}
                      placeholder={`Document #${idx + 1} title`}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={uploading || queuedFiles.length === 0 || missingSetup}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? (
              <>
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>Uploading to Storage...</span>
              </>
            ) : (
              <>
                {queuedFiles.length > 0 ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span>
                  {queuedFiles.length > 1
                    ? `Upload ${queuedFiles.length} PDFs`
                    : 'Upload Document'}
                </span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
