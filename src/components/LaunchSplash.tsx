import React, { useEffect, useState } from 'react';
import { Language } from '../types/tayf';

interface LaunchSplashProps {
  lang: Language;
  onFinish: () => void;
}

export const LaunchSplash: React.FC<LaunchSplashProps> = ({ lang, onFinish }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 1250);
    const doneTimer = window.setTimeout(() => onFinish(), 1500);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  return (
    <div
      data-testid="launch-splash"
      className={`fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[var(--tayf-bg,#000000)] transition-opacity duration-250 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center select-none">
        {/* Full-Bleed Borderless Solar-Gold 116x116 Icon Tile */}
        <div
          style={{
            background: 'linear-gradient(135deg, #FFC800 0%, #FFB000 55%, #E59400 100%)',
          }}
          className="relative w-[116px] h-[116px] rounded-3xl overflow-hidden shadow-[0_14px_48px_rgba(255,184,0,0.3)]"
        >
          <svg
            viewBox="0 0 116 116"
            className="w-full h-full block"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="tayf-sheet-shade" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="72%" stopColor="#F5F5F7" />
                <stop offset="100%" stopColor="#E4E4E8" />
              </linearGradient>
              <linearGradient id="tayf-prism-shimmer" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FF3B82" stopOpacity="0" />
                <stop offset="30%" stopColor="#FFE14D" stopOpacity="0.85" />
                <stop offset="65%" stopColor="#42E8C8" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#5C9DFF" stopOpacity="0" />
              </linearGradient>
              <filter id="tayf-soft-shadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="1.8" stdDeviation="1.6" floodColor="#B56A00" floodOpacity="0.28" />
              </filter>
            </defs>

            {/* Phase 1 (0ms - 450ms): Stacked Origami Paper Layers Gliding In (staggered 70ms) */}
            <g
              filter="url(#tayf-soft-shadow)"
              style={{
                animation: 'tayf-layer-glide 0.36s 0ms cubic-bezier(0.16, 1, 0.3, 1) both',
              }}
            >
              {/* Bottom stacked sheet + lower-right cut corner */}
              <path
                d="M32 68 L58 88 L83 68 L83 78 C83 80.5 81 82.5 78.5 82.5 L66 82.5 L58 88 L32 68 Z"
                fill="url(#tayf-sheet-shade)"
                opacity="0.92"
              />
              <polygon points="32,68 42,60 58,74 80,56 84,60 58,82" fill="#FFFFFF" opacity="0.95" />
            </g>

            <g
              filter="url(#tayf-soft-shadow)"
              style={{
                animation: 'tayf-layer-glide 0.36s 70ms cubic-bezier(0.16, 1, 0.3, 1) both',
              }}
            >
              {/* Middle tilted sheet */}
              <polygon
                points="32,56 43,48 58,61 79,44 84,49 58,71"
                fill="url(#tayf-sheet-shade)"
              />
            </g>

            <g
              filter="url(#tayf-soft-shadow)"
              style={{
                animation: 'tayf-layer-glide 0.38s 140ms cubic-bezier(0.16, 1, 0.3, 1) both',
              }}
            >
              {/* Top folded sheet */}
              <polygon
                points="32,45 55,28 70,28 84,41 84,44 58,64"
                fill="#FFFFFF"
              />
              {/* Folded top-right origami flap */}
              <polygon points="70,28 70,41 84,41" fill="#E6E7EC" />
              <polygon points="70,41 84,41 84,44" fill="#D5D7DE" opacity="0.55" />
            </g>

            {/* Phase 2 (400ms - 950ms): Sweeping Curved Arc Cut + Prismatic Shimmer */}
            <g>
              {/* Subtle rainbow refraction shimmer along the cut */}
              <path
                d="M40 82 Q58 55 96 44"
                fill="none"
                stroke="url(#tayf-prism-shimmer)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray="96"
                strokeDashoffset="96"
                style={{
                  animation: 'tayf-arc-reveal 0.55s 400ms cubic-bezier(0.16, 1, 0.3, 1) both',
                }}
              />
              {/* Crisp tapering white curved slash */}
              <path
                d="M41 82 Q58 56 96 44"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="4.6"
                strokeLinecap="round"
                filter="url(#tayf-soft-shadow)"
                strokeDasharray="96"
                strokeDashoffset="96"
                style={{
                  animation: 'tayf-arc-reveal 0.52s 420ms cubic-bezier(0.16, 1, 0.3, 1) both',
                }}
              />
            </g>

            {/* Phase 3 (850ms - 1250ms): 5 MIVRA Pixel Blocks Pop In */}
            {[
              { x: 32, y: 76, w: 6.5, delay: '850ms' },
              { x: 27, y: 84, w: 5.5, delay: '910ms' },
              { x: 36, y: 85, w: 4.5, delay: '970ms' },
              { x: 22, y: 90, w: 6.5, delay: '1030ms' },
              { x: 33, y: 93, w: 3.8, delay: '1090ms' },
            ].map((px, idx) => (
              <rect
                key={idx}
                x={px.x}
                y={px.y}
                width={px.w}
                height={px.w}
                rx="1.2"
                fill="#FFD966"
                filter="url(#tayf-soft-shadow)"
                style={{
                  transformBox: 'fill-box',
                  transformOrigin: 'center',
                  animation: `tayf-pixel-pop-v2 0.32s ${px.delay} cubic-bezier(0.22, 1, 0.36, 1) both`,
                }}
              />
            ))}
          </svg>
        </div>

        {/* Brand Wordmark & Ecosystem Subtitle (Phase 3 Reveal) */}
        <div
          style={{
            animation: 'tayf-title-reveal 0.4s 850ms cubic-bezier(0.16, 1, 0.3, 1) both',
          }}
          className="mt-5 text-center"
        >
          <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
            طَيف — Tayf
          </h1>
          <p className="mt-1 text-xs font-bold tracking-wide text-[#E59400] dark:text-[#FFB800]">
            {lang === 'ar' ? 'V1.0 • منظومة MIVRA' : 'V1.0 • MIVRA'}
          </p>
        </div>
      </div>
    </div>
  );
};
