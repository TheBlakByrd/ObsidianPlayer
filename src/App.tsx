import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AlertCircle, X, RotateCcw } from 'lucide-react';
import { Artist, Album, Track, Genre, RepeatMode, MusicFolder } from './types/music';
import { subsonicService } from './services/subsonic';
import { audioEngine } from './services/audioEngine';
import { LibraryView } from './components/LibraryView';
import { NowPlayingView } from './components/NowPlayingView';
import { ArtistProfileView } from './components/ArtistProfileView';
import { AlbumProfileView } from './components/AlbumProfileView';
import { GenreDetailView } from './components/GenreDetailView';
import { MiniPlayer } from './components/MiniPlayer';
import { QueueDrawer } from './components/QueueDrawer';
import { ServerSettingsModal } from './components/ServerSettingsModal';
import { DockerGuideModal } from './components/DockerGuideModal';
import { LoginView } from './components/LoginView';

type AppView = 'library' | 'artist' | 'album' | 'genre';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() =>
    subsonicService.isConnectedToServer()
  );
  // Navigation State
  const initialAlbumParam =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('album')
      : null;

  const [currentView, setCurrentView] = useState<AppView>(initialAlbumParam ? 'album' : 'library');
  const [selectedArtistId, setSelectedArtistId] = useState<string | null>(null);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(initialAlbumParam);
  const [selectedGenreName, setSelectedGenreName] = useState<string | null>(null);
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isServerSettingsOpen, setIsServerSettingsOpen] = useState(false);
  const [isDockerGuideOpen, setIsDockerGuideOpen] = useState(false);

  // Library Data State
  const [artists, setArtists] = useState<Artist[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [songs, setSongs] = useState<Track[]>([]);
  const [serverConfig, setServerConfig] = useState(subsonicService.getConfig());
  const [musicFolders, setMusicFolders] = useState<MusicFolder[]>([{ id: 'all', name: 'All Libraries' }]);
  const [selectedMusicFolderId, setSelectedMusicFolderId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        return localStorage.getItem('obsidian_selected_folder_id') || 'all';
      } catch {
        // ignore
      }
    }
    return 'all';
  });

  // Detailed selected objects
  const [activeArtistObj, setActiveArtistObj] = useState<Artist | null>(null);
  const [activeAlbumObj, setActiveAlbumObj] = useState<Album | null>(null);

  // Playback & Queue State
  const [queue, setQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolume] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isShuffle, setIsShuffle] = useState<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('all');
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const currentTrack: Track | null = queue[currentIndex] || null;

  // Scrobble session tracker (ListenBrainz / Last.fm via Navidrome scrobble.view)
  const scrobbleTrackerRef = useRef<{
    trackId: string;
    startedAtMs: number;
    lastTime: number;
    lastWallMs: number;
    lastNowPlayingAtMs: number;
    accumulatedSec: number;
    isPaused: boolean;
    scrobbled: boolean;
  } | null>(null);

  const beginScrobbleSession = useCallback((track: Track) => {
    const now = Date.now();
    scrobbleTrackerRef.current = {
      trackId: track.id,
      startedAtMs: now,
      lastTime: 0,
      lastWallMs: now,
      lastNowPlayingAtMs: now,
      accumulatedSec: 0,
      isPaused: false,
      scrobbled: false,
    };
    // Send Subsonic "Now Playing" notification (submission=false)
    subsonicService.scrobble(track.id, false);
  }, []);

  const startPlayingTrack = useCallback(
    (track: Track) => {
      setPlaybackError(null);
      beginScrobbleSession(track);
      const streamUrl = subsonicService.getStreamUrl(track.id) || track.audioUrl;
      audioEngine.playTrack(streamUrl, track.duration, 0);
      setIsPlaying(true);
    },
    [beginScrobbleSession]
  );

  // Load Library Data
  const loadLibrary = useCallback(async (folderIdToLoad?: string) => {
    if (!subsonicService.isConnectedToServer()) {
      return;
    }

    const activeFolderId = folderIdToLoad !== undefined ? folderIdToLoad : selectedMusicFolderId;

    const [fetchedFolders, fetchedAlbums, fetchedArtists, fetchedGenres, fetchedSongs] =
      await Promise.all([
        subsonicService.getMusicFolders(),
        subsonicService.getAllAlbums(activeFolderId),
        subsonicService.getArtists(activeFolderId),
        subsonicService.getGenres(activeFolderId),
        subsonicService.getAllSongs(activeFolderId),
      ]);

    // Enrich artists with fallback album artwork collected during getAllAlbums
    const enrichedArtists = fetchedArtists.map((artist) => {
      if (artist.fallbackCoverArt && artist.coverArt) return artist;
      const fallback = subsonicService.getFallbackCoverForArtist(artist.id, artist.name);
      if (!fallback) return artist;
      return {
        ...artist,
        coverArt: artist.coverArt || fallback,
        fallbackCoverArt: artist.fallbackCoverArt || (fallback !== artist.coverArt ? fallback : undefined),
      };
    });

    setMusicFolders(fetchedFolders);
    setAlbums(fetchedAlbums);
    setArtists(enrichedArtists);
    setGenres(fetchedGenres);
    setSongs(fetchedSongs);
    setServerConfig(subsonicService.getConfig());
  }, [selectedMusicFolderId]);

  const handleLoginSuccess = useCallback(() => {
    setIsAuthenticated(true);
    setServerConfig(subsonicService.getConfig());
  }, []);

  const handleLogout = useCallback(() => {
    audioEngine.stop();
    scrobbleTrackerRef.current = null;
    setQueue([]);
    setCurrentIndex(-1);
    setIsPlaying(false);
    setPlaybackError(null);
    setIsNowPlayingOpen(false);
    setIsQueueOpen(false);
    setArtists([]);
    setAlbums([]);
    setGenres([]);
    setSongs([]);
    setMusicFolders([{ id: 'all', name: 'All Libraries' }]);
    setActiveArtistObj(null);
    setActiveAlbumObj(null);
    setSelectedArtistId(null);
    setSelectedAlbumId(null);
    setSelectedGenreName(null);
    setCurrentView('library');
    setServerConfig(subsonicService.getConfig());
    setIsAuthenticated(false);
  }, []);

  const handleSelectMusicFolder = (folderId: string) => {
    setSelectedMusicFolderId(folderId);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('obsidian_selected_folder_id', folderId);
      } catch {
        // ignore
      }
    }
    loadLibrary(folderId);
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadLibrary();
    }
  }, [isAuthenticated, loadLibrary]);

  // Handle selected artist change
  useEffect(() => {
    if (isAuthenticated && selectedArtistId) {
      subsonicService.getArtist(selectedArtistId).then((art) => {
        setActiveArtistObj(art);
      });
    } else {
      setActiveArtistObj(null);
    }
  }, [isAuthenticated, selectedArtistId]);

  // Handle selected album change
  useEffect(() => {
    if (isAuthenticated && selectedAlbumId) {
      subsonicService.getAlbum(selectedAlbumId).then((alb) => {
        setActiveAlbumObj(alb);
      });
    } else {
      setActiveAlbumObj(null);
    }
  }, [isAuthenticated, selectedAlbumId]);

  // Audio Engine Callbacks
  const handleTrackEnded = useCallback(() => {
    // Reconcile any final unrecorded playback delta (e.g. background tab throttling) and submit scrobble
    const tracker = scrobbleTrackerRef.current;
    if (tracker && !tracker.scrobbled && currentTrack && tracker.trackId === currentTrack.id) {
      const effectiveDur = duration > 0 ? duration : currentTrack.duration || 0;
      const nowMs = Date.now();
      const wallElapsedSec = tracker.isPaused ? 0 : Math.max(0, (nowMs - tracker.lastWallMs) / 1000);
      const remainingToEnd = Math.max(0, effectiveDur - tracker.lastTime);
      if (remainingToEnd > 0 && remainingToEnd <= wallElapsedSec + 2.5) {
        tracker.accumulatedSec += remainingToEnd;
      }

      const threshold = Math.min(effectiveDur * 0.5, 240);
      if (effectiveDur > 0 && tracker.accumulatedSec >= threshold && (effectiveDur >= 30 || tracker.accumulatedSec >= Math.min(effectiveDur * 0.5, 10))) {
        tracker.scrobbled = true;
        subsonicService.scrobble(tracker.trackId, true, tracker.startedAtMs);
      }
    }

    if (repeatMode === 'one' && currentTrack) {
      audioEngine.seek(0);
      startPlayingTrack(currentTrack);
      return;
    }

    if (queue.length === 0) return;

    if (isShuffle) {
      const nextIdx = Math.floor(Math.random() * queue.length);
      setCurrentIndex(nextIdx);
      const nextTrack = queue[nextIdx];
      startPlayingTrack(nextTrack);
      return;
    }

    if (currentIndex < queue.length - 1) {
      const nextIdx = currentIndex + 1;
      const nextTrack = queue[nextIdx];
      if ((!nextTrack.coverArt || nextTrack.coverArt === '') && currentTrack?.coverArt && nextTrack.albumId === currentTrack.albumId) {
        nextTrack.coverArt = currentTrack.coverArt;
      }
      setCurrentIndex(nextIdx);
      startPlayingTrack(nextTrack);
    } else if (repeatMode === 'all') {
      setCurrentIndex(0);
      const nextTrack = queue[0];
      startPlayingTrack(nextTrack);
    } else {
      setIsPlaying(false);
    }
  }, [queue, currentIndex, repeatMode, isShuffle, currentTrack, duration, startPlayingTrack]);

  useEffect(() => {
    audioEngine.setCallbacks(
      (time, dur) => {
        setCurrentTime(time);
        setDuration(dur);

        const tracker = scrobbleTrackerRef.current;
        if (tracker && currentTrack && tracker.trackId === currentTrack.id) {
          const nowMs = Date.now();
          const wallDeltaSec = tracker.isPaused ? 0 : Math.max(0, (nowMs - tracker.lastWallMs) / 1000);
          const audioDelta = time - tracker.lastTime;

          // Count elapsed audio time even when background tabs throttle timeupdate (>3s),
          // while still rejecting manual forward seeks that exceed real elapsed wall time.
          if (audioDelta > 0 && audioDelta <= Math.max(3, wallDeltaSec + 2)) {
            tracker.accumulatedSec += audioDelta;
          }
          tracker.lastTime = time;
          tracker.lastWallMs = nowMs;

          // Keep Navidrome / ListenBrainz "Listening Now" alive with a 30s Now Playing heartbeat
          if (!tracker.isPaused && nowMs - tracker.lastNowPlayingAtMs >= 30000) {
            tracker.lastNowPlayingAtMs = nowMs;
            subsonicService.scrobble(tracker.trackId, false);
          }

          // Standard ListenBrainz / Last.fm rule: scrobble after 50% of duration or 4 minutes (240s)
          const effectiveDur = dur > 0 ? dur : currentTrack.duration;
          if (!tracker.scrobbled && effectiveDur >= 30) {
            const threshold = Math.min(effectiveDur * 0.5, 240);
            if (tracker.accumulatedSec >= threshold) {
              tracker.scrobbled = true;
              subsonicService.scrobble(tracker.trackId, true, tracker.startedAtMs);
            }
          }
        }
      },
      () => {
        handleTrackEnded();
      },
      (errorMsg) => {
        setPlaybackError(errorMsg);
        setIsPlaying(false);
        scrobbleTrackerRef.current = null;
      },
      (playing) => {
        setIsPlaying(playing);
        const tracker = scrobbleTrackerRef.current;
        if (tracker) {
          const nowMs = Date.now();
          const wasPaused = tracker.isPaused;
          tracker.isPaused = !playing;
          tracker.lastWallMs = nowMs;

          // Refresh Now Playing when audio starts or resumes from pause
          if (playing && (wasPaused || nowMs - tracker.lastNowPlayingAtMs >= 3000)) {
            tracker.lastNowPlayingAtMs = nowMs;
            subsonicService.scrobble(tracker.trackId, false);
          }
        }
      }
    );
  }, [handleTrackEnded, currentTrack]);

  // Playback Control Handlers
  const handlePlayPause = () => {
    if (!currentTrack) return;
    if (isPlaying) {
      audioEngine.pause();
      setIsPlaying(false);
    } else {
      audioEngine.resume();
      setIsPlaying(true);
    }
  };

  const handlePrevious = () => {
    if (currentTime > 4) {
      audioEngine.seek(0);
      setCurrentTime(0);
      if (scrobbleTrackerRef.current) {
        scrobbleTrackerRef.current.lastTime = 0;
        scrobbleTrackerRef.current.lastWallMs = Date.now();
      }
      return;
    }

    if (queue.length === 0) return;

    if (currentIndex > 0) {
      const prevIdx = currentIndex - 1;
      const prevTrack = queue[prevIdx];
      if ((!prevTrack.coverArt || prevTrack.coverArt === '') && currentTrack?.coverArt && prevTrack.albumId === currentTrack.albumId) {
        prevTrack.coverArt = currentTrack.coverArt;
      }
      setCurrentIndex(prevIdx);
      startPlayingTrack(prevTrack);
    } else if (repeatMode === 'all') {
      const lastIdx = queue.length - 1;
      const lastTrack = queue[lastIdx];
      setCurrentIndex(lastIdx);
      startPlayingTrack(lastTrack);
    }
  };

  const handleNext = () => {
    if (queue.length === 0) return;

    if (isShuffle) {
      const nextIdx = Math.floor(Math.random() * queue.length);
      const nextTrack = queue[nextIdx];
      setCurrentIndex(nextIdx);
      startPlayingTrack(nextTrack);
      return;
    }

    if (currentIndex < queue.length - 1) {
      const nextIdx = currentIndex + 1;
      const nextTrack = queue[nextIdx];
      if ((!nextTrack.coverArt || nextTrack.coverArt === '') && currentTrack?.coverArt && nextTrack.albumId === currentTrack.albumId) {
        nextTrack.coverArt = currentTrack.coverArt;
      }
      setCurrentIndex(nextIdx);
      startPlayingTrack(nextTrack);
    } else if (repeatMode === 'all') {
      setCurrentIndex(0);
      const nextTrack = queue[0];
      startPlayingTrack(nextTrack);
    }
  };

  const handleSeek = (newTime: number) => {
    audioEngine.seek(newTime);
    setCurrentTime(newTime);
    if (scrobbleTrackerRef.current) {
      scrobbleTrackerRef.current.lastTime = newTime;
      scrobbleTrackerRef.current.lastWallMs = Date.now();
    }
  };

  const handleVolumeChange = (newVol: number) => {
    setVolume(newVol);
    if (isMuted && newVol > 0) setIsMuted(false);
    audioEngine.setVolume(newVol);
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    audioEngine.setMute(nextMuted);
  };

  const handleToggleShuffle = () => {
    setIsShuffle(!isShuffle);
  };

  const handleToggleRepeat = () => {
    const modes: RepeatMode[] = ['off', 'all', 'one'];
    const nextIdx = (modes.indexOf(repeatMode) + 1) % modes.length;
    setRepeatMode(modes[nextIdx]);
  };

  // Ensure every track in the list has valid coverArt (inheriting from album or sibling)
  const sanitizeTracks = (tracks: Track[]): Track[] => {
    return tracks.map((t) => {
      let finalCover = t.coverArt;
      if (!finalCover || finalCover.trim() === '') {
        const siblingWithCover = tracks.find((s) => s.albumId === t.albumId && s.coverArt);
        finalCover = siblingWithCover?.coverArt || subsonicService.getCoverArtForAlbum(t.albumId, t.album) || '';
      }
      return {
        ...t,
        coverArt: finalCover,
      };
    });
  };

  // Queue actions
  const playTrackDirectly = (track: Track) => {
    // Ensure track has coverArt
    if (!track.coverArt || track.coverArt === '') {
      track.coverArt = subsonicService.getCoverArtForAlbum(track.albumId, track.album);
    }

    const existingIdx = queue.findIndex((t) => t.id === track.id);
    if (existingIdx !== -1) {
      setCurrentIndex(existingIdx);
      startPlayingTrack(track);
    } else {
      const newQueue = [...queue, track];
      setQueue(newQueue);
      setCurrentIndex(newQueue.length - 1);
      startPlayingTrack(track);
    }
  };

  const playTracksList = (tracks: Track[], shuffle = false) => {
    if (tracks.length === 0) return;
    const sanitized = sanitizeTracks(tracks);
    const listToPlay = shuffle ? [...sanitized].sort(() => Math.random() - 0.5) : [...sanitized];
    setQueue(listToPlay);
    setCurrentIndex(0);
    startPlayingTrack(listToPlay[0]);
  };

  const addTracksToQueue = (tracks: Track[]) => {
    const sanitized = sanitizeTracks(tracks);
    setQueue((prev) => [...prev, ...sanitized]);
    setIsQueueOpen(true);
  };

  // Navigation handlers
  const handleNavigateToArtist = (artistId: string) => {
    setIsNowPlayingOpen(false);
    setSelectedArtistId(artistId);
    setCurrentView('artist');
  };

  const handleNavigateToAlbum = (albumId: string) => {
    setIsNowPlayingOpen(false);
    setSelectedAlbumId(albumId);
    setCurrentView('album');
  };

  const handleSelectGenre = (genreName: string) => {
    setSelectedGenreName(genreName);
    setCurrentView('genre');
  };

  const handleBackToLibrary = () => {
    setCurrentView('library');
    setSelectedArtistId(null);
    setSelectedAlbumId(null);
    setSelectedGenreName(null);
    if (typeof window !== 'undefined' && window.location.search.includes('album=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('album');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  };

  const handleShuffleAllSongs = (tracksToShuffle?: Track[]) => {
    const list = tracksToShuffle && tracksToShuffle.length > 0 ? tracksToShuffle : songs;
    if (list.length === 0) return;
    setIsShuffle(true);
    playTracksList(list, true);
  };

  const handlePlaySongFromList = (track: Track, remainingTracks: Track[]) => {
    if (remainingTracks && remainingTracks.length > 0) {
      playTracksList(remainingTracks, false);
    } else {
      playTrackDirectly(track);
    }
  };

  // Keyboard shortcut support
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in an input
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handlePlayPause();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleSeek(Math.min(duration, currentTime + 5));
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(Math.max(0, currentTime - 5));
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
      } else if (e.key === 'Escape') {
        if (isNowPlayingOpen) setIsNowPlayingOpen(false);
        if (isQueueOpen) setIsQueueOpen(false);
        if (isServerSettingsOpen) setIsServerSettingsOpen(false);
        if (isDockerGuideOpen) setIsDockerGuideOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  if (!isAuthenticated) {
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="relative w-screen h-screen bg-black text-white flex flex-col overflow-hidden font-sans select-none">
      {/* Dynamic View Router */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {currentView === 'library' && (
          <LibraryView
            artists={artists}
            genres={genres}
            songs={songs}
            musicFolders={musicFolders}
            selectedMusicFolderId={selectedMusicFolderId}
            onSelectMusicFolder={handleSelectMusicFolder}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            onSelectArtist={handleNavigateToArtist}
            onSelectAlbum={handleNavigateToAlbum}
            onSelectGenre={handleSelectGenre}
            onPlayArtist={(art) => {
              subsonicService.getArtistTracks(art.id).then((tracks) => {
                if (tracks.length > 0) playTracksList(tracks);
              });
            }}
            onPlaySong={handlePlaySongFromList}
            onShuffleAll={handleShuffleAllSongs}
            onOpenServerSettings={() => setIsServerSettingsOpen(true)}
            onOpenDockerGuide={() => setIsDockerGuideOpen(true)}
            isConnectedToServer={serverConfig.isConnected}
            serverName={serverConfig.serverName}
          />
        )}

        {currentView === 'artist' && activeArtistObj && (
          <ArtistProfileView
            artist={activeArtistObj}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            onBack={handleBackToLibrary}
            onSelectAlbum={handleNavigateToAlbum}
            onPlayTrack={playTrackDirectly}
            onPlayAll={playTracksList}
          />
        )}

        {currentView === 'album' && activeAlbumObj && (
          <AlbumProfileView
            album={activeAlbumObj}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            onBack={() => {
              if (selectedArtistId) {
                setCurrentView('artist');
              } else {
                handleBackToLibrary();
              }
            }}
            onSelectArtist={handleNavigateToArtist}
            onPlayTracksFromAlbum={playTracksList}
            onPlayAlbum={(alb, shuffle) => playTracksList(alb.tracks || [], shuffle)}
            onAddToQueue={addTracksToQueue}
          />
        )}

        {currentView === 'genre' && selectedGenreName && (
          <GenreDetailView
            genreName={selectedGenreName}
            albums={albums}
            tracks={songs}
            onBack={handleBackToLibrary}
            onSelectAlbum={handleNavigateToAlbum}
            onPlayTrack={playTrackDirectly}
            onPlayAll={playTracksList}
          />
        )}
      </div>

      {/* Playback Error Notice */}
      {playbackError && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,32rem)] bg-red-950/95 border border-red-800/80 backdrop-blur-xl text-red-200 px-4 py-3 rounded-xl shadow-2xl flex items-start gap-3 text-xs">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1 space-y-1">
            <div className="font-semibold text-red-100">Playback Error</div>
            <p className="text-red-300/90 leading-relaxed">{playbackError}</p>
          </div>
          {currentTrack && (
            <button
              type="button"
              onClick={() => startPlayingTrack(currentTrack)}
              className="px-2.5 py-1 rounded-lg bg-red-900/70 hover:bg-red-800 text-white font-medium flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
              title="Retry playback"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setPlaybackError(null)}
            className="p-1 text-red-400 hover:text-white transition-colors shrink-0 cursor-pointer"
            aria-label="Dismiss playback error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Persistent Mini Player at bottom when browsing */}
      {!isNowPlayingOpen && (
        <MiniPlayer
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          isMuted={isMuted}
          onPlayPause={handlePlayPause}
          onPrevious={handlePrevious}
          onNext={handleNext}
          onSeek={handleSeek}
          onVolumeChange={handleVolumeChange}
          onToggleMute={handleToggleMute}
          onOpenNowPlaying={() => setIsNowPlayingOpen(true)}
          onToggleQueue={() => setIsQueueOpen(!isQueueOpen)}
          onNavigateToArtist={handleNavigateToArtist}
          onNavigateToAlbum={handleNavigateToAlbum}
        />
      )}

      {/* Minimal Now Playing Screen (Fullscreen / Overlay) */}
      {isNowPlayingOpen && (
        <NowPlayingView
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          isMuted={isMuted}
          isShuffle={isShuffle}
          repeatMode={repeatMode}
          onPlayPause={handlePlayPause}
          onPrevious={handlePrevious}
          onNext={handleNext}
          onSeek={handleSeek}
          onVolumeChange={handleVolumeChange}
          onToggleMute={handleToggleMute}
          onToggleShuffle={handleToggleShuffle}
          onToggleRepeat={handleToggleRepeat}
          onMinimize={() => setIsNowPlayingOpen(false)}
          onToggleQueue={() => setIsQueueOpen(!isQueueOpen)}
          onNavigateToArtist={handleNavigateToArtist}
          onNavigateToAlbum={handleNavigateToAlbum}
        />
      )}

      {/* Playback Queue Drawer */}
      <QueueDrawer
        isOpen={isQueueOpen}
        onClose={() => setIsQueueOpen(false)}
        queue={queue}
        currentIndex={currentIndex}
        onSelectTrack={(idx) => {
          setCurrentIndex(idx);
          const t = queue[idx];
          if (t) {
            startPlayingTrack(t);
          }
        }}
        onRemoveTrack={(idx) => {
          const nextQ = queue.filter((_, i) => i !== idx);
          setQueue(nextQ);
          if (idx === currentIndex) {
            if (nextQ[idx]) {
              startPlayingTrack(nextQ[idx]);
            } else if (nextQ.length > 0) {
              setCurrentIndex(0);
              startPlayingTrack(nextQ[0]);
            } else {
              setCurrentIndex(-1);
              audioEngine.pause();
              setIsPlaying(false);
            }
          } else if (idx < currentIndex) {
            setCurrentIndex(currentIndex - 1);
          }
        }}
        onClearQueue={() => {
          setQueue([]);
          setCurrentIndex(-1);
          audioEngine.pause();
          setIsPlaying(false);
        }}
      />

      {/* Server Settings Modal */}
      <ServerSettingsModal
        isOpen={isServerSettingsOpen}
        onClose={() => setIsServerSettingsOpen(false)}
        onConnected={loadLibrary}
        onDisconnected={handleLogout}
      />

      {/* Docker Guide Modal */}
      <DockerGuideModal
        isOpen={isDockerGuideOpen}
        onClose={() => setIsDockerGuideOpen(false)}
      />
    </div>
  );
}
