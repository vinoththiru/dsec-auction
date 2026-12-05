import React from 'react';
import { Gavel, Ban, Sparkles, X } from 'lucide-react';
import TeamBadge from './TeamBadge';
import { formatCr } from '../utils/formatPrice';

export default function SoldHammerOverlay({ eventInfo, teams, onClose }) {
  if (!eventInfo) return null;

  if (eventInfo.type === 'SOLD') {
    const team = teams.find((t) => t.id === eventInfo.teamId);
    const remPurse = eventInfo.remainingPurse ?? team?.remaining_purse;
    const remSlots = eventInfo.remainingSlots ?? team?.remaining_slots;
    const remForeign = eventInfo.remainingForeignSlots ?? team?.remaining_foreign_slots;
    const totalSlots = eventInfo.totalSlots ?? team?.total_slots;

    return (
      <div
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative flex flex-col items-center p-8 md:p-10 rounded-3xl border-2 border-amber-400/70 bg-gradient-to-b from-slate-900 via-slate-900 to-amber-950/60 shadow-2xl animate-gavel-slam max-w-md w-full text-center"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close popup"
            className="absolute top-4 right-4 z-10 p-2 rounded-full bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="absolute inset-0 rounded-3xl border-2 border-amber-400/40 animate-pulse-ring" />
          <div className="w-18 h-18 rounded-full bg-amber-500/20 border border-amber-400 flex items-center justify-center mb-3">
            <Gavel className="w-9 h-9 text-amber-400" />
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            Congratulations, {eventInfo.teamName}!
          </div>

          <div className="text-4xl md:text-5xl font-black tracking-tight text-amber-400 drop-shadow mb-2">
            SOLD!
          </div>
          <div className="text-xl font-bold text-white mb-4">{eventInfo.playerName}</div>

          <div className="w-full flex items-center justify-center gap-3 bg-slate-950/75 px-5 py-3 rounded-2xl border border-white/10 mb-4">
            <TeamBadge team={team} size="md" />
            <div className="text-left">
              <div className="text-sm text-slate-300 font-semibold">{eventInfo.teamName}</div>
              <div className="text-2xl font-black text-emerald-400">
                {formatCr(eventInfo.finalPrice)}
              </div>
            </div>
          </div>

          <div className="w-full grid grid-cols-3 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-white/10">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Purse Left</div>
              <div className="text-emerald-400 font-black mt-0.5">{formatCr(remPurse)}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-white/10">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Slots Left</div>
              <div className="text-white font-black mt-0.5">
                {remSlots}
                {totalSlots ? ` / ${totalSlots}` : ''}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-white/10">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Foreign Left</div>
              <div className="text-purple-300 font-black mt-0.5">{remForeign}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (eventInfo.type === 'UNSOLD') {
    return (
      <div
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative flex flex-col items-center p-9 rounded-3xl border-2 border-rose-500/60 bg-slate-900 shadow-2xl animate-gavel-slam max-w-sm w-full text-center"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close popup"
            className="absolute top-4 right-4 z-10 p-2 rounded-full bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="w-16 h-16 rounded-full bg-rose-500/20 border border-rose-400 flex items-center justify-center mb-4">
            <Ban className="w-8 h-8 text-rose-400" />
          </div>
          <div className="text-4xl font-black tracking-tight text-rose-400 mb-2">UNSOLD</div>
          <div className="text-lg font-bold text-white mb-2">{eventInfo.playerName}</div>
          <div className="text-xs text-slate-400">
            {eventInfo.movedToUnsoldSet
              ? 'Moved to the Unsold Players set for re-auction.'
              : 'Remains unsold for this auction.'}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
