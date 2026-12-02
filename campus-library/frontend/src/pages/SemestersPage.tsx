import React, { useCallback, useEffect, useState } from 'react';
import { Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  AcademicYear,
  createSemester,
  deleteSemester,
  fetchAcademicYears,
  fetchSemesters,
  Semester,
  updateSemester,
} from '../lib/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';

export function SemestersPage() {
  const { token } = useAuth();
  const { showToast } = useToast();

  const [allSemesters, setAllSemesters] = useState<Semester[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedYearId, setSelectedYearId] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Semester | null>(null);
  const [academicYearId, setAcademicYearId] = useState('');
  const [name, setName] = useState('');
  const [semesterNumber, setSemesterNumber] = useState('1');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Semester | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [semList, yearList] = await Promise.all([
        fetchSemesters(undefined, token),
        fetchAcademicYears(token),
      ]);
      setAllSemesters(semList);
      setYears(yearList);
      setSelectedYearId((prev) => {
        if (prev && yearList.some((y) => y.id === prev)) return prev;
        return yearList[0]?.id || '';
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load semesters.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const computeNextSemesterNumberForYear = (yearId: string): number => {
    const usedNumbers = new Set(
      allSemesters
        .filter((s) => s.academic_year_id === yearId)
        .map((s) => s.semester_number),
    );
    let candidate = 1;
    while (usedNumbers.has(candidate) && candidate <= 16) {
      candidate += 1;
    }
    return Math.min(candidate, 16);
  };

  const openCreate = (targetYearId?: string) => {
    setEditing(null);
    const defaultYearId = targetYearId || selectedYearId || years[0]?.id || '';
    const nextNum = defaultYearId ? computeNextSemesterNumberForYear(defaultYearId) : 1;
    setAcademicYearId(defaultYearId);
    setName(`Semester ${nextNum}`);
    setSemesterNumber(String(nextNum));
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (item: Semester) => {
    setEditing(item);
    setAcademicYearId(item.academic_year_id);
    setName(item.name);
    setSemesterNumber(String(item.semester_number));
    setIsActive(item.is_active);
    setModalOpen(true);
  };

  const handleYearChangeInModal = (nextYearId: string) => {
    setAcademicYearId(nextYearId);
    if (!editing && nextYearId) {
      const nextNum = computeNextSemesterNumberForYear(nextYearId);
      setSemesterNumber(String(nextNum));
      setName(`Semester ${nextNum}`);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!academicYearId) {
      showToast('Please select an academic year first.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        academic_year_id: academicYearId,
        name: name.trim(),
        semester_number: Number(semesterNumber),
        is_active: isActive,
      };
      if (editing) {
        await updateSemester(editing.id, payload, token);
        showToast('Semester updated.', 'success');
      } else {
        await createSemester(payload, token);
        showToast('Semester created.', 'success');
      }
      setSelectedYearId(academicYearId);
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save semester.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSemester(deleteTarget.id, token);
      showToast(`Deleted "${deleteTarget.name}".`, 'success');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete semester.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const selectedYear = years.find((y) => y.id === selectedYearId) || null;
  const visibleSemesters = selectedYearId
    ? allSemesters.filter((s) => s.academic_year_id === selectedYearId)
    : allSemesters;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Semesters</h2>
          <p className="mt-1 text-sm text-slate-600">
            Select an academic year to view and add that year&apos;s semesters.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCreate()}
          disabled={years.length === 0}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          <span>
            {selectedYear ? `Add Semester to ${selectedYear.name}` : 'Add Semester'}
          </span>
        </button>
      </div>

      {/* Academic Year Tabs */}
      {years.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {years.map((y) => {
            const count = allSemesters.filter((s) => s.academic_year_id === y.id).length;
            const active = selectedYearId === y.id;
            return (
              <button
                key={y.id}
                type="button"
                onClick={() => setSelectedYearId(y.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{y.name}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    active ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSelectedYearId('')}
            className={`rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors ${
              selectedYearId === ''
                ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            All Years ({allSemesters.length})
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : years.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="Create Academic Years First"
            description="Each semester belongs to an academic year. Add academic years before creating semesters."
          />
        ) : visibleSemesters.length === 0 ? (
          <EmptyState
            icon={Layers}
            title={
              selectedYear
                ? `No semesters added for ${selectedYear.name}`
                : 'No semesters found'
            }
            description={
              selectedYear
                ? `Add semesters (e.g. Semester 1, Semester 2) specifically for ${selectedYear.name}.`
                : 'Add semesters for each academic year.'
            }
            action={
              <button
                type="button"
                onClick={() => openCreate(selectedYearId)}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                {selectedYear ? `Add Semester to ${selectedYear.name}` : 'Add Semester'}
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Semester #</th>
                  <th className="py-3 pr-4">Name</th>
                  <th className="py-3 pr-4">Academic Year</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleSemesters.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 pr-4 font-semibold text-blue-700">
                      Sem {item.semester_number}
                    </td>
                    <td className="py-3.5 pr-4 font-medium text-slate-900">{item.name}</td>
                    <td className="py-3.5 pr-4 text-slate-600">
                      {item.academic_years?.name || '—'}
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
                          title="Edit semester"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          title="Delete semester"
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
        title={editing ? 'Edit Semester' : 'Add Semester'}
        subtitle="Each academic year maintains its own independent set of semesters."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Academic Year</label>
            <select
              required
              value={academicYearId}
              onChange={(e) => handleYearChangeInModal(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="">Select Academic Year</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Semester Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Semester 1"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Semester Number (1–16)
              </label>
              <input
                type="number"
                min={1}
                max={16}
                required
                value={semesterNumber}
                onChange={(e) => setSemesterNumber(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Semester'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Semester?"
        description={`Delete "${deleteTarget?.name}"? Semesters linked to subjects or documents cannot be deleted.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
