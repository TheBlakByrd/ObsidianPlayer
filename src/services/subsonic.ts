import { Artist, Album, Track, Genre, SubsonicServerConfig, MusicFolder, AlbumShare } from '../types/music';

const GENRE_ACCENT_PALETTE = [
  '#38245e',
  '#1f4959',
  '#1e3f35',
  '#634427',
  '#4e222f',
  '#2d3250',
  '#354f52',
  '#5c374c',
];

// Lightweight MD5 implementation for Subsonic token auth without heavy external dependencies
function md5(string: string): string {
  function rotateLeft(lValue: number, iShiftBits: number) {
    return (lValue << iShiftBits) | (lValue >>> (32 - iShiftBits));
  }
  function addUnsigned(lX: number, lY: number) {
    const lX8 = lX & 0x80000000;
    const lY8 = lY & 0x80000000;
    const lX4 = lX & 0x40000000;
    const lY4 = lY & 0x40000000;
    const lResult = (lX & 0x3fffffff) + (lY & 0x3fffffff);
    if (lX4 & lY4) return lResult ^ 0x80000000 ^ lX8 ^ lY8;
    if (lX4 | lY4) {
      if (lResult & 0x40000000) return lResult ^ 0xc0000000 ^ lX8 ^ lY8;
      else return lResult ^ 0x40000000 ^ lX8 ^ lY8;
    } else {
      return lResult ^ lX8 ^ lY8;
    }
  }
  function F(x: number, y: number, z: number) { return (x & y) | (~x & z); }
  function G(x: number, y: number, z: number) { return (x & z) | (y & ~z); }
  function H(x: number, y: number, z: number) { return x ^ y ^ z; }
  function I(x: number, y: number, z: number) { return y ^ (x | ~z); }
  function FF(a: number, b: number, c: number, d: number, x: number, s: number, ac: number) {
    a = addUnsigned(a, addUnsigned(addUnsigned(F(b, c, d), x), ac));
    return addUnsigned(rotateLeft(a, s), b);
  }
  function GG(a: number, b: number, c: number, d: number, x: number, s: number, ac: number) {
    a = addUnsigned(a, addUnsigned(addUnsigned(G(b, c, d), x), ac));
    return addUnsigned(rotateLeft(a, s), b);
  }
  function HH(a: number, b: number, c: number, d: number, x: number, s: number, ac: number) {
    a = addUnsigned(a, addUnsigned(addUnsigned(H(b, c, d), x), ac));
    return addUnsigned(rotateLeft(a, s), b);
  }
  function II(a: number, b: number, c: number, d: number, x: number, s: number, ac: number) {
    a = addUnsigned(a, addUnsigned(addUnsigned(I(b, c, d), x), ac));
    return addUnsigned(rotateLeft(a, s), b);
  }

  function convertToWordArray(str: string) {
    let lWordCount;
    const lMessageLength = str.length;
    const lNumberOfWords_temp1 = lMessageLength + 8;
    const lNumberOfWords_temp2 = (lNumberOfWords_temp1 - (lNumberOfWords_temp1 % 64)) / 64;
    const lNumberOfWords = (lNumberOfWords_temp2 + 1) * 16;
    const lWordArray = Array(lNumberOfWords - 1);
    let lBytePosition = 0;
    let lByteCount = 0;
    while (lByteCount < lMessageLength) {
      lWordCount = (lByteCount - (lByteCount % 4)) / 4;
      lBytePosition = (lByteCount % 4) * 8;
      lWordArray[lWordCount] = (lWordArray[lWordCount] | (str.charCodeAt(lByteCount) << lBytePosition));
      lByteCount++;
    }
    lWordCount = (lByteCount - (lByteCount % 4)) / 4;
    lBytePosition = (lByteCount % 4) * 8;
    lWordArray[lWordCount] = lWordArray[lWordCount] | (0x80 << lBytePosition);
    lWordArray[lNumberOfWords - 2] = lMessageLength << 3;
    lWordArray[lNumberOfWords - 1] = lMessageLength >>> 29;
    return lWordArray;
  }

  function wordToHex(lValue: number) {
    let WordToHexValue = '', WordToHexValue_temp = '', lByte, lCount;
    for (lCount = 0; lCount <= 3; lCount++) {
      lByte = (lValue >>> (lCount * 8)) & 255;
      WordToHexValue_temp = '0' + lByte.toString(16);
      WordToHexValue = WordToHexValue + WordToHexValue_temp.substr(WordToHexValue_temp.length - 2, 2);
    }
    return WordToHexValue;
  }

  function utf8Encode(str: string): string {
    return unescape(encodeURIComponent(str));
  }

  const encoded = utf8Encode(string);
  const x = convertToWordArray(encoded);
  let a = 0x67452301, b = 0xefcdab89, c = 0x98badcfe, d = 0x10325476;
  const S11 = 7, S12 = 12, S13 = 17, S14 = 22;
  const S21 = 5, S22 = 9, S23 = 14, S24 = 20;
  const S31 = 4, S32 = 11, S33 = 16, S34 = 23;
  const S41 = 6, S42 = 10, S43 = 15, S44 = 21;

  for (let k = 0; k < x.length; k += 16) {
    const AA = a, BB = b, CC = c, DD = d;
    a = FF(a, b, c, d, x[k + 0], S11, 0xd76aa478);
    d = FF(d, a, b, c, x[k + 1], S12, 0xe8c7b756);
    c = FF(c, d, a, b, x[k + 2], S13, 0x242070db);
    b = FF(b, c, d, a, x[k + 3], S14, 0xc1bdceee);
    a = FF(a, b, c, d, x[k + 4], S11, 0xf57c0faf);
    d = FF(d, a, b, c, x[k + 5], S12, 0x4787c62a);
    c = FF(c, d, a, b, x[k + 6], S13, 0xa8304613);
    b = FF(b, c, d, a, x[k + 7], S14, 0xfd469501);
    a = FF(a, b, c, d, x[k + 8], S11, 0x698098d8);
    d = FF(d, a, b, c, x[k + 9], S12, 0x8b44f7af);
    c = FF(c, d, a, b, x[k + 10], S13, 0xffff5bb1);
    b = FF(b, c, d, a, x[k + 11], S14, 0x895cd7be);
    a = FF(a, b, c, d, x[k + 12], S11, 0x6b901122);
    d = FF(d, a, b, c, x[k + 13], S12, 0xfd987193);
    c = FF(c, d, a, b, x[k + 14], S13, 0xa679438e);
    b = FF(b, c, d, a, x[k + 15], S14, 0x49b40821);

    a = GG(a, b, c, d, x[k + 1], S21, 0xf61e2562);
    d = GG(d, a, b, c, x[k + 6], S22, 0xc040b340);
    c = GG(c, d, a, b, x[k + 11], S23, 0x265e5a51);
    b = GG(b, c, d, a, x[k + 0], S24, 0xe9b6c7aa);
    a = GG(a, b, c, d, x[k + 5], S21, 0xd62f105d);
    d = GG(d, a, b, c, x[k + 10], S22, 0x2441453);
    c = GG(c, d, a, b, x[k + 15], S23, 0xd8a1e681);
    b = GG(b, c, d, a, x[k + 4], S24, 0xe7d3fbc8);
    a = GG(a, b, c, d, x[k + 9], S21, 0x21e1cde6);
    d = GG(d, a, b, c, x[k + 14], S22, 0xc33707d6);
    c = GG(c, d, a, b, x[k + 3], S23, 0xf4d50d87);
    b = GG(b, c, d, a, x[k + 8], S24, 0x455a14ed);
    a = GG(a, b, c, d, x[k + 13], S21, 0xa9e3e905);
    d = GG(d, a, b, c, x[k + 2], S22, 0xfcefa3f8);
    c = GG(c, d, a, b, x[k + 7], S23, 0x676f02d9);
    b = GG(b, c, d, a, x[k + 12], S24, 0x8d2a4c8a);

    a = HH(a, b, c, d, x[k + 5], S31, 0xfffa3942);
    d = HH(d, a, b, c, x[k + 8], S32, 0x8771f681);
    c = HH(c, d, a, b, x[k + 11], S33, 0x6d9d6122);
    b = HH(b, c, d, a, x[k + 14], S34, 0xfde5380c);
    a = HH(a, b, c, d, x[k + 1], S31, 0xa4beea44);
    d = HH(d, a, b, c, x[k + 4], S32, 0x4bdecfa9);
    c = HH(c, d, a, b, x[k + 7], S33, 0xf6bb4b60);
    b = HH(b, c, d, a, x[k + 10], S34, 0xbebfbc70);
    a = HH(a, b, c, d, x[k + 13], S31, 0x289b7ec6);
    d = HH(d, a, b, c, x[k + 0], S32, 0xeaa127fa);
    c = HH(c, d, a, b, x[k + 3], S33, 0xd4ef3085);
    b = HH(b, c, d, a, x[k + 6], S34, 0x4881d05);
    a = HH(a, b, c, d, x[k + 9], S31, 0xd9d4d039);
    d = HH(d, a, b, c, x[k + 12], S32, 0xe6db99e5);
    c = HH(c, d, a, b, x[k + 15], S33, 0x1fa27cf8);
    b = HH(b, c, d, a, x[k + 2], S34, 0xc4ac5665);

    a = II(a, b, c, d, x[k + 0], S41, 0xf4292244);
    d = II(d, a, b, c, x[k + 7], S42, 0x432aff97);
    c = II(c, d, a, b, x[k + 14], S43, 0xab9423a7);
    b = II(b, c, d, a, x[k + 5], S44, 0xfc93a039);
    a = II(a, b, c, d, x[k + 12], S41, 0x655b59c3);
    d = II(d, a, b, c, x[k + 3], S42, 0x8f0ccc92);
    c = II(c, d, a, b, x[k + 10], S43, 0xffeff47d);
    b = II(b, c, d, a, x[k + 1], S44, 0x85845dd1);
    a = II(a, b, c, d, x[k + 8], S41, 0x6fa87e4f);
    d = II(d, a, b, c, x[k + 15], S42, 0xfe2ce6e0);
    c = II(c, d, a, b, x[k + 6], S43, 0xa3014314);
    b = II(b, c, d, a, x[k + 13], S44, 0x4e0811a1);
    a = II(a, b, c, d, x[k + 4], S41, 0xf7537e82);
    d = II(d, a, b, c, x[k + 11], S42, 0xbd3af235);
    c = II(c, d, a, b, x[k + 2], S43, 0x2ad7d2bb);
    b = II(b, c, d, a, x[k + 9], S44, 0xeb86d391);

    a = addUnsigned(a, AA);
    b = addUnsigned(b, BB);
    c = addUnsigned(c, CC);
    d = addUnsigned(d, DD);
  }
  return (wordToHex(a) + wordToHex(b) + wordToHex(c) + wordToHex(d)).toLowerCase();
}

