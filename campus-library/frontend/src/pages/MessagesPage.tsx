import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  FileText,
  Mail,
  MessageSquare,
  Paperclip,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  deleteStudentMessage,
  fetchMessageAttachmentBlob,
  fetchStudentMessages,
  replyToStudentMessage,
  StudentMessageItem,
  updateStudentMessageStatus,
} from '../lib/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { useToast } from '../components/Toast';

export function MessagesPage() {
  const { token } = useAuth();
  const { showToast } = useToast();

  const [messages, setMessages] = useState<StudentMessageItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState<'all' | 'unread' | 'replied' | 'resolved'>('all');
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState<StudentMessageItem | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [downloadingAttachmentId, setDownloadingAttachmentId] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<StudentMessageItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchStudentMessages(statusFilter, token);
      setMessages(res.messages);
      setUnreadCount(res.unreadCount);
      setSelected((prev) => {
        if (!prev) return res.messages[0] ?? null;
        return res.messages.find((m) => m.id === prev.id) ?? res.messages[0] ?? null;
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load messages.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, token, showToast]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  const handleSelectMessage = (item: StudentMessageItem) => {
    setSelected(item);
    setReplyText('');
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !replyText.trim()) return;

    setSendingReply(true);
    try {
      const updated = await replyToStudentMessage(selected.id, replyText.trim(), token);
      showToast('Reply sent directly to the student on Telegram!', 'success');
      setReplyText('');
      setSelected(updated);
      await loadMessages();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send reply.', 'error');
    } finally {
      setSendingReply(false);
    }
  };

  const handleMarkStatus = async (
    item: StudentMessageItem,
    nextStatus: 'unread' | 'replied' | 'resolved',
  ) => {
    try {
      const updated = await updateStudentMessageStatus(item.id, nextStatus, token);
      showToast(`Message marked as ${nextStatus}.`, 'success');
      setSelected(updated);
      await loadMessages();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleOpenAttachment = async (item: StudentMessageItem) => {
    setDownloadingAttachmentId(item.id);
    try {
      const { blob, fileName } = await fetchMessageAttachmentBlob(item.id, token);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to download attachment.', 'error');
    } finally {
      setDownloadingAttachmentId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteStudentMessage(deleteTarget.id, token);
      showToast('Message deleted.', 'success');
      setDeleteTarget(null);
      setSelected(null);
      await loadMessages();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete message.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const statusBadge = (status: StudentMessageItem['status']) => {
    if (status === 'unread') {
      return (
        <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
          Unread
        </span>
      );
    }
    if (status === 'replied') {
      return (
        <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
          Replied
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
        Resolved
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Admin Message Box {unreadCount > 0 && `(${unreadCount} Unread)`}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            View student requests, help messages, and submitted documents from Telegram and reply directly.
          </p>
        </div>
        <button
          type="button"
          onClick={loadMessages}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(['all', 'unread', 'replied', 'resolved'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`rounded-xl border px-4 py-2 text-sm font-medium capitalize transition-colors ${
              statusFilter === tab
                ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab === 'unread' && unreadCount > 0 ? `Unread (${unreadCount})` : tab}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="lg:col-span-2 h-80 animate-pulse rounded-2xl bg-white border border-slate-200" />
          <div className="lg:col-span-3 h-80 animate-pulse rounded-2xl bg-white border border-slate-200" />
        </div>
      ) : messages.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <EmptyState
            icon={Mail}
            title="No student messages in this view"
            description="When students send a document request, help question, or PDF/image via @CampusLibraryStudyBot (/request), it will appear here."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          {/* Message List */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden shadow-xs max-h-[640px] overflow-y-auto">
            {messages.map((msg) => {
              const isSelected = selected?.id === msg.id;
              return (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => handleSelectMessage(msg)}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {msg.sender_name || 'Student'}
                        {msg.sender_username && (
                          <span className="ml-1.5 text-xs font-normal text-blue-700">
                            @{msg.sender_username}
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-xs text-slate-600 line-clamp-2">{msg.message_text}</p>
                    </div>
                    {statusBadge(msg.status)}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1 capitalize">
                      {msg.telegram_file_id && <Paperclip className="h-3 w-3 text-blue-600" />}
                      {msg.message_type.replace('_', ' ')}
                    </span>
                    <span>{new Date(msg.created_at).toLocaleString()}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Message Detail + Reply Box */}
          <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between space-y-5">
            {selected ? (
              <>
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-base font-bold text-slate-900">
                          {selected.sender_name || 'Telegram Student'}
                        </h3>
                        {statusBadge(selected.status)}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {selected.sender_username ? `@${selected.sender_username} · ` : ''}
                        Telegram ID: <code className="font-mono">{selected.telegram_id}</code> ·{' '}
                        {new Date(selected.created_at).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {selected.status !== 'resolved' && (
                        <button
                          type="button"
                          onClick={() => handleMarkStatus(selected, 'resolved')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Mark Resolved</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(selected)}
                        className="rounded-xl p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Delete message"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Student Message */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Student Message ({selected.message_type.replace('_', ' ')})
                    </p>
                    <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {selected.message_text}
                    </p>
                  </div>

                  {/* Submitted File Attachment */}
                  {selected.telegram_file_id && (
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <FileText className="h-5 w-5 text-blue-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {selected.file_name || 'Submitted Attachment'}
                          </p>
                          <p className="text-xs text-slate-600">
                            {selected.mime_type || 'Telegram file'} — Download to inspect, convert via SmoothConvert if needed, or upload to library.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={downloadingAttachmentId === selected.id}
                          onClick={() => handleOpenAttachment(selected)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>
                            {downloadingAttachmentId === selected.id ? 'Downloading...' : 'Download File'}
                          </span>
                        </button>
                        <Link
                          to="/upload"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Upload Page</span>
                        </Link>
                      </div>
                    </div>
                  )}

                  {/* Existing Admin Reply */}
                  {selected.admin_reply && (
                    <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                      <p className="text-xs font-semibold text-blue-700 mb-1">
                        Admin Reply{' '}
                        {selected.replied_at && `· ${new Date(selected.replied_at).toLocaleString()}`}
                      </p>
                      <p className="text-sm text-slate-800 whitespace-pre-wrap">
                        {selected.admin_reply}
                      </p>
                    </div>
                  )}
                </div>

                {/* Reply Form */}
                <form onSubmit={handleSendReply} className="space-y-3 border-t border-slate-200 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-sm font-semibold text-slate-800">
                      {selected.admin_reply ? 'Send Follow-up Reply on Telegram' : 'Reply on Telegram'}
                    </label>
                    {selected.suggestedReply && (
                      <button
                        type="button"
                        onClick={() => setReplyText(selected.suggestedReply || '')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Auto-Fill Suggested Reply</span>
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    required
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type your reply to the student (e.g., 'Uploaded! Search for CSE 5th sem TOC 2024 in the bot.')..."
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      <span>{sendingReply ? 'Sending Reply...' : 'Send Reply to Telegram'}</span>
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <EmptyState
                icon={MessageSquare}
                title="Select a message"
                description="Choose a student message on the left to view details and reply on Telegram."
              />
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Student Message?"
        description="Remove this message from the Admin Message Box?"
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
