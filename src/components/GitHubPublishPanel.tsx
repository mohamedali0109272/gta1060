import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ExternalLink, LogOut, Upload } from 'lucide-react';
import type { Gtx1060Config } from '../types/workbench';

interface GitHubUser {
  login: string;
  avatarUrl: string;
}

interface AuthStatus {
  configured: boolean;
  connected: boolean;
  user: GitHubUser | null;
}

interface PublishResult {
  repoUrl: string;
  branch: string;
  commitSha: string;
  filesUploaded: number;
}

interface GitHubPublishPanelProps {
  config: Gtx1060Config;
}

function isSafeHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function GitHubPublishPanel({ config }: GitHubPublishPanelProps) {
  const [status, setStatus] = useState<AuthStatus>({
    configured: true,
    connected: false,
    user: null,
  });
  const [connecting, setConnecting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [repoName, setRepoName] = useState('project-kovak-gtx1060-3gb');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PublishResult | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status', { credentials: 'include' });
      if (!res.ok) return;
      const data = (await res.json()) as AuthStatus;
      setStatus(data);
    } catch {
      // Ignore transient polling failures
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(null);
        void refreshStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(
          typeof event.data.error === 'string'
            ? event.data.error
            : 'GitHub authorization failed.',
        );
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [refreshStatus, stopPolling]);

  const handleConnect = async () => {
    setError(null);
    setResult(null);
    setConnecting(true);

    try {
      const res = await fetch('/api/auth/url', { credentials: 'include' });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Could not start GitHub sign-in.');
      }

      const popup = window.open(data.url, 'oauth_popup', 'width=620,height=720');
      if (!popup) {
        setConnecting(false);
        setError('Popup blocked. Allow popups in your browser and try again.');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        await refreshStatus();
      }, 500);
    } catch (err) {
      setConnecting(false);
      setError(err instanceof Error ? err.message : 'GitHub sign-in error');
    }
  };

  const handleDisconnect = async () => {
    setError(null);
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    });
    setResult(null);
    await refreshStatus();
  };

  const handlePublish = async () => {
    setError(null);
    setResult(null);
    setPublishing(true);

    try {
      const res = await fetch('/api/github/publish', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoName: repoName.trim(),
          visibility,
          config,
        }),
      });
      const data = (await res.json()) as PublishResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to upload repository to GitHub.');
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setPublishing(false);
    }
  };

  const callbackUrl = `${window.location.origin}/auth/callback`;

  return (
    <div className="rounded-xl border border-slate-800/80 bg-[#111827]/90 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Upload GTX 1060 3GB Port to GitHub
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Creates or updates a GitHub repository with the unified patch, PowerShell installer, tuned launcher, and ported sources.
          </p>
        </div>

        {status.connected && status.user ? (
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-emerald-300">
              @{status.user.login}
            </span>
            <button
              type="button"
              onClick={handleDisconnect}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              Disconnect
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleConnect}
            disabled={connecting}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" />
            {connecting ? 'Connecting...' : 'Connect GitHub'}
          </button>
        )}
      </div>

      {!status.configured && (
        <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-200">
          GitHub OAuth secrets (<code className="font-mono">GITHUB_CLIENT_ID</code> and{' '}
          <code className="font-mono">GITHUB_CLIENT_SECRET</code>) are not yet set in AI Studio{' '}
          <strong>Settings &gt; Secrets</strong>. Register a GitHub OAuth App with callback URL{' '}
          <code className="font-mono text-amber-100">{callbackUrl}</code>, or use AI Studio&apos;s top-bar Save to GitHub export.
        </div>
      )}

      {status.connected && (
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-end">
          <label className="block sm:col-span-6">
            <span className="text-xs font-medium text-slate-300">
              Target Repository Name
            </span>
            <input
              type="text"
              value={repoName}
              onChange={(e) => setRepoName(e.target.value)}
              placeholder="project-kovak-gtx1060-3gb"
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </label>

          <label className="block sm:col-span-3">
            <span className="text-xs font-medium text-slate-300">Visibility</span>
            <select
              value={visibility}
              onChange={(e) =>
                setVisibility(e.target.value === 'private' ? 'private' : 'public')
              }
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="public">Public</option>
              <option value="private">Private</option>
            </select>
          </label>

          <div className="sm:col-span-3">
            <button
              type="button"
              onClick={handlePublish}
              disabled={publishing || !repoName.trim()}
              className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {publishing ? 'Uploading...' : 'Push Bundle to GitHub'}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {result && isSafeHttpsUrl(result.repoUrl) && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Uploaded <strong className="font-mono">{result.filesUploaded}</strong> files to{' '}
              <strong className="font-mono">{result.branch}</strong> ({result.commitSha.slice(0, 7)}).
            </span>
          </div>
          <a
            href={result.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
          >
            Open Repository
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}
    </div>
  );
}