class SubsonicService {
  private config: SubsonicServerConfig;
  private readonly STORAGE_KEY = 'obsidian_subsonic_config';
  private albumCoverCache = new Map<string, string>();
  private artistAlbumCoverCache = new Map<string, string>();
  private artistCoverFallbackCache = new Map<string, string | null>();
  private artistCoverInflight = new Map<string, Promise<string | null>>();
  private coverUrlCache = new Map<string, string>();
  private lastScrobbleStatus: {
    type: 'nowPlaying' | 'submission';
    trackId: string;
    ok: boolean;
    timestamp: number;
    error?: string;
  } | null = null;

  constructor() {
    this.config = this.loadConfig();
  }

  private clearCaches() {
    this.albumCoverCache.clear();
    this.artistAlbumCoverCache.clear();
    this.artistCoverFallbackCache.clear();
    this.artistCoverInflight.clear();
    this.coverUrlCache.clear();
  }

  public buildCoverArtUrl(coverId?: string, size = 500): string {
    if (!coverId || !this.isConnectedToServer()) return '';
    const key = `${coverId}:${size}`;
    const cached = this.coverUrlCache.get(key);
    if (cached) return cached;
    const url = this.buildUrl('getCoverArt', { id: coverId, size }, false);
    this.coverUrlCache.set(key, url);
    return url;
  }

