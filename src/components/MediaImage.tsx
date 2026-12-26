import { useState } from 'react';
import { mediaUrl } from '../lib/api';
import { Film } from 'lucide-react';

interface MediaImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackGradient?: string;
  priority?: boolean;
  fallbackSrc?: string;
  detectPanorama?: boolean;
}

const FALLBACK_GRADIENTS = [
  'from-[#3B2E1F] via-[#1B2026] to-[#0A0F14]',
  'from-[#0C4A6E] via-[#171C22] to-[#0A0F14]',
  'from-[#064E3B] via-[#171C22] to-[#0A0F14]',
  'from-[#72351B] via-[#1B2026] to-[#0A0F14]',
];

function hashTitle(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function MediaImage({
  src,
  alt,
  className = '',
  fallbackGradient,
  priority = false,
  fallbackSrc,
  detectPanorama,
}: MediaImageProps) {
  const [failedSource, setFailedSource] = useState<string>();
  const [panorama, setPanorama] = useState(false);
  const gradient =
    fallbackGradient ||
    FALLBACK_GRADIENTS[hashTitle(alt) % FALLBACK_GRADIENTS.length];

  if (!src || failedSource === src) {
    if (fallbackSrc && fallbackSrc !== src) {
      return <MediaImage src={fallbackSrc} alt={alt} className={className} priority={priority} />;
    }
    return (
      <div
        role={alt ? 'img' : 'presentation'}
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br ${gradient} text-[#FFC174]/70 ${className}`}
      >
        <Film className="h-6 w-6 opacity-60" />
      </div>
    );
  }

  return (
    <img
      src={mediaUrl(src)}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      onError={() => setFailedSource(src)}
      onLoad={detectPanorama ? ({ currentTarget }) => {
        setPanorama(currentTarget.naturalWidth > currentTarget.naturalHeight * 2);
      } : undefined}
      className={panorama ? className + ' panorama' : className}
    />
  );
}
