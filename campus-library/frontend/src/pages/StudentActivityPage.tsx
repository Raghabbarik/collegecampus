import { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw, ShieldBan, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchStudentActivity,
  setTelegramUserBlocked,
  StudentActivityLogRow,
  TelegramUserRow,
} from '../lib/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';

export function StudentActivityPage() {
  const { token } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState<TelegramUserRow[]>([]);
  const [logs, setLogs] = useState<StudentActivityLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [blockTarget, setBlockTarget] = useState<TelegramUserRow | null>(null);
  const [updatingBlock, setUpdatingBlock] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchStudentActivity(token);
      setUsers(res.users);
      setLogs(res.logs);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load student activity.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleBlock = async () => {
    if (!blockTarget) return;
    setUpdatingBlock(true);
    try {
      await setTelegramUserBlocked(blockTarget.id, !blockTarget.is_blocked, token);
      showToast(
        blockTarget.is_blocked ? 'Student user unblocked.' : 'Student user blocked.',
        'success',
      );
      setBlockTarget(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update user status.', 'error');
    } finally {
      setUpdatingBlock(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Student Activity</h2>
          <p className="mt-1 text-sm text-slate-600">
            Monitor Telegram bot users, search queries, and PDF download events.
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

      {/* Registered Telegram Users */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <h3 className="text-base font-semibold text-slate-900">
          Telegram Bot Users ({users.length})
        </h3>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No student bot users yet"
            description="Once students send /start or search in @CampusLibraryStudyBot, their profiles will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Student Name</th>
                  <th className="py-3 pr-4">Username</th>
                  <th className="py-3 pr-4">Telegram ID</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Last Active</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 pr-4 font-medium text-slate-900">
                      {[u.first_name, u.last_name].filter(Boolean).join(' ') || 'Telegram User'}
                    </td>
                    <td className="py-3.5 pr-4 text-slate-600">
                      {u.username ? `@${u.username}` : '—'}
                    </td>
                    <td className="py-3.5 pr-4 font-mono text-xs text-slate-500">
                      {u.telegram_id}
                    </td>
                    <td className="py-3.5 pr-4">
                      <StatusBadge
                        active={!u.is_blocked}
                        activeLabel="Active"
                        inactiveLabel="Blocked"
                      />
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-slate-500">
                      {new Date(u.last_active_at).toLocaleString()}
                    </td>
                    <td className="py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setBlockTarget(u)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                          u.is_blocked
                            ? 'text-emerald-700 hover:bg-emerald-50'
                            : 'text-red-600 hover:bg-red-50'
                        }`}
                      >
                        {u.is_blocked ? (
                          <>
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>Unblock</span>
                          </>
                        ) : (
                          <>
                            <ShieldBan className="h-3.5 w-3.5" />
                            <span>Block</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Student Search & Download Logs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Recent Bot Searches &amp; Events</h3>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-11 w-full animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No student events recorded yet"
            description="Student searches and PDF downloads from Telegram will appear here in real time."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Student</th>
                  <th className="py-3 pr-4">Action</th>
                  <th className="py-3 pr-4">Details</th>
                  <th className="py-3 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => {
                  const meta = log.metadata || {};
                  const detail =
                    typeof meta.query === 'string'
                      ? `Query: "${meta.query}" (${meta.resultCount ?? 0} matches)`
                      : typeof meta.title === 'string'
                        ? meta.title
                        : '—';
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-4 font-medium text-slate-900">
                        {log.telegram_users?.username
                          ? `@${log.telegram_users.username}`
                          : log.telegram_users?.first_name || 'Student'}
                      </td>
                      <td className="py-3 pr-4 text-slate-700 capitalize">
                        {log.action.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600 max-w-md truncate">
                        {detail}
                      </td>
                      <td className="py-3 text-right text-xs text-slate-500">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(blockTarget)}
        title={blockTarget?.is_blocked ? 'Unblock Telegram User?' : 'Block Telegram User?'}
        description={
          blockTarget?.is_blocked
            ? `Allow ${blockTarget.username ? `@${blockTarget.username}` : blockTarget.telegram_id} to access Campus Library bot again?`
            : `Block ${blockTarget?.username ? `@${blockTarget.username}` : blockTarget?.telegram_id} from downloading materials via the bot?`
        }
        confirmLabel={blockTarget?.is_blocked ? 'Unblock User' : 'Block User'}
        variant={blockTarget?.is_blocked ? 'primary' : 'danger'}
        loading={updatingBlock}
        onConfirm={handleToggleBlock}
        onCancel={() => setBlockTarget(null)}
      />
    </div>
  );
}
