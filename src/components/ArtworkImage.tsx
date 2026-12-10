import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Disc3, User } from 'lucide-react';

interface ArtworkImageProps {
  src?: string;
  fallbackSrc?: string;
  resolveFallback?: () => Promise<string | null>;
  alt: string;
  variant?: 'artist' | 'album';
  className?: string;
}

export const ArtworkImage: React.FC<ArtworkImageProps> = ({
  src,
  fallbackSrc,
  resolveFallback,
  alt,
  variant = 'album',
  className = 'w-full h-full object-cover',
}) => {
  const [asyncFallback, setAsyncFallback] = useState<string | null>(null);
  const [triedAsync, setTriedAsync] = useState(false);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const fetchedSetRef = useRef<Set<string>>(new Set());
  const objectUrlsRef = useRef<string[]>([]);

  const resolveFallbackRef = useRef(resolveFallback);
  resolveFallbackRef.current = resolveFallback;

  const revokeAllObjectUrls = () => {
    for (const u of objectUrlsRef.current) {
      URL.revokeObjectURL(u);
    }
    objectUrlsRef.current = [];
  };

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      revokeAllObjectUrls();
    };
  }, []);

  // Reset only when the primary src prop changes
  useEffect(() => {
    revokeAllObjectUrls();
    fetchedSetRef.current.clear();
    setAsyncFallback(null);
    setTriedAsync(false);
    setFailedUrls({});
    setBlobUrls({});
  }, [src]);

  const candidates = useMemo(() => {
    const list: string[] = [];
    const trimmedSrc = src?.trim();
    const trimmedFallback = fallbackSrc?.trim();
    const trimmedAsync = asyncFallback?.trim();

    if (trimmedSrc) list.push(trimmedSrc);
    if (trimmedFallback && !list.includes(trimmedFallback)) {
      list.push(trimmedFallback);
    }
    if (trimmedAsync && !list.includes(trimmedAsync)) {
      list.push(trimmedAsync);
    }
    return list;
  }, [src, fallbackSrc, asyncFallback]);

  const activeUrl = candidates.find((u) => !failedUrls[u]) || null;
  const displayUrl = activeUrl ? blobUrls[activeUrl] || activeUrl : null;

  // If all synchronous candidate URLs are missing or failed, try async resolver once
  useEffect(() => {
    const resolver = resolveFallbackRef.current;
    if (!activeUrl && !triedAsync && resolver) {
      let cancelled = false;
      setTriedAsync(true);
      resolver()
        .then((resolved) => {
          if (!cancelled && resolved && resolved.trim() !== '') {
            setAsyncFallback(resolved.trim());
          }
        })
        .catch(() => {
          // ignore
        });
      return () => {
        cancelled = true;
      };
    }
  }, [activeUrl, triedAsync]);

  const markFailed = (url: string) => {
    setFailedUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  const handleImgFailure = async (candidateUrl: string, renderedUrl: string) => {
    // If we already fell back to a blob URL for this candidate and even that failed, give up on candidate
    if (renderedUrl.startsWith('blob:') || fetchedSetRef.current.has(candidateUrl) || !candidateUrl.startsWith('http')) {
      markFailed(candidateUrl);
      return;
    }

    fetchedSetRef.current.add(candidateUrl);

    try {
      const res = await fetch(candidateUrl);
      if (!res.ok) {
        markFailed(candidateUrl);
        return;
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('json') || contentType.includes('xml') || contentType.includes('html') || contentType.includes('text/')) {
        markFailed(candidateUrl);
        return;
      }

      const blob = await res.blob();
      if (blob.size <= 16 || (blob.type && !blob.type.startsWith('image/') && blob.type !== 'application/octet-stream')) {
        markFailed(candidateUrl);
        return;
      }

      const objectUrl = URL.createObjectURL(blob);
      objectUrlsRef.current.push(objectUrl);
      setBlobUrls((prev) => ({ ...prev, [candidateUrl]: objectUrl }));
    } catch {
      markFailed(candidateUrl);
    }
  };

  const initials = useMemo(() => {
    const words = alt
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length === 0) return '';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
  }, [alt]);

  if (!activeUrl || !displayUrl) {
    return (
      <div
        className="w-full h-full flex items-center justify-center bg-gradient-to-br from-neutral-800/80 via-neutral-900 to-neutral-950 text-neutral-500 select-none"
        aria-label={alt}
      >
        {variant === 'artist' ? (
          initials ? (
            <span className="font-semibold tracking-wider text-neutral-400 text-lg sm:text-xl">
              {initials}
            </span>
          ) : (
            <User className="w-1/3 h-1/3 opacity-40" />
          )
        ) : (
          <Disc3 className="w-1/3 h-1/3 opacity-40" />
        )}
      </div>
    );
  }

  return (
    <img
      src={displayUrl}
      alt={alt}
      className={className}
      onError={() => handleImgFailure(activeUrl, displayUrl)}
      onLoad={(e) => {
        const img = e.currentTarget;
        if (img.naturalWidth <= 1 || img.naturalHeight <= 1) {
          handleImgFailure(activeUrl, displayUrl);
        }
      }}
    />
  );
};
