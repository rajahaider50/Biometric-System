import { useState, type FormEvent } from 'react';
import { CheckCircle2, Globe, Server, Wifi, X } from 'lucide-react';
import { apiClient, getSavedServerBaseUrl, saveServerBaseUrl, type HealthResponse } from '../lib/apiClient.ts';

interface ServerSettingsModalProps {
  onClose: () => void;
  onUpdated: (url: string) => void;
}

export function ServerSettingsModal({ onClose, onUpdated }: ServerSettingsModalProps) {
  const [urlInput, setUrlInput] = useState(getSavedServerBaseUrl());
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  async function handleTest(targetUrl: string) {
    setError(null);
    setTesting(true);
    try {
      const res = await apiClient.health(targetUrl);
      setHealth(res);
    } catch (err) {
      setHealth(null);
      setError(err instanceof Error ? err.message : 'Unable to reach backend server.');
    } finally {
      setTesting(false);
    }
  }

  function handleSave(e: FormEvent) {
    e.preventDefault();
    const saved = saveServerBaseUrl(urlInput);
    onUpdated(saved);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2E3A]/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="server-settings-title"
    >
      <div className="w-full max-w-lg bv-card p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E6F6F8] flex items-center justify-center">
              <Server className="w-5 h-5 text-[#0E5A6E]" />
            </div>
            <h3 id="server-settings-title" className="text-lg font-bold text-[#0B2E3A]">
              Backend Server Link Settings
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close server settings"
            className="p-2 rounded-xl text-[#5B7280] hover:bg-[#F2F6F8]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#5B7280] leading-relaxed">
          Leave blank to use the built-in server on this host, or paste your Termux LAN URL (e.g.{' '}
          <span className="font-mono-num text-[#0B2E3A]">http://192.168.1.15:3000</span>) or Railway URL.
        </p>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="server-url-input" className="block text-xs font-semibold text-[#0B2E3A]">
              Server Base URL
            </label>
            <div className="flex gap-2">
              <div className="bv-field-shell flex-1">
                <Globe className="w-4 h-4 text-[#5B7280] shrink-0" />
                <input
                  id="server-url-input"
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="http://192.168.1.15:3000 (blank = default)"
                  className="w-full bg-transparent text-sm text-[#0B2E3A] placeholder:text-[#8FA1AB] focus:outline-none font-mono-num"
                />
              </div>
              <button
                type="button"
                onClick={() => handleTest(urlInput)}
                disabled={testing}
                className="px-4 h-12 rounded-xl border border-[#DBE4EA] bg-[#F7FAFC] hover:bg-[#E6F6F8] text-xs font-semibold text-[#0E5A6E] whitespace-nowrap"
              >
                {testing ? 'Testing...' : 'Test Link'}
              </button>
            </div>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#FDF0F0] border border-[#D93F3F]/30 text-xs text-[#D93F3F]">
              {error}
            </div>
          )}

          {health && (
            <div className="p-3.5 rounded-xl bg-[#E8F8F0] border border-[#1E9E6A]/30 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1E9E6A]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Connected: {health.service} ({health.mode})</span>
              </div>
              <div className="text-[11px] text-[#0B2E3A] space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <Wifi className="w-3.5 h-3.5 text-[#0E5A6E]" />
                  <span>Active Server Links for Android / Desktop App:</span>
                </div>
                {health.lanUrls.map((u) => (
                  <div key={u} className="font-mono-num text-[#0E5A6E]">
                    {u}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => {
                setUrlInput('');
                handleTest('');
              }}
              className="text-xs font-semibold text-[#5B7280] hover:text-[#0B2E3A]"
            >
              Reset to Default
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 h-11 rounded-xl border border-[#DBE4EA] text-xs font-semibold text-[#5B7280] hover:bg-[#F2F6F8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 h-11 rounded-xl bg-[#0E5A6E] hover:bg-[#0B4757] text-white text-xs font-semibold"
              >
                Save Server Link
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
