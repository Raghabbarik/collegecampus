import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  RotateCw,
  Send,
  Settings,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  ChannelDocumentRow,
  ChannelOverviewResponse,
  fetchChannelOverview,
  publishDocumentToChannel,
} from '../lib/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';

export function TelegramChannelPage() {
  const { token } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState<ChannelOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [republishTarget, setRepublishTarget] = useState<ChannelDocumentRow | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const overview = await fetchChannelOverview(token);
      setData(overview);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load channel data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePublish = async (doc: ChannelDocumentRow, force: boolean) => {
    setPublishingId(doc.id);
    try {
      const res = await publishDocumentToChannel(doc.id, force, token);
      showToast(
        `Published "${doc.title}" to channel (Message #${res.channelPost.telegram_message_id ?? '—'}).`,
        'success',
      );
      setRepublishTarget(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to publish to channel.', 'error');
    } finally {
      setPublishingId(null);
    }
  };

  const v = data?.verification;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Telegram Channel Management</h2>
          <p className="mt-1 text-sm text-slate-600">
            Publish study materials to your public Telegram channel, prevent duplicates, and inspect message IDs.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start">
          <Link
            to="/settings"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Settings className="h-4 w-4" />
            <span>Channel Settings</span>
          </Link>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Live Channel Permission Status */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        {loading ? (
          <div className="h-16 w-full animate-pulse rounded-xl bg-slate-100" />
        ) : v?.reachable && v.isBotAdmin && v.canPostMessages ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Connected to {v.title || v.channelInput}{' '}
                  {v.username && <span className="font-mono text-blue-700">(@{v.username})</span>}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Channel ID: <code className="font-mono">{v.chatId}</code> · Bot has administrator
                  post permissions · Auto-publish on document publish:{' '}
                  <strong>{data?.settings.autoPublish ? 'Enabled' : 'Disabled'}</strong>
                </p>
              </div>
            </div>
            <StatusBadge active activeLabel="Ready to Publish" />
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-6 w-6 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Channel Setup or Permission Check Needed
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {v?.error ||
                    (!v?.isBotAdmin || !v?.canPostMessages
                      ? 'Ensure the bot is added as a channel administrator with Post Messages enabled.'
                      : 'Configure your channel ID in Settings.')}
                </p>
              </div>
            </div>
            <Link
              to="/settings"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Configure Channel
            </Link>
          </div>
        )}
      </div>

      {/* Published Library Documents -> Channel Action Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Published Library Documents</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Only published documents can be posted to the Telegram channel. Duplicate posts are blocked unless you choose Re-publish.
          </p>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : !data?.documents.length ? (
          <EmptyState
            icon={Send}
            title="No published documents yet"
            description="Upload and publish a document first, then publish or auto-publish it to your Telegram channel."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Document</th>
                  <th className="py-3 pr-4">Academic Details</th>
                  <th className="py-3 pr-4">Channel Status</th>
                  <th className="py-3 pr-4">Message ID</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.documents.map((doc) => {
                  const alreadyPosted = doc.channelPost?.status === 'published';
                  const isBusy = publishingId === doc.id;
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 pr-4">
                        <p className="font-medium text-slate-900">{doc.title}</p>
                        <p className="text-xs font-mono text-blue-700">{doc.permanent_id}</p>
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-600">
                        {doc.departments?.code} · {doc.semesters?.name} · {doc.subjects?.code}
                        {doc.exam_year ? ` · ${doc.exam_year}` : ''}
                      </td>
                      <td className="py-3.5 pr-4">
                        {alreadyPosted ? (
                          <StatusBadge active activeLabel="Published to Channel" />
                        ) : doc.channelPost?.status === 'failed' ? (
                          <span className="inline-flex rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-xs font-medium text-red-700">
                            Failed
                          </span>
                        ) : (
                          <StatusBadge active={false} inactiveLabel="Not Posted" />
                        )}
                      </td>
                      <td className="py-3.5 pr-4 font-mono text-xs text-slate-600">
                        {doc.channelPost?.telegram_message_id
                          ? `#${doc.channelPost.telegram_message_id}`
                          : '—'}
                      </td>
                      <td className="py-3.5 text-right">
                        {alreadyPosted ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setRepublishTarget(doc)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <RotateCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                            <span>Re-publish</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handlePublish(doc, false)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>{isBusy ? 'Publishing...' : 'Publish to Channel'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Publication History */}
      {data && data.posts.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Recent Channel Posts</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Document</th>
                  <th className="py-2.5 pr-4">Channel</th>
                  <th className="py-2.5 pr-4">Message ID</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Published At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.posts.map((post) => (
                  <tr key={post.id} className="hover:bg-slate-50/80">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">
                        {post.documents?.title || post.document_id}
                      </p>
                      {post.error_message && (
                        <p className="text-xs text-red-600 mt-0.5">{post.error_message}</p>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-600">{post.channel_id}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                      {post.telegram_message_id ? `#${post.telegram_message_id}` : '—'}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge
                        active={post.status === 'published'}
                        activeLabel="Published"
                        inactiveLabel={post.status}
                      />
                    </td>
                    <td className="py-3 text-right text-xs text-slate-500">
                      {new Date(post.published_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(republishTarget)}
        title="Re-publish to Telegram Channel?"
        description={`"${republishTarget?.title}" was already published to the channel (Message #${republishTarget?.channelPost?.telegram_message_id ?? '—'}). Are you sure you want to post it again?`}
        confirmLabel="Re-publish Now"
        loading={Boolean(republishTarget && publishingId === republishTarget.id)}
        onConfirm={() => republishTarget && handlePublish(republishTarget, true)}
        onCancel={() => setRepublishTarget(null)}
      />
    </div>
  );
}