  public getStreamUrl(trackId?: string): string {
    if (!trackId || !this.isConnectedToServer()) return '';
    return this.buildUrl('stream', { id: trackId }, false);
  }

  public getCoverArtForAlbum(albumId?: string, albumName?: string): string {
    if (albumId && this.albumCoverCache.has(albumId)) {
      return this.albumCoverCache.get(albumId)!;
    }
    if (albumName && this.albumCoverCache.has(albumName.toLowerCase())) {
      return this.albumCoverCache.get(albumName.toLowerCase())!;
    }
    if (albumId && this.isConnectedToServer()) {
      const url = this.buildCoverArtUrl(albumId, 600);
      if (url) {
        this.albumCoverCache.set(albumId, url);
      }
      return url;
    }
    return '';
  }

  public getFallbackCoverForArtist(artistId?: string, artistName?: string): string {
    if (artistId && this.artistAlbumCoverCache.has(artistId)) {
      return this.artistAlbumCoverCache.get(artistId)!;
    }
    if (artistName && this.artistAlbumCoverCache.has(artistName.toLowerCase())) {
      return this.artistAlbumCoverCache.get(artistName.toLowerCase())!;
    }
    return '';
  }

  private normalizeImageUrl(rawUrl?: string): string {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    // Filter out Last.fm's well-known blank star placeholder image
    if (trimmed.includes('2a96cbd8b46e442fc41c2b86b821562f')) {
      return '';
    }
    if (trimmed.startsWith('/')) {
      const base = this.getNormalizedServerUrl();
      return base ? `${base}${trimmed}` : '';
    }
    return trimmed;
  }

  private cleanBiography(rawBio?: string): string | undefined {
    if (!rawBio || typeof rawBio !== 'string') return undefined;
    const stripped = rawBio.replace(/<a\b[^>]*>.*?<\/a>/gi, '').replace(/<[^>]+>/g, '').trim();
    return stripped || undefined;
  }

