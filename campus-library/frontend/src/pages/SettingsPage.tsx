import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Save, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  ChannelVerification,
  fetchSettings,
  SettingsResponse,
  updateSettings,
  verifyChannelSettings,
} from '../lib/api';
import { useToast } from '../components/Toast';

export function SettingsPage() {
  const { token, admin } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const [botRuntime, setBotRuntime] = useState<SettingsResponse['botRuntime'] | null>(null);
  const [channelId, setChannelId] = useState('');
  const [channelUsername, setChannelUsername] = useState('');
  const [autoPublish, setAutoPublish] = useState(false);
  const [welcomeMessage, setWelcomeMessage] = useState('');
  const [maxUploadMb, setMaxUploadMb] = useState('25');
  const [verification, setVerification] = useState<ChannelVerification | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchSettings(token);
      setBotRuntime(res.botRuntime);
      setChannelId(res.settings.channel_id || '');
      setChannelUsername(res.settings.channel_username || '');
      setAutoPublish(res.settings.auto_publish_on_document_publish);
      setWelcomeMessage(res.settings.welcome_message);
      setMaxUploadMb(String(res.settings.max_upload_size_mb));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load settings.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateSettings(
        {
          channel_id: channelId.trim() || null,
          channel_username: channelUsername.trim() || null,
          auto_publish_on_document_publish: autoPublish,
          welcome_message: welcomeMessage.trim(),
          max_upload_size_mb: Number(maxUploadMb) || 25,
        },
        token,
      );
      showToast('Settings saved successfully.', 'success');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyChannel = async () => {
    setVerifying(true);
    try {
      const result = await verifyChannelSettings(channelId.trim() || undefined, token);
      setVerification(result);
      if (result.reachable && result.isBotAdmin && result.canPostMessages) {
        if (!channelUsername && result.username) {
          setChannelUsername(`@${result.username}`);
        }
        showToast(`Verified "${result.title || result.channelInput}" successfully!`, 'success');
      } else {
        showToast(result.error || 'Channel verification failed.', 'error');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verification error.', 'error');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Settings</h2>
        <p className="mt-1 text-sm text-slate-600">
          Configure Telegram public channel publishing, student bot welcome text, and upload limits.
        </p>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-white border border-slate-200" />
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {/* Bot Runtime Summary */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
            <h3 className="text-base font-semibold text-slate-900">Telegram Bot Status</h3>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  botRuntime?.running
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    botRuntime?.running ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {botRuntime?.running
                  ? `Connected as @${botRuntime.username} (${botRuntime.mode})`
                  : 'Bot Offline'}
              </span>
              <span className="text-xs text-slate-500">
                Bot token and server secrets are stored securely on the backend and never exposed to the browser.
              </span>
            </div>
          </div>

          {/* Public Channel Configuration */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Telegram Public Channel
                </h3>
                <p className="text-xs text-slate-500">
                  Add your channel @username (e.g. @campusnit) or numeric ID (-100...) and verify bot admin rights.
                </p>
              </div>
              <button
                type="button"
                onClick={handleVerifyChannel}
                disabled={verifying}
                className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4 text-blue-600" />
                <span>{verifying ? 'Verifying...' : 'Verify Bot Permissions'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Channel ID or @Username
                </label>
                <input
                  type="text"
                  value={channelId}
                  onChange={(e) => setChannelId(e.target.value)}
                  placeholder="@campusnit or -100..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Public Channel Handle
                </label>
                <input
                  type="text"
                  value={channelUsername}
                  onChange={(e) => setChannelUsername(e.target.value)}
                  placeholder="@campusnit"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            {verification && (
              <div
                className={`rounded-xl border p-3 text-xs ${
                  verification.reachable && verification.isBotAdmin && verification.canPostMessages
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {verification.reachable && verification.isBotAdmin && verification.canPostMessages ? (
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Verified <strong>{verification.title}</strong> (ID:{' '}
                      <code className="font-mono">{verification.chatId}</code>) — Bot is
                      administrator with Post Messages enabled.
                    </span>
                  </div>
                ) : (
                  <span>{verification.error || 'Bot lacks administrator post permissions.'}</span>
                )}
              </div>
            )}

            <label className="flex items-center gap-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={autoPublish}
                onChange={(e) => setAutoPublish(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>
                Automatically post PDFs to the Telegram channel when a document is published
              </span>
            </label>
          </div>

          {/* Bot Welcome & Upload Policy */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <h3 className="text-base font-semibold text-slate-900">Bot &amp; Upload Policy</h3>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Bot Welcome Message (<code className="font-mono">/start</code>)
              </label>
              <textarea
                rows={4}
                required
                value={welcomeMessage}
                onChange={(e) => setWelcomeMessage(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="max-w-xs">
              <label className="block text-sm font-medium text-slate-700">
                Max PDF Upload Size (MB, 1–50)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                required
                value={maxUploadMb}
                onChange={(e) => setMaxUploadMb(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Signed in as <strong>{admin?.email}</strong> ({admin?.role})
            </p>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
