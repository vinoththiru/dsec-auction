import React from 'react';

const TEAM_EMBLEMS = {
  CSK: (
    <path
      d="M22 20 L26 14 L32 19 L38 14 L42 20 Z"
      fill="currentColor"
      opacity="0.9"
    />
  ),
  MI: (
    <path
      d="M20 20 Q32 13 44 20 Q32 17 20 20 Z"
      fill="currentColor"
      opacity="0.9"
    />
  ),
  RCB: (
    <polygon
      points="32,12 35,19 42,19 36,23 38,30 32,26 26,30 28,23 22,19 29,19"
      fill="currentColor"
      opacity="0.85"
    />
  ),
  KKR: (
    <path
      d="M23 15 L32 21 L41 15 L38 22 L26 22 Z"
      fill="currentColor"
      opacity="0.9"
    />
  ),
  GT: (
    <polygon points="32,12 40,19 32,24 24,19" fill="currentColor" opacity="0.9" />
  ),
  LSG: (
    <path
      d="M18 19 L32 14 L46 19 L32 22 Z"
      fill="currentColor"
      opacity="0.9"
    />
  ),
  DC: (
    <path
      d="M22 18 L32 13 L42 18 L38 22 L26 22 Z"
      fill="currentColor"
      opacity="0.9"
    />
  ),
  PBKS: (
    <path
      d="M24 20 L28 13 L32 18 L36 13 L40 20 Z"
      fill="currentColor"
      opacity="0.9"
    />
  ),
  RR: (
    <path
      d="M21 20 L25 13 L32 18 L39 13 L43 20 Z"
      fill="currentColor"
      opacity="0.9"
    />
  ),
  SRH: (
    <circle cx="32" cy="18" r="5" fill="currentColor" opacity="0.9" />
  ),
};

export default function TeamBadge({ team, size = 'md' }) {
  const sizes = {
    sm: 'w-9 h-9 text-xs',
    md: 'w-12 h-12 text-sm',
    lg: 'w-20 h-20 text-xl',
  };

  if (!team) return null;

  if (team.logo_url) {
    return (
      <img
        src={team.logo_url}
        alt={team.name}
        className={`${sizes[size]} rounded-xl object-cover border border-white/20 shadow-md shrink-0`}
      />
    );
  }

  const code = (team.short_code || 'TM').toUpperCase();
  const primary = team.primary_color || '#1d4ed8';
  const secondary = team.secondary_color || '#fbbf24';
  const gradId = `crest-${code}-${size}`;

  return (
    <div
      className={`${sizes[size]} relative flex items-center justify-center shrink-0 select-none`}
      title={team.name}
    >
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-lg">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={primary} />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>
        {/* Outer Shield */}
        <path
          d="M32 3 L57 13 V31 C57 46 45 57 32 61 C19 57 7 46 7 31 V13 L32 3 Z"
          fill={`url(#${gradId})`}
          stroke={secondary}
          strokeWidth="3.5"
        />
        {/* Inner Accent Ring */}
        <path
          d="M32 7 L53 15.5 V31 C53 43.5 42.5 53 32 56.5 C21.5 53 11 43.5 11 31 V15.5 L32 7 Z"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.2"
          strokeWidth="1.2"
        />
        {/* Top Crest Emblem */}
        <g style={{ color: secondary }}>{TEAM_EMBLEMS[code] || TEAM_EMBLEMS.RCB}</g>
        {/* Short Code */}
        <text
          x="32"
          y="42"
          textAnchor="middle"
          fill="#ffffff"
          fontSize={code.length >= 4 ? '14' : '17'}
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
          letterSpacing="0.8"
        >
          {code}
        </text>
      </svg>
    </div>
  );
}
