// Unified Audio Engine for real Subsonic/Navidrome audio streaming

class AudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private volume = 0.85;
  private isMuted = false;
  private trackDuration = 180;

  private activeFallbackUrl: string | null = null;
  private triedFallback = false;
  private pendingSeekAt = 0;

  private onTimeUpdateCallback: ((time: number, duration: number) => void) | null = null;
  private onEndedCallback: (() => void) | null = null;
  private onErrorCallback: ((message: string) => void) | null = null;
  private onPlayStateChangeCallback: ((playing: boolean) => void) | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.audioEl = new Audio();
      this.audioEl.preload = 'auto';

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
        if (!this.audioEl || !this.audioEl.getAttribute('src')) return;

        const mediaError = this.audioEl.error;
        const code = mediaError?.code;

        // If raw stream codec isn't supported or failed to decode, auto-fallback to MP3 transcoding
        if (
          this.activeFallbackUrl &&
          !this.triedFallback &&
          (code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED ||
            code === MediaError.MEDIA_ERR_DECODE ||
            code === undefined)
        ) {
          this.tryFallbackStream();
          return;
        }

        const msg = this.describeMediaError(mediaError);
        console.warn('Audio stream error:', msg, mediaError);
        this.onPlayStateChangeCallback?.(false);
        this.onErrorCallback?.(msg);
      });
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
        return 'Audio decoding failed for this file format.';
      case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
        return 'Audio stream could not be loaded or format is not supported by your browser.';
      default:
        return mediaError.message || 'Unable to stream audio track from server.';
    }
  }

  private tryFallbackStream() {
    if (!this.audioEl || !this.activeFallbackUrl || this.triedFallback) return;
    this.triedFallback = true;
    const fallback = this.activeFallbackUrl;
    this.audioEl.src = fallback;
    this.audioEl.load();
    this.audioEl.play().catch((err) => {
      const msg = err instanceof Error ? err.message : 'Playback failed.';
      console.warn('Audio transcode fallback failed:', msg);
      this.onPlayStateChangeCallback?.(false);
      this.onErrorCallback?.(msg);
    });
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

  public playTrack(url: string, duration: number, startAt = 0, fallbackUrl?: string) {
    this.trackDuration = duration || 180;
    if (!this.audioEl) return;

    if (!url || !url.trim()) {
      this.onPlayStateChangeCallback?.(false);
      this.onErrorCallback?.('No stream URL available for this track. Verify your Navidrome connection.');
      return;
    }

    this.activeFallbackUrl = fallbackUrl && fallbackUrl !== url ? fallbackUrl : null;
    this.triedFallback = false;
    this.pendingSeekAt = startAt > 0 ? startAt : 0;

    this.audioEl.src = url;
    this.audioEl.volume = this.isMuted ? 0 : this.volume;
    this.audioEl.load();

    this.audioEl.play().catch((err) => {
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'AbortError') {
        // Superseded by another playTrack call
        return;
      }

      if (errName === 'NotSupportedError' && this.activeFallbackUrl && !this.triedFallback) {
        this.tryFallbackStream();
        return;
      }

      console.warn('Audio play request failed or blocked:', err);
      this.onPlayStateChangeCallback?.(false);
      if (errName === 'NotAllowedError') {
        this.onErrorCallback?.('Browser blocked playback before interaction. Click Play to start audio.');
      } else {
        this.onErrorCallback?.(err instanceof Error ? err.message : 'Playback failed.');
      }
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
    this.activeFallbackUrl = null;
    this.triedFallback = false;
    this.pendingSeekAt = 0;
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
