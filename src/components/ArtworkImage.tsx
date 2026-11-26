import React, { useState, useEffect, useMemo } from 'react';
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

  // Reset when primary props change
  useEffect(() => {
    setAsyncFallback(null);
    setTriedAsync(false);
    setFailedUrls({});
  }, [src, fallbackSrc]);

  const candidates = useMemo(() => {
    const list: string[] = [];
    if (src && src.trim() !== '') list.push(src.trim());
    if (fallbackSrc && fallbackSrc.trim() !== '' && fallbackSrc.trim() !== src?.trim()) {
      list.push(fallbackSrc.trim());
    }
    if (asyncFallback && asyncFallback.trim() !== '' && !list.includes(asyncFallback.trim())) {
      list.push(asyncFallback.trim());
    }
    return list;
  }, [src, fallbackSrc, asyncFallback]);

  const activeUrl = candidates.find((u) => !failedUrls[u]) || null;

  // If all synchronous candidate URLs are missing or failed, try async resolver once
  useEffect(() => {
    if (!activeUrl && !triedAsync && resolveFallback) {
      let cancelled = false;
      setTriedAsync(true);
      resolveFallback()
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
  }, [activeUrl, triedAsync, resolveFallback]);

  const markFailed = (url: string) => {
    setFailedUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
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

  if (!activeUrl) {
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
      src={activeUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => markFailed(activeUrl)}
      onLoad={(e) => {
        const img = e.currentTarget;
        if (img.naturalWidth <= 1 || img.naturalHeight <= 1) {
          markFailed(activeUrl);
        }
      }}
    />
  );
};
