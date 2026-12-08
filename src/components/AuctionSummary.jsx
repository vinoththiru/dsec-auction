import React, { useState } from 'react';
import { Download, Trophy, RotateCcw, Eye } from 'lucide-react';
import TeamBadge from './TeamBadge';
import TeamSquadModal from './TeamSquadModal';
import { exportFinalAuctionWorkbook } from '../utils/csvExcel';
import { formatCr } from '../utils/formatPrice';

export default function AuctionSummary({ snapshot, isAuctioneer, onReset }) {
  const [selectedTeamId, setSelectedTeamId] = useState(null);
  const { teams, players, sets } = snapshot;
  const setMap = new Map(sets.map((s) => [s.id, s.name]));
  const retainedSetId = sets.find((s) => s.name === 'Retained')?.id;
  const selectedTeam = teams.find((t) => t.id === selectedTeamId);
  const unsoldPlayers = players.filter((p) => p.status === 'unsold');

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-400/30 bg-gradient-to-r from-slate-900 to-indigo-950/70 p-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
            <Trophy className="w-6 h-6 text-amber-400" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-white">🏆 Post-Auction Squads &amp; Summary</h2>
            <p className="text-sm text-slate-400">
              {players.filter((p) => p.status === 'sold').length} Sold • {unsoldPlayers.length} Unsold
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => exportFinalAuctionWorkbook(snapshot)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg"
          >
            <Download className="w-4 h-4" /> Export Squads (.xlsx)
          </button>
          {isAuctioneer && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm"
            >
              <RotateCcw className="w-4 h-4" /> Reset Auction
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {teams.map((team) => {
          const squad = players.filter((p) => p.status === 'sold' && p.sold_to_team_id === team.id);
          const purseUsed = team.total_purse - team.remaining_purse;
          const slotsFilled = team.total_slots - team.remaining_slots;
          const foreignUsed = team.foreign_slot_limit - team.remaining_foreign_slots;

          return (
            <div key={team.id} className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <TeamBadge team={team} size="md" />
                  <div>
                    <h3 className="text-lg font-bold text-white">{team.name}</h3>
                    <div className="text-xs text-slate-400">
                      Purse Used: <span className="text-emerald-400 font-bold">{formatCr(purseUsed)}</span> / {formatCr(team.total_purse)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right text-xs">
                    <div className="text-white font-bold">
                      {slotsFilled} / {team.total_slots} Slots
                    </div>
                    <div className="text-purple-300">
                      {foreignUsed} / {team.foreign_slot_limit} Foreign
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTeamId(team.id)}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 transition"
                    title="View Squad Poster Card"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2">Player</th>
                      <th className="py-2">Role</th>
                      <th className="py-2">Set</th>
                      <th className="py-2 text-right">Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {squad.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="py-4 text-center text-slate-500 italic">
                          No players bought
                        </td>
                      </tr>
                    ) : (
                      squad.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2 font-semibold text-white">
                            {p.name} {p.is_overseas ? '✈️' : ''}
                          </td>
                          <td className="py-2 text-slate-300">{p.role}</td>
                          <td className="py-2 text-slate-400">{setMap.get(p.set_id)}</td>
                          <td className="py-2 text-right font-bold text-emerald-400">{formatCr(p.sold_price)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>

      {unsoldPlayers.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-5">
          <h3 className="text-sm font-bold uppercase tracking-wider text-rose-300 mb-3">
            Unsold Players ({unsoldPlayers.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {unsoldPlayers.map((p) => (
              <span
                key={p.id}
                className="px-3 py-1.5 rounded-xl bg-slate-950/80 border border-white/10 text-xs text-slate-300"
              >
                {p.name} ({p.role}, {formatCr(p.base_price)})
              </span>
            ))}
          </div>
        </div>
      )}

      {selectedTeam && (
        <TeamSquadModal
          team={selectedTeam}
          players={players}
          retainedSetId={retainedSetId}
          onClose={() => setSelectedTeamId(null)}
        />
      )}
    </div>
  );
}
