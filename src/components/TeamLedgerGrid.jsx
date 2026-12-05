import React, { useState } from 'react';
import { Eye, Globe } from 'lucide-react';
import TeamBadge from './TeamBadge';
import TeamSquadModal from './TeamSquadModal';
import { formatCr } from '../utils/formatPrice';

export default function TeamLedgerGrid({ teams, players, sets = [], highlightTeamId }) {
  const [selectedTeamId, setSelectedTeamId] = useState(null);

  const retainedSetId = sets.find((s) => s.name === 'Retained')?.id;
  const selectedTeam = teams.find((t) => t.id === selectedTeamId);

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">
        Live Team Ledgers
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {teams.map((team) => {
          const bought = players.filter(
            (p) => p.status === 'sold' && p.sold_to_team_id === team.id
          );
          const newSignings = bought.filter((p) => p.set_id !== retainedSetId).length;
          const isHighlighted = highlightTeamId === team.id;

          return (
            <div
              key={team.id}
              className={`rounded-2xl border p-4 transition-all duration-200 ${
                isHighlighted
                  ? 'border-sky-400 bg-sky-950/30'
                  : 'border-white/10 bg-slate-900/75 hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-3 mb-3">
                <TeamBadge team={team} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-white truncate">{team.name}</div>
                  <div className="text-xs text-emerald-400 font-bold">
                    {formatCr(team.remaining_purse)} left
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                <div className="p-2 rounded-xl bg-slate-950/70 border border-white/5">
                  <span className="text-slate-400 block text-[11px]">Slots Left</span>
                  <span className="text-white font-bold">
                    {team.remaining_slots} / {team.total_slots}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-slate-950/70 border border-white/5">
                  <span className="text-slate-400 block text-[11px] flex items-center gap-1">
                    <Globe className="w-3 h-3 text-purple-400" /> Foreign Left
                  </span>
                  <span className="text-white font-bold">
                    {team.remaining_foreign_slots} / {team.foreign_slot_limit}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTeamId(team.id)}
                className="w-full flex items-center justify-between text-xs font-bold text-slate-200 hover:text-white py-2 px-3 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 active:scale-[0.98] transition-all duration-150"
              >
                <span className="flex items-center gap-1.5">
                  Squad ({bought.length})
                  {newSignings > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[10px]">
                      +{newSignings} New
                    </span>
                  )}
                </span>
                <Eye className="w-3.5 h-3.5 text-amber-400" />
              </button>
            </div>
          );
        })}
      </div>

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
