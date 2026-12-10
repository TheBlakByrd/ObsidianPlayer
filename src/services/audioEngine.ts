// Unified Audio Engine for real Subsonic/Navidrome audio streaming

class AudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private volume = 0.85;
  private isMuted = false;
  private trackDuration = 180;

  private pendingSeekAt = 0;
  private playSessionId = 0;
  private activeUrl = '';
  private activeBlobUrl: string | null = null;
  private triedNoCorsRetry = false;
  private triedBlobRecovery = false;
  private isRecovering = false;

  private onTimeUpdateCallback: ((time: number, duration: number) => void) | null = null;
  private onEndedCallback: (() => void) | null = null;
  private onErrorCallback: ((message: string) => void) | null = null;
  private onPlayStateChangeCallback: ((playing: boolean) => void) | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.audioEl = new Audio();
      this.audioEl.preload = 'auto';
      this.audioEl.crossOrigin = 'anonymous';

      this.audioEl.addEventListener('loadedmetadata', () => {
        if (this.audioEl && this.pendingSeekAt > 0) {
          try {
            this.audioEl.currentTime = this.pendingSeekAt;
          } catch {
            // ignore seek error before seekable
          }
          this.pendingSeekAt = 0;
        }
      });

      this.audioEl.addEventListener('timeupdate', () => {
        if (this.audioEl) {
          const cur = this.audioEl.currentTime;
          const dur =
            Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0
              ? this.audioEl.duration
              : this.trackDuration;
          this.onTimeUpdateCallback?.(cur, dur);
        }
      });

      this.audioEl.addEventListener('playing', () => {
        this.onPlayStateChangeCallback?.(true);
      });

      this.audioEl.addEventListener('pause', () => {
        if (this.audioEl && !this.audioEl.ended) {
          this.onPlayStateChangeCallback?.(false);
        }
      });

      this.audioEl.addEventListener('ended', () => {
        this.onEndedCallback?.();
      });

      this.audioEl.addEventListener('error', () => {
        const currentSrc = this.audioEl?.getAttribute('src') || '';
        if (!currentSrc || this.isRecovering) return;

        const mediaError = this.audioEl?.error || null;
        this.handleStreamFailure(this.activeUrl || currentSrc, this.playSessionId, this.describeMediaError(mediaError));
      });
    }
  }

  private revokeBlobUrl() {
    if (this.activeBlobUrl) {
      URL.revokeObjectURL(this.activeBlobUrl);
      this.activeBlobUrl = null;
    }
  }

  private maskUrlForLog(rawUrl: string): string {
    try {
      const u = new URL(rawUrl);
      return `${u.origin}${u.pathname}?id=${u.searchParams.get('id') || ''}`;
    } catch {
      return rawUrl.slice(0, 60);
    }
  }

  private describeMediaError(mediaError: MediaError | null): string {
    if (!mediaError) {
      return 'Unable to stream audio track from server.';
    }

    const src = this.audioEl?.src || '';
    if (
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      src.startsWith('http://')
    ) {
      return 'Blocked mixed-content HTTP audio stream on an HTTPS page. Use an HTTPS Navidrome URL or access Obsidian over HTTP.';
    }

    switch (mediaError.code) {
      case MediaError.MEDIA_ERR_ABORTED:
        return 'Audio playback was aborted.';
      case MediaError.MEDIA_ERR_NETWORK:
        return 'Network error while streaming audio from Navidrome.';
      case MediaError.MEDIA_ERR_DECODE:
        return 'Audio decoding failed for this file.';
      case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
        return 'Failed to load because no supported source was found.';
      default:
        return mediaError.message || 'Unable to stream audio track from server.';
    }
  }

  private handleStreamFailure(url: string, sessionId: number, fallbackMessage: string) {
    if (!this.audioEl || sessionId !== this.playSessionId || this.isRecovering) return;

    // Step 1: If crossOrigin='anonymous' failed, retry direct audio without crossOrigin attribute
    if (!this.triedNoCorsRetry && url.startsWith('http')) {
      this.triedNoCorsRetry = true;
      this.audioEl.removeAttribute('crossorigin');
      this.audioEl.src = url;
      this.audioEl.volume = this.isMuted ? 0 : this.volume;
      this.audioEl.play().catch((err) => {
        if (sessionId !== this.playSessionId) return;
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'AbortError') return;
        this.recoverOrDiagnose(url, sessionId, err instanceof Error ? err.message : fallbackMessage);
      });
      return;
    }

    // Step 2: Diagnose via fetch() and attempt Blob playback if server serves valid audio
    if (!this.triedBlobRecovery && url.startsWith('http')) {
      this.recoverOrDiagnose(url, sessionId, fallbackMessage);
      return;
    }

    this.onPlayStateChangeCallback?.(false);
    this.onErrorCallback?.(`${fallbackMessage} (${this.maskUrlForLog(url)})`);
  }

  private async recoverOrDiagnose(url: string, sessionId: number, fallbackMessage: string) {
    if (!this.audioEl || this.triedBlobRecovery || !url.startsWith('http')) {
      this.onPlayStateChangeCallback?.(false);
      this.onErrorCallback?.(`${fallbackMessage} (${this.maskUrlForLog(url)})`);
      return;
    }

    this.triedBlobRecovery = true;
    this.isRecovering = true;

    try {
      const res = await fetch(url);
      if (sessionId !== this.playSessionId) return;

      const contentType = (res.headers.get('content-type') || '').toLowerCase();

      if (!res.ok) {
        this.isRecovering = false;
        this.onPlayStateChangeCallback?.(false);
        this.onErrorCallback?.(
          `Navidrome stream returned HTTP ${res.status} (${res.statusText || 'Error'}) at ${this.maskUrlForLog(url)}`
        );
        return;
      }

      if (contentType.includes('json')) {
        try {
          const json = await res.json();
          const subErr = json?.['subsonic-response']?.error?.message;
          this.isRecovering = false;
          this.onPlayStateChangeCallback?.(false);
          this.onErrorCallback?.(subErr ? `Navidrome error: ${subErr}` : fallbackMessage);
          return;
        } catch {
          // fall through
        }
      }

      if (contentType.includes('xml') || contentType.includes('text/plain')) {
        try {
          const text = await res.text();
          const match = text.match(/message="([^"]+)"/);
          this.isRecovering = false;
          this.onPlayStateChangeCallback?.(false);
          this.onErrorCallback?.(match ? `Navidrome error: ${match[1]}` : fallbackMessage);
          return;
        } catch {
          // fall through
        }
      }

      if (contentType.includes('html')) {
        this.isRecovering = false;
        this.onPlayStateChangeCallback?.(false);
        this.onErrorCallback?.(
          'Server returned an HTML page instead of audio (check your Server URL or reverse proxy login).'
        );
        return;
      }

      const blob = await res.blob();
      if (sessionId !== this.playSessionId) return;

      if (blob.size === 0) {
        this.isRecovering = false;
        this.onPlayStateChangeCallback?.(false);
        this.onErrorCallback?.(`Navidrome returned an empty audio response (${this.maskUrlForLog(url)}).`);
        return;
      }

      // Check leading bytes in case server mislabeled JSON/XML/HTML as octet-stream
      const headText = await blob.slice(0, 200).text();
      const trimmedHead = headText.trim();
      if (trimmedHead.startsWith('{') && trimmedHead.includes('subsonic-response')) {
        try {
          const fullJson = JSON.parse(await blob.text());
          const subErr = fullJson?.['subsonic-response']?.error?.message;
          this.isRecovering = false;
          this.onPlayStateChangeCallback?.(false);
          this.onErrorCallback?.(subErr ? `Navidrome error: ${subErr}` : fallbackMessage);
          return;
        } catch {
          // ignore
        }
      } else if (trimmedHead.startsWith('<subsonic-response')) {
        const match = trimmedHead.match(/message="([^"]+)"/);
        this.isRecovering = false;
        this.onPlayStateChangeCallback?.(false);
        this.onErrorCallback?.(match ? `Navidrome error: ${match[1]}` : fallbackMessage);
        return;
      } else if (trimmedHead.toLowerCase().startsWith('<!doctype html') || trimmedHead.toLowerCase().startsWith('<html')) {
        this.isRecovering = false;
        this.onPlayStateChangeCallback?.(false);
        this.onErrorCallback?.('Server returned an HTML page instead of audio.');
        return;
      }

      this.revokeBlobUrl();
      const blobUrl = URL.createObjectURL(blob);
      this.activeBlobUrl = blobUrl;

      this.isRecovering = false;
      this.audioEl.removeAttribute('crossorigin');
      this.audioEl.src = blobUrl;
      this.audioEl.volume = this.isMuted ? 0 : this.volume;
      await this.audioEl.play().catch((playErr) => {
        if (sessionId !== this.playSessionId) return;
        const msg = playErr instanceof Error ? playErr.message : fallbackMessage;
        this.onPlayStateChangeCallback?.(false);
        this.onErrorCallback?.(
          `${msg} [HTTP ${res.status}, type: ${contentType || blob.type || 'unknown'}, size: ${blob.size}B]`
        );
      });
    } catch (err) {
      if (sessionId !== this.playSessionId) return;
      this.isRecovering = false;
      this.onPlayStateChangeCallback?.(false);

      if (
        typeof window !== 'undefined' &&
        window.location.protocol === 'https:' &&
        url.startsWith('http://')
      ) {
        this.onErrorCallback?.(
          'Mixed-content error: cannot stream an HTTP Navidrome server from an HTTPS browser session.'
        );
        return;
      }

      const detail = err instanceof Error ? err.message : fallbackMessage;
      this.onErrorCallback?.(`${detail || fallbackMessage} (${this.maskUrlForLog(url)})`);
    }
  }

  public setCallbacks(
    onTimeUpdate: (time: number, duration: number) => void,
    onEnded: () => void,
    onError?: (message: string) => void,
    onPlayStateChange?: (playing: boolean) => void
  ) {
    this.onTimeUpdateCallback = onTimeUpdate;
    this.onEndedCallback = onEnded;
    this.onErrorCallback = onError || null;
    this.onPlayStateChangeCallback = onPlayStateChange || null;
  }

  public setVolume(val: number) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.audioEl) {
      this.audioEl.volume = this.isMuted ? 0 : this.volume;
    }
  }

  public setMute(muted: boolean) {
    this.isMuted = muted;
    this.setVolume(this.volume);
  }

  public playTrack(url: string, duration: number, startAt = 0) {
    this.trackDuration = duration || 180;
    if (!this.audioEl) return;

    if (!url || !url.trim()) {
      this.onPlayStateChangeCallback?.(false);
      this.onErrorCallback?.('No stream URL available for this track. Verify your Navidrome connection.');
      return;
    }

    const sessionId = ++this.playSessionId;
    this.activeUrl = url;
    this.triedNoCorsRetry = false;
    this.triedBlobRecovery = false;
    this.isRecovering = false;
    this.revokeBlobUrl();
    this.pendingSeekAt = startAt > 0 ? startAt : 0;

    this.audioEl.crossOrigin = 'anonymous';
    this.audioEl.src = url;
    this.audioEl.volume = this.isMuted ? 0 : this.volume;

    this.audioEl.play().catch((err) => {
      if (sessionId !== this.playSessionId) return;

      const errName = err instanceof Error ? err.name : '';
      const errMsg = err instanceof Error ? err.message : 'Playback failed.';

      if (errName === 'AbortError') {
        return;
      }

      if (errName === 'NotAllowedError') {
        this.onPlayStateChangeCallback?.(false);
        this.onErrorCallback?.('Browser blocked playback before interaction. Click Play to start audio.');
        return;
      }

      this.handleStreamFailure(url, sessionId, errMsg);
    });
  }

  public pause() {
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  public resume() {
    if (this.audioEl && this.audioEl.getAttribute('src')) {
      this.audioEl.play().catch((err) => {
        console.warn('Audio resume failed:', err);
        this.onPlayStateChangeCallback?.(false);
        this.onErrorCallback?.(err instanceof Error ? err.message : 'Playback failed.');
      });
    }
  }

  public seek(seconds: number) {
    if (this.audioEl) {
      const clamped = Math.max(0, Math.min(seconds, this.trackDuration));
      try {
        this.audioEl.currentTime = clamped;
      } catch {
        this.pendingSeekAt = clamped;
      }
      this.onTimeUpdateCallback?.(clamped, this.trackDuration);
    }
  }

  public stop() {
    this.playSessionId++;
    this.activeUrl = '';
    this.triedNoCorsRetry = false;
    this.triedBlobRecovery = false;
    this.isRecovering = false;
    this.pendingSeekAt = 0;
    this.revokeBlobUrl();
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.removeAttribute('src');
      this.audioEl.load();
    }
  }

  public destroy() {
    this.stop();
  }
}

export const audioEngine = new AudioEngine();
