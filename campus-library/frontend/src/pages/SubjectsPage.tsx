import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  AcademicYear,
  createSubject,
  deleteSubject,
  Department,
  fetchAcademicYears,
  fetchDepartments,
  fetchSemesters,
  fetchSubjects,
  Semester,
  Subject,
  updateSubject,
} from '../lib/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';

export function SubjectsPage() {
  const { token } = useAuth();
  const { showToast } = useToast();

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterDept, setFilterDept] = useState('');
  const [filterSem, setFilterSem] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [departmentId, setDepartmentId] = useState('');
  const [academicYearId, setAcademicYearId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Subject | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [subjList, deptList, yearList, semList] = await Promise.all([
        fetchSubjects(
          {
            departmentId: filterDept || undefined,
            semesterId: filterSem || undefined,
          },
          token,
        ),
        fetchDepartments(token),
        fetchAcademicYears(token),
        fetchSemesters(undefined, token),
      ]);
      setSubjects(subjList);
      setDepartments(deptList);
      setYears(yearList);
      setSemesters(semList);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load subjects.', 'error');
    } finally {
      setLoading(false);
    }
  }, [filterDept, filterSem, token, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const semestersForSelectedYear = useMemo(
    () => semesters.filter((s) => !academicYearId || s.academic_year_id === academicYearId),
    [semesters, academicYearId],
  );

  const openCreate = () => {
    setEditing(null);
    const defaultDept = filterDept || departments[0]?.id || '';
    const defaultYear = years[0]?.id || '';
    const matchingSem = semesters.find((s) => s.academic_year_id === defaultYear)?.id || '';
    setDepartmentId(defaultDept);
    setAcademicYearId(defaultYear);
    setSemesterId(matchingSem);
    setName('');
    setCode('');
    setDescription('');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (item: Subject) => {
    setEditing(item);
    setDepartmentId(item.department_id);
    setAcademicYearId(item.academic_year_id);
    setSemesterId(item.semester_id);
    setName(item.name);
    setCode(item.code);
    setDescription(item.description || '');
    setIsActive(item.is_active);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await updateSubject(
          editing.id,
          {
            department_id: departmentId,
            academic_year_id: academicYearId,
            semester_id: semesterId,
            name,
            code,
            description: description.trim() || null,
            is_active: isActive,
          },
          token,
        );
        showToast('Subject updated.', 'success');
      } else {
        await createSubject(
          {
            department_id: departmentId,
            academic_year_id: academicYearId,
            semester_id: semesterId,
            name,
            code,
            description: description.trim() || undefined,
            is_active: isActive,
          },
          token,
        );
        showToast('Subject created.', 'success');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save subject.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSubject(deleteTarget.id, token);
      showToast(`Deleted "${deleteTarget.name}".`, 'success');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete subject.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const filtered = subjects.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q);
  });

  const canCreate = departments.length > 0 && years.length > 0 && semesters.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Subjects</h2>
          <p className="mt-1 text-sm text-slate-600">
            Manage courses mapped to departments, academic years, and semesters.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={!canCreate}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          <span>Add Subject</span>
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subject name or code..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
          <select
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
          <select
            value={filterSem}
            onChange={(e) => setFilterSem(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="">All Semesters</option>
            {semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.academic_years?.name ? ` (${s.academic_years.name})` : ''}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : !canCreate ? (
          <EmptyState
            icon={BookOpen}
            title="Academic Hierarchy Required"
            description="Create at least one Department, Academic Year, and Semester before adding subjects."
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No subjects found"
            description="Add subjects (for example, Theory of Computation - TOC) under a department and semester."
            action={
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                Add Subject
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Code</th>
                  <th className="py-3 pr-4">Subject Name</th>
                  <th className="py-3 pr-4">Department</th>
                  <th className="py-3 pr-4">Year / Semester</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-blue-700">
                      {item.code}
                    </td>
                    <td className="py-3.5 pr-4 font-medium text-slate-900">{item.name}</td>
                    <td className="py-3.5 pr-4 text-slate-600">
                      {item.departments?.code || item.departments?.name || '—'}
                    </td>
                    <td className="py-3.5 pr-4 text-slate-600">
                      {item.academic_years?.name} · {item.semesters?.name}
                    </td>
                    <td className="py-3.5 pr-4">
                      <StatusBadge active={item.is_active} />
                    </td>
                    <td className="py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                          title="Edit subject"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          title="Delete subject"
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
        )}
      </div>

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Subject' : 'Add Subject'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Department</label>
            <select
              required
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="">Select Department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Academic Year</label>
              <select
                required
                value={academicYearId}
                onChange={(e) => {
                  const nextYearId = e.target.value;
                  setAcademicYearId(nextYearId);
                  const firstSem = semesters.find((s) => s.academic_year_id === nextYearId);
                  setSemesterId(firstSem?.id || '');
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="">Select Year</option>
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
                onChange={(e) => setSemesterId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="">Select Semester</option>
                {semestersForSelectedYear.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-700">Subject Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Theory of Computation"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Code</label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="TOC"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono uppercase text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Description (Optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>Active</span>
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Subject'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Subject?"
        description={`Delete "${deleteTarget?.name}" (${deleteTarget?.code})? Subjects linked to existing documents cannot be deleted.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
