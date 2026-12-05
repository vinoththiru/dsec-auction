import React, { useState } from 'react';
import { Play, AlertTriangle, Users, Layers } from 'lucide-react';
import TeamBadge from './TeamBadge';
import { formatCr } from '../utils/formatPrice';

export default function PreAuctionSetup({ snapshot, onAction }) {
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);

  const retainedSetId = snapshot.sets.find((s) => s.name === 'Retained')?.id;
  const auctionPlayers = snapshot.players.filter((p) => p.set_id !== retainedSetId);
  const auctionSets = snapshot.sets.filter((s) => s.name !== 'Retained');
  const hasSavedSetup = auctionPlayers.length > 0 && snapshot.teams.length >= 2;

  const handleStartAuction = async () => {
    setBusy(true);
    setErrors([]);
    try {
      await onAction('/api/auction/start', {});
    } catch (err) {
      setErrors([err.message]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 border border-white/10 rounded-2xl p-6">
        <div>
          <h2 className="text-2xl font-black text-white">Pre-Auction Overview</h2>
          <p className="text-sm text-slate-400 mt-1">
            Review the loaded teams, sets, and player pool before starting the live auction.
          </p>
        </div>
        {hasSavedSetup && (
          <button
            type="button"
            disabled={busy}
            onClick={handleStartAuction}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 disabled:opacity-50 transition"
          >
            <Play className="w-4 h-4 fill-current" />
            {busy ? 'Starting...' : 'Start Auction'}
          </button>
        )}
      </div>

      {errors.length > 0 && (
        <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-sm space-y-1">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="w-4 h-4" /> Error
          </div>
          {errors.map((err, i) => (
            <div key={i} className="text-xs">{err}</div>
          ))}
        </div>
      )}

      {hasSavedSetup ? (
        <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-sm text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                <Users className="w-4 h-4 text-amber-400" />
                {auctionPlayers.length} Auction Players
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                <Layers className="w-4 h-4 text-sky-400" />
                {auctionSets.length} Sets
              </span>
              <span className="font-semibold text-white">{snapshot.teams.length} Teams</span>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 font-semibold">
              Ready to Start
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {snapshot.teams.map((t) => (
              <div key={t.id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-950/70 border border-white/10">
                <TeamBadge team={t} size="md" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{t.name}</div>
                  <div className="text-xs text-emerald-400 font-semibold">
                    {formatCr(t.remaining_purse)} left
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {t.remaining_slots} slots • {t.remaining_foreign_slots} OS • PIN: {t.access_pin}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-8 text-center text-sm text-slate-400">
          No auction data loaded.
        </div>
      )}
    </div>
  );
}
