import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Building2,
  CheckCircle2,
  Download,
  FileText,
  Mail,
  RefreshCw,
  Send,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardStatsResponse, fetchDashboardStats } from '../lib/api';
import { StatCard } from '../components/StatCard';
import { useToast } from '../components/Toast';

export function DashboardPage() {
  const { token, admin } = useAuth();
  const { showToast } = useToast();

  const [statsData, setStatsData] = useState<DashboardStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (notify = false) => {
      if (!admin) return;
      setLoading(true);
      setError(null);
      try {
        const statsRes = await fetchDashboardStats(token);
        setStatsData(statsRes);
        if (notify) {
          showToast('Dashboard metrics refreshed.', 'success');
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load dashboard data.';
        setError(message);
        if (notify) {
          showToast(message, 'error');
        }
      } finally {
        setLoading(false);
      }
    },
    [admin, token, showToast],
  );

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  const stats = statsData?.stats;
  const sys = statsData?.systemStatus;

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Welcome back, {admin?.fullName || 'Administrator'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Live study repository statistics, student bot status, and recent administrative activity.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadDashboard(true)}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
          <div>
            <p className="font-semibold">Could not fetch dashboard statistics</p>
            <p className="mt-0.5 text-xs">{error}</p>
          </div>
        </div>
      )}

      {stats?.unreadMessages ? (
        <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <Mail className="h-5 w-5 text-blue-600 shrink-0" />
            <p className="text-sm font-medium text-slate-900">
              You have <strong>{stats.unreadMessages}</strong> unread student message
              {stats.unreadMessages === 1 ? '' : 's'} or document request
              {stats.unreadMessages === 1 ? '' : 's'} in the Admin Message Box.
            </p>
          </div>
          <Link
            to="/messages"
            className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Open Message Box →
          </Link>
        </div>
      ) : null}

      {/* 6 Required Dashboard Statistic Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Total Documents"
          value={stats?.totalDocuments ?? null}
          icon={FileText}
          subtitle="PDF study materials stored"
          loading={loading}
        />
        <StatCard
          label="Total Departments"
          value={stats?.totalDepartments ?? null}
          icon={Building2}
          subtitle="Active academic departments"
          loading={loading}
        />
        <StatCard
          label="Total Subjects"
          value={stats?.totalSubjects ?? null}
          icon={BookOpen}
          subtitle="Mapped across semesters"
          loading={loading}
        />
        <StatCard
          label="Total Telegram Users"
          value={stats?.totalTelegramUsers ?? null}
          icon={Users}
          subtitle="Registered student bot users"
          loading={loading}
        />
        <StatCard
          label="Total Downloads"
          value={stats?.totalDownloads ?? null}
          icon={Download}
          subtitle="PDF deliveries logged"
          loading={loading}
        />
        <StatCard
          label="Channel Publications"
          value={stats?.totalChannelPublications ?? null}
          icon={Send}
          subtitle="Published to Telegram channel"
          loading={loading}
        />
      </div>

      {/* System Status + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-semibold text-slate-900">Service Status</h3>
          <p className="mt-1 text-xs text-slate-500">
            Live connectivity for repository services and Telegram integrations.
          </p>

          {loading ? (
            <div className="mt-4 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-14 w-full animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50 p-3">
                <div>
                  <p className="text-sm font-medium text-slate-900">Study Repository &amp; Storage</p>
                  <p className="text-xs text-slate-500">
                    {sys?.databaseConnected ? 'Connected and operational' : 'Unavailable'}
                  </p>
                </div>
                {sys?.databaseConnected ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />
                )}
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50 p-3">
                <div>
                  <p className="text-sm font-medium text-slate-900">Telegram Student Bot</p>
                  <p className="text-xs text-slate-500">
                    {sys?.telegramBotRunning
                      ? `Online as @${sys.telegramBotUsername || 'bot'}`
                      : sys?.telegramBotConfigured
                        ? 'Configured'
                        : 'Not configured'}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    sys?.telegramBotRunning
                      ? 'bg-emerald-100 text-emerald-700'
                      : sys?.telegramBotConfigured
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {sys?.telegramBotRunning
                    ? 'Online'
                    : sys?.telegramBotConfigured
                      ? 'Configured'
                      : 'Pending'}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50 p-3">
                <div>
                  <p className="text-sm font-medium text-slate-900">Telegram Public Channel</p>
                  <p className="text-xs text-slate-500">
                    {sys?.telegramChannelConfigured
                      ? 'Channel connected'
                      : 'Channel ID pending (Phase 4)'}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    sys?.telegramChannelConfigured
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {sys?.telegramChannelConfigured ? 'Connected' : 'Pending'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Recent Activity Table */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Recent Activity</h3>
              <p className="mt-1 text-xs text-slate-500">
                Latest administrative and student bot actions.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="mt-4 space-y-2.5">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-11 w-full animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : !statsData?.recentActivity.length ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 py-10 px-4 text-center">
              <Activity className="h-8 w-8 text-slate-400" />
              <p className="mt-2.5 text-sm font-semibold text-slate-800">No activity recorded yet</p>
              <p className="mt-1 text-xs text-slate-500 max-w-sm">
                Events from document uploads, department updates, and student bot downloads will appear here.
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-4">Actor</th>
                    <th className="py-2.5 pr-4">Action</th>
                    <th className="py-2.5 pr-4">Entity</th>
                    <th className="py-2.5 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {statsData.recentActivity.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-4 font-medium text-slate-700 capitalize">
                        {log.actor_type.replace('_', ' ')}
                      </td>
                      <td className="py-3 pr-4 text-slate-900">{log.action.replace(/_/g, ' ')}</td>
                      <td className="py-3 pr-4 text-slate-500">{log.entity_type || '—'}</td>
                      <td className="py-3 text-right text-xs text-slate-500">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
