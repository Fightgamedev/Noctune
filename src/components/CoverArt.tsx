import {useEffect, useState} from 'react';
import {getFallbackArtwork} from '../lib/constants';
import {getArtworkBlob} from '../lib/db';

interface CoverArtProps {
  trackId: string;
  src: string | null;
  alt: string;
  className?: string;
  preferOfflineBlob?: boolean;
}

export function CoverArt({
  trackId,
  src,
  alt,
  className = 'w-12 h-12 rounded-lg',
  preferOfflineBlob = false,
}: CoverArtProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    let active = true;
    let createdUrl: string | null = null;

    if (preferOfflineBlob) {
      getArtworkBlob(trackId)
        .then((blob) => {
          if (!active || !blob) return;
          createdUrl = URL.createObjectURL(blob);
          setBlobUrl(createdUrl);
        })
        .catch(() => {
          // Fallback to network or studio asset
        });
    } else {
      setBlobUrl(null);
    }

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [trackId, preferOfflineBlob]);

  const fallback = getFallbackArtwork(alt || trackId);
  const finalSrc = failed ? fallback : blobUrl || src || fallback;

  return (
    <div className={`relative shrink-0 overflow-hidden bg-[#18181C] ${className}`}>
      <img
        src={finalSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => {
          if (!failed) setFailed(true);
        }}
        className="h-full w-full object-cover transition-transform duration-300"
      />
    </div>
  );
}