  private loadConfig(): SubsonicServerConfig {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(this.STORAGE_KEY);
        if (stored) {
          return JSON.parse(stored);
        }
      } catch {
        // ignore
      }
    }
    return {
      url: '',
      username: '',
      password: '',
      useTokenAuth: true,
      clientName: 'ObsidianSubsonic',
      isConnected: false,
      scrobbleEnabled: true,
    };
  }

  public saveConfig(newConfig: Partial<SubsonicServerConfig>) {
    const cleaned: Partial<SubsonicServerConfig> = { ...newConfig };
    if (typeof cleaned.url === 'string') {
      cleaned.url = cleaned.url.trim();
    }
    if (typeof cleaned.username === 'string') {
      cleaned.username = cleaned.username.trim();
    }
    this.config = { ...this.config, ...cleaned };
    this.clearCaches();
    if (typeof window !== 'undefined') {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.config));
    }
  }

  public getConfig(): SubsonicServerConfig {
    return { ...this.config };
  }

  public isConnectedToServer(): boolean {
    return !!this.config.isConnected && !!this.config.url?.trim() && !!this.config.username?.trim();
  }

  public isScrobbleEnabled(): boolean {
    return this.isConnectedToServer() && this.config.scrobbleEnabled !== false;
  }

  public disconnect() {
    this.saveConfig({ isConnected: false });
  }

  private generateSalt(length = 10): string {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let salt = '';
    for (let i = 0; i < length; i++) {
      salt += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return salt;
  }

  private generateAuthParams(includeFormat = true): Record<string, string> {
    const params: Record<string, string> = {
      u: (this.config.username || '').trim(),
      v: '1.16.1',
      c: this.config.clientName || 'ObsidianSubsonic',
    };

    if (includeFormat) {
      params.f = 'json';
    }

    if (this.config.useTokenAuth && this.config.password) {
      const salt = this.generateSalt(10);
      const token = md5(this.config.password + salt);
      params.t = token;
      params.s = salt;
    } else if (this.config.password) {
      params.p = this.config.password;
    }

    return params;
  }

  private buildUrl(
    endpoint: string,
    extraParams: Record<string, string | number> = {},
    includeFormat = true
  ): string {
    const baseUrl = this.getNormalizedServerUrl();
    const authParams = this.generateAuthParams(includeFormat);
    const allParams = { ...authParams, ...extraParams };
    const query = Object.entries(allParams)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&');

    return `${baseUrl}/rest/${endpoint}.view?${query}`;
  }

  private normalizeServerString(rawUrl: string): string {
    let baseUrl = rawUrl.trim().split('#')[0].replace(/\/+$/, '');
    if (baseUrl.endsWith('/app')) {
      baseUrl = baseUrl.slice(0, -4);
    } else if (baseUrl.endsWith('/rest')) {
      baseUrl = baseUrl.slice(0, -5);
    }
    baseUrl = baseUrl.replace(/\/+$/, '');
    if (baseUrl && !baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
      baseUrl = 'http://' + baseUrl;
    }
    return baseUrl;
  }

  public getNormalizedServerUrl(): string {
    if (!this.config.url) return '';
    return this.normalizeServerString(this.config.url);
  }

  // Ping test
  public async testConnection(
    serverUrl: string,
    username: string,
    password?: string,
    useTokenAuth = true
  ): Promise<{ success: boolean; version?: string; error?: string }> {
    try {
      const baseUrl = this.normalizeServerString(serverUrl);

      const params: Record<string, string> = {
        u: username.trim(),
        v: '1.16.1',
        c: 'ObsidianSubsonic',
        f: 'json',
      };

      if (useTokenAuth && password) {
        const salt = this.generateSalt(10);
        params.t = md5(password + salt);
        params.s = salt;
      } else if (password) {
        params.p = password;
      }

      const query = Object.entries(params)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&');

      const url = `${baseUrl}/rest/ping.view?${query}`;
      const res = await fetch(url, { method: 'GET' });
      if (!res.ok) {
        return { success: false, error: `HTTP ${res.status}: ${res.statusText}` };
      }

      const data = await res.json();
      const subRes = data['subsonic-response'];
      if (subRes && subRes.status === 'ok') {
        return { success: true, version: subRes.version || '1.16.1' };
      } else {
        const errorMsg = subRes?.error?.message || 'Authentication or server error';
        return { success: false, error: errorMsg };
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error or CORS issue connecting to server';
      return { success: false, error: msg };
    }
  }

  public async getMusicFolders(): Promise<MusicFolder[]> {
    if (!this.isConnectedToServer()) {
      return [];
    }

    try {
      const url = this.buildUrl('getMusicFolders');
      const res = await fetch(url);
      const data = await res.json();
      const subRes = data['subsonic-response'];
      if (subRes?.status === 'ok' && subRes.musicFolders?.musicFolder) {
        const raw = subRes.musicFolders.musicFolder;
        const list = Array.isArray(raw) ? raw : [raw];
        const folders: MusicFolder[] = list.map((f: any) => ({
          id: String(f.id),
          name: f.name || `Library ${f.id}`,
        }));
        return [{ id: 'all', name: 'All Libraries' }, ...folders];
      }
    } catch (err) {
      console.warn('Failed to fetch music folders:', err);
    }

    return [{ id: 'all', name: 'All Libraries' }];
  }

  public async getArtists(musicFolderId?: string): Promise<Artist[]> {
    if (!this.isConnectedToServer()) {
      return [];
    }

    try {
      const extraParams: Record<string, string | number> = {};
      if (musicFolderId && musicFolderId !== 'all') {
        extraParams.musicFolderId = musicFolderId;
      }
      const url = this.buildUrl('getArtists', extraParams);
      const res = await fetch(url);
      const data = await res.json();
      const subRes = data['subsonic-response'];
      if (subRes?.status === 'ok' && subRes.artists?.index) {
        const indexGroups = Array.isArray(subRes.artists.index)
          ? subRes.artists.index
          : [subRes.artists.index];

        const parsedArtists: Artist[] = [];
        for (const indexGroup of indexGroups) {
          const groupArtists = indexGroup?.artist
            ? Array.isArray(indexGroup.artist)
              ? indexGroup.artist
              : [indexGroup.artist]
            : [];

          for (const a of groupArtists) {
            const subsonicCoverUrl = a.coverArt
              ? this.buildCoverArtUrl(String(a.coverArt), 500)
              : '';
            const externalArtistImg = this.normalizeImageUrl(a.artistImageUrl);
            const albumFallback = this.getFallbackCoverForArtist(a.id, a.name);

            const primaryCover = subsonicCoverUrl || externalArtistImg || albumFallback;
            const fallbackCover =
              (subsonicCoverUrl && externalArtistImg && externalArtistImg !== subsonicCoverUrl
                ? externalArtistImg
                : '') ||
              (albumFallback && albumFallback !== primaryCover ? albumFallback : '');

            parsedArtists.push({
              id: String(a.id),
              name: a.name || 'Unknown Artist',
              coverArt: primaryCover,
              fallbackCoverArt: fallbackCover || undefined,
              albumCount: a.albumCount || 0,
              trackCount: (a.albumCount || 0) * 8,
              genres: [],
            });
          }
        }
        return parsedArtists;
      }
    } catch (err) {
      console.warn('Failed to fetch artists from Subsonic server:', err);
    }

    return [];
  }

  public async resolveArtistFallbackCover(artistId: string, artistName?: string): Promise<string | null> {
    if (!this.isConnectedToServer() || !artistId) {
      return null;
    }

    const mapped = this.getFallbackCoverForArtist(artistId, artistName);
    if (mapped) return mapped;

    if (this.artistCoverFallbackCache.has(artistId)) {
      return this.artistCoverFallbackCache.get(artistId) ?? null;
    }

    const existingPromise = this.artistCoverInflight.get(artistId);
    if (existingPromise) {
      return existingPromise;
    }

    const promise = (async (): Promise<string | null> => {
      try {
        const [artistRes, infoRes] = await Promise.allSettled([
          fetch(this.buildUrl('getArtist', { id: artistId })).then((r) => r.json()),
          fetch(this.buildUrl('getArtistInfo2', { id: artistId })).then((r) => r.json()),
        ]);

        if (infoRes.status === 'fulfilled') {
          const info = infoRes.value?.['subsonic-response']?.artistInfo2;
          const infoUrl = this.normalizeImageUrl(
            info?.largeImageUrl || info?.mediumImageUrl || info?.smallImageUrl
          );
          if (infoUrl) {
            this.artistCoverFallbackCache.set(artistId, infoUrl);
            return infoUrl;
          }
        }

        if (artistRes.status === 'fulfilled') {
          const rawArtist = artistRes.value?.['subsonic-response']?.artist;
          const rawAlbums = rawArtist?.album
            ? Array.isArray(rawArtist.album)
              ? rawArtist.album
              : [rawArtist.album]
            : [];
          for (const alb of rawAlbums) {
            const coverId = alb.coverArt || alb.id;
            if (coverId) {
              const albUrl = this.buildCoverArtUrl(String(coverId), 500);
              this.artistAlbumCoverCache.set(artistId, albUrl);
              if (artistName) {
                this.artistAlbumCoverCache.set(artistName.toLowerCase(), albUrl);
              }
              this.artistCoverFallbackCache.set(artistId, albUrl);
              return albUrl;
            }
          }
        }
      } catch {
        // ignore network errors
      }
      this.artistCoverFallbackCache.set(artistId, null);
      return null;
    })();

    this.artistCoverInflight.set(artistId, promise);
    try {
      return await promise;
    } finally {
      this.artistCoverInflight.delete(artistId);
    }
  }

  public async getArtist(artistId: string): Promise<Artist | null> {
    if (!this.isConnectedToServer()) {
      return null;
    }

    try {
      const [artistJson, infoResult] = await Promise.all([
        fetch(this.buildUrl('getArtist', { id: artistId })).then((r) => r.json()),
        fetch(this.buildUrl('getArtistInfo2', { id: artistId }))
          .then((r) => r.json())
          .catch(() => null),
      ]);

      const subRes = artistJson['subsonic-response'];
      const artistInfo2 = infoResult?.['subsonic-response']?.artistInfo2;

      if (subRes?.status === 'ok' && subRes.artist) {
        const rawArtist = subRes.artist;
        const rawAlbums = rawArtist.album
          ? Array.isArray(rawArtist.album)
            ? rawArtist.album
            : [rawArtist.album]
          : [];

        const albums: Album[] = rawAlbums.map((alb: any) => {
          const coverId = alb.coverArt || alb.id;
          const coverUrl = coverId ? this.buildCoverArtUrl(String(coverId), 500) : '';
          if (coverUrl) {
            this.albumCoverCache.set(String(alb.id), coverUrl);
          }
          return {
            id: String(alb.id),
            title: alb.title || alb.name,
            artistId: String(rawArtist.id),
            artist: rawArtist.name,
            coverArt: coverUrl,
            songCount: alb.songCount || 0,
            duration: alb.duration || 0,
            year: alb.year || 2024,
            genre: alb.genre || 'Music',
          };
        });

        const firstAlbumCover = albums.find((a) => a.coverArt)?.coverArt || '';
        if (firstAlbumCover) {
          this.artistAlbumCoverCache.set(String(rawArtist.id), firstAlbumCover);
          if (rawArtist.name) {
            this.artistAlbumCoverCache.set(String(rawArtist.name).toLowerCase(), firstAlbumCover);
          }
        }

        const subsonicArtistCover = rawArtist.coverArt
          ? this.buildCoverArtUrl(String(rawArtist.coverArt), 600)
          : '';
        const infoCover = this.normalizeImageUrl(
          artistInfo2?.largeImageUrl || artistInfo2?.mediumImageUrl || rawArtist.artistImageUrl
        );

        const primaryCover = subsonicArtistCover || infoCover || firstAlbumCover;
        const fallbackCover =
          (infoCover && infoCover !== primaryCover ? infoCover : '') ||
          (firstAlbumCover && firstAlbumCover !== primaryCover ? firstAlbumCover : '');

        return {
          id: String(rawArtist.id),
          name: rawArtist.name,
          coverArt: primaryCover,
          fallbackCoverArt: fallbackCover || undefined,
          albumCount: rawArtist.albumCount || albums.length,
          trackCount: albums.reduce((acc, a) => acc + (a.songCount || 0), 0),
          genres: [],
          bio: this.cleanBiography(artistInfo2?.biography),
          albums,
        };
      }
    } catch (err) {
      console.warn('Failed to get artist:', err);
    }

    return null;
  }

  public async getArtistTracks(artistId: string): Promise<Track[]> {
    const artist = await this.getArtist(artistId);
    if (!artist || !artist.albums || artist.albums.length === 0) return [];

    const fetchedAlbums = await Promise.all(
      artist.albums.map((alb) => this.getAlbum(alb.id))
    );
    return fetchedAlbums.flatMap((alb) => alb?.tracks || []);
  }

  public async getAlbum(albumId: string): Promise<Album | null> {
    if (!this.isConnectedToServer()) {
      return null;
    }

    try {
      const url = this.buildUrl('getAlbum', { id: albumId });
      const res = await fetch(url);
      const data = await res.json();
      const subRes = data['subsonic-response'];
      if (subRes?.status === 'ok' && subRes.album) {
        const alb = subRes.album;
        const albumCoverId = alb.coverArt || alb.id;
        const coverArtUrl = albumCoverId ? this.buildCoverArtUrl(String(albumCoverId), 600) : '';
        if (coverArtUrl) {
          this.albumCoverCache.set(String(alb.id), coverArtUrl);
          if (alb.title || alb.name) {
            this.albumCoverCache.set(String(alb.title || alb.name).toLowerCase(), coverArtUrl);
          }
        }

        const rawSongs = alb.song
          ? Array.isArray(alb.song)
            ? alb.song
            : [alb.song]
          : [];

        const tracks: Track[] = rawSongs.map((s: any, idx: number) => {
          const trackCoverId = s.coverArt;
          const trackCoverUrl = trackCoverId ? this.buildCoverArtUrl(String(trackCoverId), 600) : '';
          const finalCoverArt = coverArtUrl || trackCoverUrl;

          return {
            id: String(s.id),
            title: s.title,
            artistId: String(s.artistId || alb.artistId || ''),
            artist: s.artist || alb.artist || 'Unknown Artist',
            albumId: String(alb.id),
            album: alb.title || alb.name,
            duration: s.duration || 180,
            trackNumber: s.track || idx + 1,
            coverArt: finalCoverArt,
            audioUrl: this.getStreamUrl(String(s.id)),
            bitRate: s.bitRate,
            format: s.suffix ? `${s.suffix.toUpperCase()} ${s.bitRate ? s.bitRate + 'kbps' : ''}` : 'Audio',
            year: s.year || alb.year,
            genre: s.genre || alb.genre,
          };
        });

        return {
          id: String(alb.id),
          title: alb.title || alb.name,
          artistId: String(alb.artistId || ''),
          artist: alb.artist || 'Unknown Artist',
          coverArt: coverArtUrl,
          songCount: alb.songCount || tracks.length,
          duration: alb.duration || tracks.reduce((acc, t) => acc + t.duration, 0),
          year: alb.year || 2024,
          genre: alb.genre || 'Music',
          tracks,
        };
      }
    } catch (err) {
      console.warn('Failed to get album:', err);
    }

    return null;
  }

  public async getGenres(musicFolderId?: string): Promise<Genre[]> {
    if (!this.isConnectedToServer()) {
      return [];
    }

    try {
      const extraParams: Record<string, string | number> = {};
      if (musicFolderId && musicFolderId !== 'all') {
        extraParams.musicFolderId = musicFolderId;
      }
      const url = this.buildUrl('getGenres', extraParams);
      const res = await fetch(url);
      const data = await res.json();
      const subRes = data['subsonic-response'];
      if (subRes?.status === 'ok' && subRes.genres?.genre) {
        const list = Array.isArray(subRes.genres.genre) ? subRes.genres.genre : [subRes.genres.genre];
        return list.map((g: any, i: number) => ({
          name: g.value || g.name,
          songCount: g.songCount || 0,
          albumCount: g.albumCount || 0,
          accentColor: GENRE_ACCENT_PALETTE[i % GENRE_ACCENT_PALETTE.length],
        }));
      }
    } catch (err) {
      console.warn('Failed to get genres:', err);
    }

    return [];
  }

  public async getAllAlbums(musicFolderId?: string): Promise<Album[]> {
    if (!this.isConnectedToServer()) {
      return [];
    }

    try {
      const allAlbums: Album[] = [];
      const pageSize = 500;
      const maxPages = 5;

      for (let page = 0; page < maxPages; page++) {
        const extraParams: Record<string, string | number> = {
          type: 'alphabeticalByName',
          size: pageSize,
          offset: page * pageSize,
        };
        if (musicFolderId && musicFolderId !== 'all') {
          extraParams.musicFolderId = musicFolderId;
        }
        const url = this.buildUrl('getAlbumList2', extraParams);
        const res = await fetch(url);
        const data = await res.json();
        const subRes = data['subsonic-response'];

        if (subRes?.status === 'ok' && subRes.albumList2?.album) {
          const list = Array.isArray(subRes.albumList2.album)
            ? subRes.albumList2.album
            : [subRes.albumList2.album];

          for (const a of list) {
            const coverId = a.coverArt || a.id;
            const coverUrl = coverId ? this.buildCoverArtUrl(String(coverId), 500) : '';
            if (coverUrl) {
              this.albumCoverCache.set(String(a.id), coverUrl);
              if (a.title || a.name) {
                this.albumCoverCache.set(String(a.title || a.name).toLowerCase(), coverUrl);
              }
              if (a.artistId && !this.artistAlbumCoverCache.has(String(a.artistId))) {
                this.artistAlbumCoverCache.set(String(a.artistId), coverUrl);
              }
              if (a.artist && !this.artistAlbumCoverCache.has(String(a.artist).toLowerCase())) {
                this.artistAlbumCoverCache.set(String(a.artist).toLowerCase(), coverUrl);
              }
            }
            allAlbums.push({
              id: String(a.id),
              title: a.title || a.name,
              artistId: String(a.artistId || ''),
              artist: a.artist || 'Unknown Artist',
              coverArt: coverUrl,
              songCount: a.songCount || 0,
              duration: a.duration || 0,
              year: a.year || 2024,
              genre: a.genre || 'Music',
            });
          }

          if (list.length < pageSize) {
            break;
          }
        } else {
          break;
        }
      }

      return allAlbums;
    } catch (err) {
      console.warn('Failed to get albums:', err);
    }

    return [];
  }

  public async getAllSongs(musicFolderId?: string): Promise<Track[]> {
    if (!this.isConnectedToServer()) {
      return [];
    }

    try {
      const extraParams: Record<string, string | number> = { size: 500 };
      if (musicFolderId && musicFolderId !== 'all') {
        extraParams.musicFolderId = musicFolderId;
      }
      const url = this.buildUrl('getRandomSongs', extraParams);
      const res = await fetch(url);
      const data = await res.json();
      const subRes = data['subsonic-response'];
      if (subRes?.status === 'ok' && subRes.randomSongs?.song) {
        const list = Array.isArray(subRes.randomSongs.song)
          ? subRes.randomSongs.song
          : [subRes.randomSongs.song];
        return list.map((s: any, idx: number) => {
          const songCoverUrl = s.coverArt ? this.buildCoverArtUrl(String(s.coverArt), 500) : '';
          const albumCoverUrl = this.getCoverArtForAlbum(s.albumId, s.album);
          const finalCover = songCoverUrl || albumCoverUrl;

          if (s.albumId && finalCover) {
            this.albumCoverCache.set(String(s.albumId), finalCover);
          }

          return {
            id: String(s.id),
            title: s.title || s.name || `Track ${idx + 1}`,
            artistId: String(s.artistId || ''),
            artist: s.artist || 'Unknown Artist',
            albumId: String(s.albumId || ''),
            album: s.album || 'Unknown Album',
            duration: s.duration || 180,
            trackNumber: s.track || idx + 1,
            coverArt: finalCover,
            audioUrl: this.getStreamUrl(String(s.id)),
            bitRate: s.bitRate,
            format: s.suffix ? `${s.suffix.toUpperCase()} ${s.bitRate ? s.bitRate + 'kbps' : ''}` : 'Audio',
            year: s.year,
            genre: s.genre,
          };
        });
      }
    } catch (err) {
      console.warn('Failed to get songs from server:', err);
    }

    return [];
  }

  public getLastScrobbleStatus() {
    return this.lastScrobbleStatus;
  }

  public async scrobble(trackId: string, submission: boolean, timeMs?: number): Promise<boolean> {
    if (!this.isScrobbleEnabled() || !trackId) {
      return false;
    }

    const type: 'nowPlaying' | 'submission' = submission ? 'submission' : 'nowPlaying';

    try {
      const extraParams: Record<string, string | number> = {
        id: trackId,
        submission: submission ? 'true' : 'false',
      };
      // Per Subsonic/OpenSubsonic API spec, `time` applies to completed scrobble submissions
      if (submission && timeMs && timeMs > 0) {
        extraParams.time = Math.floor(timeMs);
      }
      const url = this.buildUrl('scrobble', extraParams);
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) {
        this.lastScrobbleStatus = {
          type,
          trackId,
          ok: false,
          timestamp: Date.now(),
          error: `HTTP ${res.status}: ${res.statusText}`,
        };
        console.warn('Scrobble request failed:', this.lastScrobbleStatus.error);
        return false;
      }
      const data = await res.json();
      const subRes = data?.['subsonic-response'];
      if (subRes?.status === 'ok') {
        this.lastScrobbleStatus = {
          type,
          trackId,
          ok: true,
          timestamp: Date.now(),
        };
        return true;
      } else {
        const errMsg = subRes?.error?.message || 'Navidrome rejected scrobble request.';
        this.lastScrobbleStatus = {
          type,
          trackId,
          ok: false,
          timestamp: Date.now(),
          error: errMsg,
        };
        console.warn('Navidrome scrobble failed:', errMsg);
        return false;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error sending scrobble.';
      this.lastScrobbleStatus = {
        type,
        trackId,
        ok: false,
        timestamp: Date.now(),
        error: msg,
      };
      console.warn('Failed to scrobble track:', err);
      return false;
    }
  }

  public async getNowPlayingCount(): Promise<{ ok: boolean; count: number; titles: string[]; error?: string }> {
    if (!this.isConnectedToServer()) {
      return { ok: false, count: 0, titles: [], error: 'Not connected to Navidrome server.' };
    }

    try {
      const url = this.buildUrl('getNowPlaying');
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) {
        return { ok: false, count: 0, titles: [], error: `HTTP ${res.status}: ${res.statusText}` };
      }
      const data = await res.json();
      const subRes = data?.['subsonic-response'];
      if (subRes?.status !== 'ok') {
        return {
          ok: false,
          count: 0,
          titles: [],
          error: subRes?.error?.message || 'Unable to query Navidrome Now Playing.',
        };
      }
      const rawEntries = subRes.nowPlaying?.entry;
      const entries = rawEntries ? (Array.isArray(rawEntries) ? rawEntries : [rawEntries]) : [];
      const titles = entries.map((e: any) => `${e.artist || 'Unknown'} — ${e.title || 'Unknown'}`);
      return { ok: true, count: entries.length, titles };
    } catch (err) {
      return {
        ok: false,
        count: 0,
        titles: [],
        error: err instanceof Error ? err.message : 'Network error checking Now Playing.',
      };
    }
  }

  public getNavidromeAlbumUrl(albumId: string): string | null {
    if (!this.isConnectedToServer()) {
      return null;
    }
    const baseUrl = this.getNormalizedServerUrl();
    if (!baseUrl) return null;
    return `${baseUrl}/app/#/album/${encodeURIComponent(albumId)}/show`;
  }

  public async createAlbumShare(
    albumId: string,
    description?: string,
    expiresMs?: number
  ): Promise<{ success: boolean; share?: AlbumShare; error?: string }> {
    if (!this.isConnectedToServer()) {
      return {
        success: false,
        error: 'Not connected to a Navidrome server.',
      };
    }

    try {
      const extraParams: Record<string, string | number> = { id: albumId };
      if (description && description.trim()) {
        extraParams.description = description.trim();
      }
      if (expiresMs && expiresMs > 0) {
        extraParams.expires = expiresMs;
      }

      const url = this.buildUrl('createShare', extraParams);
      const res = await fetch(url);
      if (!res.ok) {
        return { success: false, error: `Server returned HTTP ${res.status}` };
      }

      const data = await res.json();
      const subRes = data['subsonic-response'];
      if (subRes?.status === 'ok' && subRes.shares?.share) {
        const rawList = Array.isArray(subRes.shares.share) ? subRes.shares.share : [subRes.shares.share];
        const rawShare = rawList[0];
        if (rawShare) {
          let shareUrl = String(rawShare.url || '');
          const baseUrl = this.getNormalizedServerUrl();
          if (shareUrl.startsWith('/') && baseUrl) {
            shareUrl = `${baseUrl}${shareUrl}`;
          }
          if (!shareUrl && rawShare.id && baseUrl) {
            shareUrl = `${baseUrl}/share/${rawShare.id}`;
          }

          return {
            success: true,
            share: {
              id: String(rawShare.id || ''),
              url: shareUrl,
              description: rawShare.description,
              expires: rawShare.expires,
              visitCount: rawShare.visitCount,
            },
          };
        }
      }

      const errMsg = subRes?.error?.message || 'Unable to create share link on server.';
      return { success: false, error: errMsg };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error creating share link.';
      return { success: false, error: msg };
    }
  }

  public async search(query: string): Promise<{ artists: Artist[]; albums: Album[]; tracks: Track[] }> {
    const q = query.trim();
    if (!q || !this.isConnectedToServer()) {
      return { artists: [], albums: [], tracks: [] };
    }

    try {
      const url = this.buildUrl('search3', {
        query: q,
        artistCount: 30,
        albumCount: 30,
        songCount: 50,
      });
      const res = await fetch(url);
      const data = await res.json();
      const result = data['subsonic-response']?.searchResult3;
      if (!result) return { artists: [], albums: [], tracks: [] };

      const rawArtists = result.artist
        ? Array.isArray(result.artist) ? result.artist : [result.artist]
        : [];
      const rawAlbums = result.album
        ? Array.isArray(result.album) ? result.album : [result.album]
        : [];
      const rawSongs = result.song
        ? Array.isArray(result.song) ? result.song : [result.song]
        : [];

      const artists: Artist[] = rawArtists.map((a: any) => ({
        id: String(a.id),
        name: a.name || 'Unknown Artist',
        coverArt: a.coverArt ? this.buildCoverArtUrl(String(a.coverArt), 500) : this.getFallbackCoverForArtist(String(a.id), a.name),
        albumCount: a.albumCount || 0,
        trackCount: (a.albumCount || 0) * 8,
        genres: [],
      }));

      const albums: Album[] = rawAlbums.map((a: any) => ({
        id: String(a.id),
        title: a.title || a.name,
        artistId: String(a.artistId || ''),
        artist: a.artist || 'Unknown Artist',
        coverArt: (a.coverArt || a.id) ? this.buildCoverArtUrl(String(a.coverArt || a.id), 500) : '',
        songCount: a.songCount || 0,
        duration: a.duration || 0,
        year: a.year || 2024,
        genre: a.genre || 'Music',
      }));

      const tracks: Track[] = rawSongs.map((s: any, idx: number) => ({
        id: String(s.id),
        title: s.title || s.name || `Track ${idx + 1}`,
        artistId: String(s.artistId || ''),
        artist: s.artist || 'Unknown Artist',
        albumId: String(s.albumId || ''),
        album: s.album || 'Unknown Album',
        duration: s.duration || 180,
        trackNumber: s.track || idx + 1,
        coverArt: s.coverArt ? this.buildCoverArtUrl(String(s.coverArt), 500) : this.getCoverArtForAlbum(s.albumId, s.album),
        audioUrl: this.getStreamUrl(String(s.id)),
        bitRate: s.bitRate,
        format: s.suffix ? `${s.suffix.toUpperCase()} ${s.bitRate ? s.bitRate + 'kbps' : ''}` : 'Audio',
        year: s.year,
        genre: s.genre,
      }));

      return { artists, albums, tracks };
    } catch (err) {
      console.warn('Search failed:', err);
      return { artists: [], albums: [], tracks: [] };
    }
  }
}

export const subsonicService = new SubsonicService();
