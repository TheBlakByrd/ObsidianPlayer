import React, { useState } from 'react';
import { Disc3, Server, ArrowRight, AlertCircle, RefreshCw } from 'lucide-react';
import { subsonicService } from '../services/subsonic';

interface LoginViewProps {
  onLoginSuccess: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const existingConfig = subsonicService.getConfig();
  const [url, setUrl] = useState(existingConfig.url || '');
  const [username, setUsername] = useState(existingConfig.username || '');
  const [password, setPassword] = useState(existingConfig.password || '');
  const [useTokenAuth, setUseTokenAuth] = useState(existingConfig.useTokenAuth ?? true);
  const [scrobbleEnabled, setScrobbleEnabled] = useState(existingConfig.scrobbleEnabled ?? true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = url.trim();
    const trimmedUser = username.trim();

    if (!trimmedUrl || !trimmedUser) {
      setError('Please enter your Navidrome server URL and username.');
      return;
    }

    setIsConnecting(true);
    setError(null);

    const result = await subsonicService.testConnection(
      trimmedUrl,
      trimmedUser,
      password,
      useTokenAuth
    );

    setIsConnecting(false);

    if (!result.success) {
      setError(result.error || 'Could not connect to Navidrome server.');
      return;
    }

    let serverName = trimmedUrl;
    try {
      serverName = new URL(
        trimmedUrl.startsWith('http://') || trimmedUrl.startsWith('https://')
          ? trimmedUrl
          : `http://${trimmedUrl}`
      ).hostname;
    } catch {
      // keep trimmedUrl fallback
    }

    subsonicService.saveConfig({
      url: trimmedUrl,
      username: trimmedUser,
      password,
      useTokenAuth,
      scrobbleEnabled,
      isConnected: true,
      serverVersion: result.version,
      serverName,
    });

    onLoginSuccess();
  };

  return (
    <div className="relative w-screen h-screen bg-black text-white flex items-center justify-center p-6 overflow-y-auto select-none">
      {/* Subtle ambient background radial */}
      <div
        className="pointer-events-none fixed inset-0 opacity-40"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, rgba(45, 55, 78, 0.35) 0%, rgba(10, 10, 14, 0.9) 55%, #000000 100%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md bg-neutral-950/90 backdrop-blur-xl border border-neutral-800/90 rounded-2xl shadow-2xl p-7 sm:p-8 space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center shadow-lg">
            <Disc3 className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Obsidian Player
            </h1>
            <p className="text-xs text-neutral-400 mt-1">
              Sign in to your Navidrome / OpenSubsonic server
            </p>
          </div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-300 mb-1.5">
              Server URL
            </label>
            <div className="relative">
              <Server className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://music.example.com or http://192.168.1.50:4533"
                autoFocus
                className="w-full bg-neutral-900 border border-neutral-800 text-white text-xs rounded-xl pl-10 pr-3.5 py-2.5 placeholder-neutral-600 focus:outline-none focus:border-neutral-600 transition-colors"
              />
            </div>
            <p className="text-[11px] text-neutral-500 mt-1.5">
              Make sure <code className="text-neutral-400 bg-neutral-900 px-1 py-0.5 rounded">ND_ENABLECORS=true</code> is enabled if hosted on a different origin.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="username"
                autoComplete="username"
                className="w-full bg-neutral-900 border border-neutral-800 text-white text-xs rounded-xl px-3.5 py-2.5 placeholder-neutral-600 focus:outline-none focus:border-neutral-600 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                className="w-full bg-neutral-900 border border-neutral-800 text-white text-xs rounded-xl px-3.5 py-2.5 placeholder-neutral-600 focus:outline-none focus:border-neutral-600 transition-colors"
              />
            </div>
          </div>

          {/* Options */}
          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useTokenAuth}
                onChange={(e) => setUseTokenAuth(e.target.checked)}
                className="rounded bg-neutral-900 border-neutral-700 text-white focus:ring-0 cursor-pointer"
              />
              <span className="text-xs text-neutral-400">
                Use OpenSubsonic MD5 Token Authentication
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={scrobbleEnabled}
                onChange={(e) => setScrobbleEnabled(e.target.checked)}
                className="rounded bg-neutral-900 border-neutral-700 text-white focus:ring-0 cursor-pointer"
              />
              <span className="text-xs text-neutral-400">
                Scrobble plays to Navidrome (ListenBrainz / Last.fm)
              </span>
            </label>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-950/30 border border-red-800/60 text-red-300 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isConnecting}
            className="w-full py-2.5 px-4 rounded-xl bg-white text-black font-semibold text-xs flex items-center justify-center gap-2 hover:bg-neutral-200 disabled:opacity-60 transition-all shadow-lg active:scale-[0.99] cursor-pointer"
          >
            {isConnecting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Connecting to Navidrome...</span>
              </>
            ) : (
              <>
                <span>Connect & Load Library</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
