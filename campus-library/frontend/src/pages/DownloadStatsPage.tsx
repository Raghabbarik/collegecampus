import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, RefreshCw, Send, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DownloadStatsResponse, fetchDownloadStats } from '../lib/api';
import { EmptyState } from '../components/EmptyState';
import { StatCard } from '../components/StatCard';
import { useToast } from '../components/Toast';

export function DownloadStatsPage() {
  const { token } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState<DownloadStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchDownloadStats(token);
      setData(res);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to load download statistics.',
        'error',
      );
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const maxDeptDownloads = Math.max(1, ...(data?.byDepartment.map((d) => d.downloads) ?? [1]));
  const maxCatDownloads = Math.max(1, ...(data?.byCategory.map((c) => c.downloads) ?? [1]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Download Statistics</h2>
          <p className="mt-1 text-sm text-slate-600">
            Track popular study materials, department demand, and recent student downloads.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Downloads"
          value={data?.summary.totalDownloads ?? null}
          icon={Download}
          loading={loading}
        />
        <StatCard
          label="Unique Students"
          value={data?.summary.uniqueDownloaders ?? null}
          icon={Users}
          loading={loading}
        />
        <StatCard
          label="Bot Downloads"
          value={data?.summary.botDownloads ?? null}
          icon={BarChart3}
          loading={loading}
        />
        <StatCard
          label="Channel Downloads"
          value={data?.summary.channelDownloads ?? null}
          icon={Send}
          loading={loading}
        />
      </div>

      {/* Department & Category Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Downloads by Department</h3>
          {loading ? (
            <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
          ) : !data?.byDepartment.length ? (
            <EmptyState
              icon={BarChart3}
              title="No department metrics yet"
              description="Upload documents across departments to see download breakdown."
            />
          ) : (
            <div className="space-y-3">
              {data.byDepartment.map((dept) => (
                <div key={dept.code} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      {dept.code} — {dept.name}
                    </span>
                    <span className="text-slate-600">
                      {dept.downloads} downloads ({dept.documents} PDFs)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${Math.round((dept.downloads / maxDeptDownloads) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Downloads by Category</h3>
          {loading ? (
            <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
          ) : !data?.byCategory.length ? (
            <EmptyState
              icon={BarChart3}
              title="No category metrics yet"
              description="Upload categorized study materials to track download trends."
            />
          ) : (
            <div className="space-y-3">
              {data.byCategory.map((cat) => (
                <div key={cat.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{cat.name}</span>
                    <span className="text-slate-600">
                      {cat.downloads} downloads ({cat.documents} PDFs)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${Math.round((cat.downloads / maxCatDownloads) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top Downloaded Documents */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Most Downloaded Materials</h3>
        {loading ? (
          <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
        ) : !data?.topDocuments.length ? (
          <EmptyState
            icon={Download}
            title="No downloads recorded yet"
            description="When students download PDFs in @CampusLibraryStudyBot, top materials will rank here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Document</th>
                  <th className="py-3 pr-4">Department &amp; Subject</th>
                  <th className="py-3 pr-4">Category</th>
                  <th className="py-3 text-right">Downloads</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.topDocuments.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/80">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">{doc.title}</p>
                      <p className="text-xs font-mono text-blue-700">{doc.permanent_id}</p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {doc.departments?.code} · {doc.subjects?.code} — {doc.subjects?.name}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {doc.document_categories?.name || '—'}
                    </td>
                    <td className="py-3 text-right font-semibold text-slate-900">
                      {doc.download_count.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
