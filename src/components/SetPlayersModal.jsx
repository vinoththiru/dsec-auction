import React from 'react';
import { X, Globe, Flag, CheckCircle2, Clock, Flame, Ban, ArrowRightCircle } from 'lucide-react';
import TeamBadge from './TeamBadge';
import { formatCr } from '../utils/formatPrice';

export default function SetPlayersModal({
  setObj,
  players,
  teams,
  isAuctioneer = false,
  isCurrentSet = false,
  hasActivePlayer = false,
  onMoveToSet,
  onClose,
}) {
  if (!setObj) return null;

  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const setPlayers = players
    .filter((p) => p.set_id === setObj.id)
    .sort((a, b) => a.name.localeCompare(b.name));

  const availableCount = setPlayers.filter((p) => p.status === 'available').length;
  const soldCount = setPlayers.filter((p) => p.status === 'sold').length;
  const unsoldCount = setPlayers.filter((p) => p.status === 'unsold').length;
  const canMove = isAuctioneer && !isCurrentSet && availableCount > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-3xl max-h-[85vh] flex flex-col rounded-3xl border border-white/15 bg-slate-900 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-white/10 bg-slate-950/60">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="text-xl font-black text-white">{setObj.name}</h3>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-amber-500/15 border border-amber-400/30 text-amber-300">
                {setObj.status}
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-1 flex flex-wrap gap-3">
              <span>Total: <strong className="text-white">{setPlayers.length}</strong></span>
              <span>Available: <strong className="text-sky-300">{availableCount}</strong></span>
              <span>Sold: <strong className="text-emerald-400">{soldCount}</strong></span>
              {unsoldCount > 0 && (
                <span>Unsold: <strong className="text-rose-400">{unsoldCount}</strong></span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canMove && (
              <button
                type="button"
                disabled={hasActivePlayer}
                onClick={() => {
                  onMoveToSet(setObj.id);
                  onClose();
                }}
                title={
                  hasActivePlayer
                    ? 'Finalize current player before switching sets'
                    : `Move auction to ${setObj.name}`
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-black text-xs disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <ArrowRightCircle className="w-4 h-4" />
                Move to Set
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
              aria-label="Close set players"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Player List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
          {setPlayers.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-400">
              No players in this set.
            </div>
          ) : (
            setPlayers.map((p) => {
              const soldTeam = p.sold_to_team_id ? teamMap.get(p.sold_to_team_id) : null;
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border border-white/10 bg-slate-950/60"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white">{p.name}</span>
                      <span className="px-2 py-0.5 rounded-md bg-white/10 text-[11px] font-semibold text-slate-200">
                        {p.role}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          p.is_overseas
                            ? 'bg-purple-500/20 text-purple-200'
                            : 'bg-sky-500/20 text-sky-200'
                        }`}
                      >
                        {p.is_overseas ? <Globe className="w-3 h-3" /> : <Flag className="w-3 h-3" />}
                        {p.stats?.Country || p.nationality}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      Base: <span className="text-slate-200 font-semibold">{formatCr(p.base_price)}</span>
                      {p.stats?.Batting ? ` • ${p.stats.Batting}` : ''}
                      {p.stats?.Bowling ? ` • ${p.stats.Bowling}` : ''}
                    </div>
                  </div>

                  {/* Status Pill */}
                  <div className="shrink-0">
                    {p.status === 'sold' && soldTeam ? (
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30">
                        <TeamBadge team={soldTeam} size="sm" />
                        <div className="text-xs">
                          <div className="font-bold text-emerald-300 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> {soldTeam.short_code}
                          </div>
                          <div className="font-black text-white">{formatCr(p.sold_price)}</div>
                        </div>
                      </div>
                    ) : p.status === 'on_block' ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold">
                        <Flame className="w-3.5 h-3.5" /> On Block
                      </span>
                    ) : p.status === 'unsold' ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold">
                        <Ban className="w-3.5 h-3.5" /> Unsold
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold">
                        <Clock className="w-3.5 h-3.5 text-sky-400" /> Available
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
