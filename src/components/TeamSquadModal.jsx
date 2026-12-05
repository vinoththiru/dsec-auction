import React from 'react';
import { X, Plane, Sparkles } from 'lucide-react';
import TeamBadge from './TeamBadge';
import { formatCr } from '../utils/formatPrice';

function isLightColor(hex) {
  const clean = (hex || '#1e40af').replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

function splitName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/);
  if (parts.length <= 1) return { first: '', last: parts[0] || '' };
  return {
    first: parts.slice(0, -1).join(' '),
    last: parts[parts.length - 1],
  };
}

export default function TeamSquadModal({ team, players, retainedSetId, onClose }) {
  if (!team) return null;

  const squad = players
    .filter((p) => p.status === 'sold' && p.sold_to_team_id === team.id)
    .sort((a, b) => {
      const aRet = a.set_id === retainedSetId ? 0 : 1;
      const bRet = b.set_id === retainedSetId ? 0 : 1;
      if (aRet !== bRet) return bRet - aRet; // Newly bought first
      return a.name.localeCompare(b.name);
    });

  const primary = team.primary_color || '#1d4ed8';
  const secondary = team.secondary_color || '#fbbf24';
  const lightBg = isLightColor(primary);

  const baseText = lightBg ? 'text-slate-900' : 'text-white';
  const mutedText = lightBg ? 'text-slate-800/75' : 'text-white/75';
  const boughtHighlight = lightBg
    ? 'text-rose-700'
    : 'text-amber-300';
  const boughtBg = lightBg
    ? 'bg-rose-600/15 border-rose-700/35'
    : 'bg-amber-400/15 border-amber-300/40';

  const boughtCount = squad.filter((p) => p.set_id !== retainedSetId).length;
  const retainedCount = squad.length - boughtCount;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: `linear-gradient(145deg, ${primary} 0%, ${primary}ee 65%, ${secondary}cc 140%)`,
        }}
        className={`relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl border-2 border-white/25 shadow-2xl p-4 sm:p-6 md:p-10 ${baseText}`}
      >
        {/* Decorative Watermark */}
        <div
          className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-[0.08]"
          aria-hidden="true"
        >
          <span className="text-[11rem] md:text-[15rem] font-black tracking-tighter leading-none">
            {team.short_code}
          </span>
        </div>

        {/* Decorative Corner Ring */}
        <svg
          viewBox="0 0 120 120"
          className="pointer-events-none absolute -top-6 -left-6 w-36 h-36 opacity-20"
          aria-hidden="true"
        >
          <circle cx="60" cy="60" r="52" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="6 6" />
          <circle cx="60" cy="60" r="36" fill="none" stroke="currentColor" strokeWidth="3" />
        </svg>

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-20 p-2 rounded-full bg-black/25 hover:bg-black/40 text-white transition"
          aria-label="Close squad card"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="relative z-10 flex flex-col items-center text-center mb-8">
          <TeamBadge team={team} size="lg" />
          <h2 className="mt-3 text-2xl md:text-3xl font-black uppercase tracking-wide">
            {team.name}
          </h2>
          <div className={`text-xs md:text-sm font-extrabold uppercase tracking-[0.25em] mt-1 ${mutedText}`}>
            Squad Roster • {squad.length} / {team.total_slots} Players
          </div>

          <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs font-bold">
            <span className="px-3 py-1 rounded-full bg-black/20 backdrop-blur-sm">
              Purse Left: {formatCr(team.remaining_purse)}
            </span>
            <span className="px-3 py-1 rounded-full bg-black/20 backdrop-blur-sm">
              Slots Left: {team.remaining_slots}
            </span>
            <span className="px-3 py-1 rounded-full bg-black/20 backdrop-blur-sm">
              Foreign Left: {team.remaining_foreign_slots}
            </span>
          </div>
        </div>

        {/* 3-Column Poster Grid */}
        {squad.length === 0 ? (
          <div className={`relative z-10 text-center py-12 font-semibold ${mutedText}`}>
            No players in this squad yet.
          </div>
        ) : (
          <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-5">
            {squad.map((p) => {
              const isBought = p.set_id !== retainedSetId;
              const { first, last } = splitName(p.name);
              return (
                <div
                  key={p.id}
                  className={`rounded-2xl px-3.5 py-2.5 border transition ${
                    isBought
                      ? boughtBg
                      : 'border-transparent bg-black/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {first && (
                        <div
                          className={`text-[11px] font-bold uppercase tracking-wider truncate ${
                            isBought ? boughtHighlight : mutedText
                          }`}
                        >
                          {first}
                        </div>
                      )}
                      <div
                        className={`text-base md:text-lg font-black uppercase tracking-tight leading-tight flex items-center gap-1.5 flex-wrap ${
                          isBought ? boughtHighlight : baseText
                        }`}
                      >
                        <span className="truncate">{last}</span>
                        {p.is_overseas && (
                          <span
                            title="Overseas Player"
                            className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-black/25 shrink-0"
                          >
                            <Plane className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                    </div>

                    {isBought && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/30 text-[10px] font-black uppercase text-white shrink-0">
                        <Sparkles className="w-2.5 h-2.5" /> Sold
                      </span>
                    )}
                  </div>

                  <div className={`mt-1 text-[11px] font-bold flex items-center justify-between ${mutedText}`}>
                    <span>{p.role === 'Retained' ? 'Retained' : p.role}</span>
                    <span>{formatCr(p.sold_price)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Legend Footer */}
        <div className={`relative z-10 mt-8 pt-4 border-t border-black/15 flex flex-wrap items-center justify-between gap-3 text-xs font-bold ${mutedText}`}>
          <div className="flex items-center gap-4">
            <span>Retained: {retainedCount}</span>
            <span className={boughtHighlight}>Bought in Auction: {boughtCount}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Plane className="w-3.5 h-3.5" /> Overseas
            </span>
            <span>T: Traded</span>
          </div>
        </div>
      </div>
    </div>
  );
}
