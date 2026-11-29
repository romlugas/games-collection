import { useState } from 'react';

export function hue(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 360;
}

function initials(title: string): string {
  const words = title.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  return (words.slice(0, 2).map((w) => w[0]).join('') || '?').toUpperCase();
}

/** Cover art with a generated placeholder when there's no image (or it fails to load). */
export function Cover({ src, title, className = '' }: { src: string | null; title: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      <img
        className={`cover ${className}`}
        src={src}
        alt={`${title} cover`}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }
  const h = hue(title);
  return (
    <div
      className={`cover cover-placeholder ${className}`}
      style={{ background: `linear-gradient(135deg, hsl(${h} 45% 32%), hsl(${(h + 40) % 360} 50% 18%))` }}
      role="img"
      aria-label={`${title} (no cover)`}
    >
      <span>{initials(title)}</span>
    </div>
  );
}
