// Unified Audio Engine for real Subsonic/Navidrome audio streaming

class AudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private volume = 0.85;
  private isMuted = false;
  private trackDuration = 180;

  private onTimeUpdateCallback: ((time: number, duration: number) => void) | null = null;
  private onEndedCallback: (() => void) | null = null;
  private onErrorCallback: ((message: string) => void) | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.audioEl = new Audio();
      this.audioEl.preload = 'auto';

      this.audioEl.addEventListener('timeupdate', () => {
        if (this.audioEl) {
          const cur = this.audioEl.currentTime;
          const dur = Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0
            ? this.audioEl.duration
            : this.trackDuration;
          this.onTimeUpdateCallback?.(cur, dur);
        }
      });

      this.audioEl.addEventListener('ended', () => {
        this.onEndedCallback?.();
      });

      this.audioEl.addEventListener('error', () => {
        if (this.audioEl?.src) {
          const mediaError = this.audioEl.error;
          const msg = mediaError?.message || 'Unable to stream audio track from server.';
          console.warn('Audio stream error:', msg);
          this.onErrorCallback?.(msg);
        }
      });
    }
  }

  public setCallbacks(
    onTimeUpdate: (time: number, duration: number) => void,
    onEnded: () => void,
    onError?: (message: string) => void
  ) {
    this.onTimeUpdateCallback = onTimeUpdate;
    this.onEndedCallback = onEnded;
    this.onErrorCallback = onError || null;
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
    if (!this.audioEl || !url) return;

    this.audioEl.src = url;
    this.audioEl.currentTime = startAt;
    this.audioEl.volume = this.isMuted ? 0 : this.volume;
    this.audioEl.play().catch((err) => {
      console.warn('Audio play request failed or blocked:', err);
      this.onErrorCallback?.(err instanceof Error ? err.message : 'Playback failed.');
    });
  }

  public pause() {
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  public resume() {
    if (this.audioEl && this.audioEl.src) {
      this.audioEl.play().catch((err) => {
        console.warn('Audio resume failed:', err);
        this.onErrorCallback?.(err instanceof Error ? err.message : 'Playback failed.');
      });
    }
  }

  public seek(seconds: number) {
    if (this.audioEl) {
      const clamped = Math.max(0, Math.min(seconds, this.trackDuration));
      this.audioEl.currentTime = clamped;
      this.onTimeUpdateCallback?.(clamped, this.trackDuration);
    }
  }

  public stop() {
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
