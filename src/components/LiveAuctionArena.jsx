import React, { useState } from 'react';
import {
  SkipForward,
  Check,
  X,
  AlertCircle,
  Undo2,
  Search,
  Zap,
  Clock,
  ClipboardList,
  Star,
} from 'lucide-react';
import PlayerSpotlightCard from './PlayerSpotlightCard';
import TeamLedgerGrid from './TeamLedgerGrid';
import TeamBadge from './TeamBadge';
import SetPlayersModal from './SetPlayersModal';
import PlayingXIModal from './PlayingXIModal';
import TeamSquadModal from './TeamSquadModal';
import { formatCr } from '../utils/formatPrice';
import { soundFx } from '../utils/soundFx';

function checkEligibility(team, player, state) {
  if (!state || state.status !== 'live' || !player || state.current_player_id !== player.id) {
    return { allowed: false, reason: 'No active player on block' };
  }
  if (!team) return { allowed: false, reason: 'Invalid team' };
  if (state.highest_bidder_team_id === team.id) {
    return { allowed: false, reason: 'You hold the highest bid' };
  }
  if (team.remaining_slots <= 0) {
    return { allowed: false, reason: '0 slots remaining' };
  }
  if (player.is_overseas && team.remaining_foreign_slots <= 0) {
    return { allowed: false, reason: '0 foreign slots remaining' };
  }
  const nextBid =
    state.current_bid == null
      ? Number(player.base_price)
      : Number(state.current_bid) + Number(state.bid_increment);
  const minReserve = Math.max(0, (Number(team.remaining_slots) - 1) * 30);
  const maxAllowedBid = Number(team.remaining_purse) - minReserve;

  if (Number(team.remaining_purse) < nextBid) {
    return { allowed: false, reason: `Insufficient purse (need ${formatCr(nextBid)})` };
  }
  if (nextBid > maxAllowedBid) {
    return { allowed: false, reason: `Reserve ${formatCr(minReserve)} for slots` };
  }
  return { allowed: true, nextBid };
}

export default function LiveAuctionArena({
  snapshot,
  session,
  onAction,
  watchlist = [],
  onOpenWatchlist,
}) {
  const [error, setError] = useState('');
  const [inFlight, setInFlight] = useState(false);
  const [selectedSetId, setSelectedSetId] = useState(null);
  const [showPlayingXI, setShowPlayingXI] = useState(false);
  const [showMySquadLive, setShowMySquadLive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const { state, sets, teams, players } = snapshot;
  const currentSet = sets.find((s) => s.id === state.current_set_id);
  const currentPlayer = players.find((p) => p.id === state.current_player_id);
  const pendingTeam = teams.find((t) => t.id === state.pending_bid_team_id);

  const retainedSetId = sets.find((s) => s.name === 'Retained')?.id;
  const setMap = new Map(sets.map((s) => [s.id, s.name]));
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const searchResults = trimmedQuery
    ? players
        .filter((p) => {
          if (p.set_id === retainedSetId) return false;
          const setName = (setMap.get(p.set_id) || '').toLowerCase();
          const country = (p.stats?.Country || p.nationality || '').toLowerCase();
          return (
            p.name.toLowerCase().includes(trimmedQuery) ||
            p.role.toLowerCase().includes(trimmedQuery) ||
            setName.includes(trimmedQuery) ||
            country.includes(trimmedQuery)
          );
        })
        .slice(0, 12)
    : [];

  const availableInSet = currentSet
    ? players.filter((p) => p.set_id === currentSet.id && p.status === 'available').length
    : 0;

  const exec = async (url, body = {}) => {
    if (inFlight) return;
    setError('');
    setInFlight(true);
    try {
      await onAction(url, body);
    } catch (err) {
      setError(err.message);
    } finally {
      setInFlight(false);
    }
  };

  const myTeam = session.role === 'team' ? teams.find((t) => t.id === session.teamId) : null;
  const myEligibility = myTeam ? checkEligibility(myTeam, currentPlayer, state) : null;
  const activeWatchItem =
    session.role === 'team' && currentPlayer
      ? watchlist.find((w) => w.player_id === currentPlayer.id)
      : null;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Set Progression Strip - horizontal scroll on mobile, wrap on desktop */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 bg-slate-900/80 border border-white/10 rounded-2xl p-3 md:p-4">
        <div className="flex items-center gap-2 overflow-x-auto md:flex-wrap pb-1 md:pb-0">
          {sets
            .filter((s) => s.name !== 'Retained')
            .map((s) => (
              <button
                type="button"
                key={s.id}
                onClick={() => setSelectedSetId(s.id)}
                title={`View players in ${s.name}`}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer hover:brightness-125 active:scale-95 transition-all duration-150 ${
                  s.id === state.current_set_id
                    ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                    : s.status === 'completed'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : s.status === 'skipped'
                    ? 'border-slate-600 bg-slate-800/50 text-slate-400 line-through'
                    : 'border-white/10 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                {s.name}
              </button>
            ))}
        </div>

        {currentSet && (
          <div className="text-xs font-semibold text-slate-300">
            Remaining in {currentSet.name}:{' '}
            <span className="text-amber-400 font-bold">{availableInSet}</span>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Direct Player Search Bar */}
      <div className="relative">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search any player by name, set (e.g. BA1), role, or country..."
            className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-slate-900/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {trimmedQuery && (
          <div className="absolute left-0 right-0 mt-2 z-30 rounded-2xl border border-white/15 bg-slate-900/95 backdrop-blur-xl shadow-2xl max-h-80 overflow-y-auto divide-y divide-white/5">
            {searchResults.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                No matching auction players found.
              </div>
            ) : (
              searchResults.map((p) => {
                const soldTeam = p.sold_to_team_id ? teamMap.get(p.sold_to_team_id) : null;
                const canAuctionNow =
                  session.role === 'auctioneer' && p.status === 'available' && !currentPlayer;
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-800/50 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-white">{p.name}</span>
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 text-[10px] font-bold">
                          {setMap.get(p.set_id)}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-300 text-[10px] font-semibold">
                          {p.role}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {p.stats?.Country || p.nationality}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        Base: <span className="text-slate-200 font-semibold">{formatCr(p.base_price)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {p.status === 'sold' && soldTeam ? (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs font-bold">
                          Sold to {soldTeam.short_code} ({formatCr(p.sold_price)})
                        </span>
                      ) : p.status === 'on_block' ? (
                        <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-bold">
                          On Block
                        </span>
                      ) : p.status === 'unsold' ? (
                        <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 text-xs font-bold">
                          Unsold
                        </span>
                      ) : session.role === 'auctioneer' ? (
                        <button
                          type="button"
                          disabled={!canAuctionNow}
                          onClick={async () => {
                            await exec('/api/auction/draw-player', { playerId: p.id });
                            setSearchQuery('');
                          }}
                          title={
                            currentPlayer
                              ? 'Finalize current player first'
                              : `Put ${p.name} on the auction block`
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-black text-xs disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                        >
                          <Zap className="w-3.5 h-3.5" /> Auction Now
                        </button>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold">
                          Available
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Main Player Spotlight */}
      <PlayerSpotlightCard
        player={currentPlayer}
        currentSet={currentSet}
        state={state}
        teams={teams}
        isAuctioneer={session.role === 'auctioneer'}
        availableInSet={availableInSet}
        onDrawRandom={() => exec('/api/auction/draw')}
        onAdvanceSet={() => exec('/api/auction/advance-set', { skip: false })}
        onFinalize={() => exec('/api/auction/finalize')}
      />

      {/* AUCTIONEER CONTROLS */}
      {session.role === 'auctioneer' && (
        <div className="rounded-2xl border border-amber-400/25 bg-slate-900/90 p-5 space-y-5">
          {/* Pending Team Bid Alert */}
          {pendingTeam && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-sky-500/15 border border-sky-400/40">
              <div className="flex items-center gap-3">
                <TeamBadge team={pendingTeam} size="sm" />
                <div>
                  <div className="text-xs font-bold uppercase text-sky-300">🏏 Incoming Franchise Paddle</div>
                  <div className="text-sm font-bold text-white">
                    {pendingTeam.name} bids {formatCr(state.pending_bid_amount)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => exec('/api/auction/bid/confirm')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-black text-xs transition-all duration-150"
                >
                  <Check className="w-4 h-4" /> Confirm Bid
                </button>
                <button
                  type="button"
                  onClick={() => exec('/api/auction/bid/clear-pending')}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-300 text-xs font-bold transition-all duration-150"
                >
                  <X className="w-4 h-4" /> Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Floor / Quick Team Bid Buttons */}
          {currentPlayer && (
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Record &amp; Confirm Bid for Team
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {teams.map((t) => {
                  const elig = checkEligibility(t, currentPlayer, state);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={!elig.allowed}
                      onClick={() => {
                        soundFx.playBid(t.short_code, { local: true });
                        exec('/api/auction/bid/confirm', {
                          teamId: t.id,
                          amount: elig.nextBid,
                          expectedAmount: elig.nextBid,
                        });
                      }}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl border border-white/10 bg-slate-950/70 hover:border-amber-400/60 hover:bg-slate-900 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed text-left transition-all duration-150"
                      title={elig.allowed ? `Bid ${formatCr(elig.nextBid)}` : elig.reason}
                    >
                      <TeamBadge team={t} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white truncate">{t.short_code}</div>
                        <div className="text-[11px] text-emerald-400 font-semibold truncate">
                          {elig.allowed ? `Bid ${formatCr(elig.nextBid)}` : elig.reason}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Primary Auctioneer Action Dock */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-2.5">
              {!currentPlayer && availableInSet > 0 && (
                <button
                  type="button"
                  onClick={() => exec('/api/auction/advance-set', { skip: true })}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-200 font-bold text-xs transition-all duration-150 cursor-pointer"
                >
                  <SkipForward className="w-4 h-4" /> Skip Set
                </button>
              )}

              <button
                type="button"
                onClick={() => exec('/api/auction/undo')}
                title="Undo last bid or last sale"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-amber-500/20 hover:text-amber-300 active:scale-95 text-slate-300 font-bold text-xs transition-all duration-150 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" /> Undo
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-xs flex-wrap">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-slate-400 font-semibold">Fair Time:</span>
              {[0, 45, 50, 55, 60].map((sec) => {
                const currentTimer =
                  state.timer_seconds != null ? Number(state.timer_seconds) : 60;
                const active = currentTimer === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => exec('/api/auction/timer', { seconds: sec })}
                    className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {sec === 0 ? 'Off' : `${sec}s`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TEAM REPRESENTATIVE BIDDING CONSOLE (sticky on mobile for thumb-friendly bidding) */}
      {session.role === 'team' && myTeam && (
        <div className="space-y-2.5">
          {activeWatchItem && (
            <div className="rounded-2xl border border-lime-400/60 bg-gradient-to-r from-lime-400/20 via-violet-500/20 to-lime-400/20 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-lg animate-card-enter">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-lime-200">
                <Star className="w-4 h-4 text-lime-400 fill-lime-400 shrink-0" />
                <span>
                  WATCHLIST DROP ALERT: {currentPlayer?.name} is on the block!
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-bold">
                {activeWatchItem.auto_start_bid ? (
                  <span className="px-2 py-0.5 rounded bg-lime-400/20 text-lime-300 border border-lime-400/40">
                    ⚡ Auto-Start ON
                  </span>
                ) : null}
                {activeWatchItem.max_auto_bid ? (
                  <span className="px-2 py-0.5 rounded bg-violet-500/25 text-violet-200 border border-violet-400/40">
                    Max Auto-Bid: {formatCr(activeWatchItem.max_auto_bid)}
                  </span>
                ) : null}
              </div>
            </div>
          )}

          <div className="sticky bottom-3 z-20 md:static genz-card rounded-3xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xl border-lime-400/25">
            <div className="flex items-center gap-3">
              <TeamBadge team={myTeam} size="md" />
              <div className="min-w-0">
                <div className="text-sm font-black text-white truncate">{myTeam.name}</div>
                <div className="text-xs text-slate-300 tabular-nums">
                  <span className="text-lime-400 font-black">{formatCr(myTeam.remaining_purse)}</span> •{' '}
                  {myTeam.remaining_slots} slots • {myTeam.remaining_foreign_slots} OS
                </div>
              </div>
            </div>

            <div className="w-full sm:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              {onOpenWatchlist && (
                <button
                  type="button"
                  onClick={onOpenWatchlist}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-xl genz-btn-violet text-xs shadow-lg cursor-pointer"
                >
                  <Star className="w-4 h-4 text-lime-300 fill-lime-300" />
                  Shortlist ({watchlist.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowPlayingXI(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 sm:py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs shadow-lg transition cursor-pointer"
              >
                <ClipboardList className="w-4 h-4 text-lime-400" />
                🏏 Playing XI + Impact
              </button>
              {state.pending_bid_team_id === myTeam.id ? (
                <div className="px-5 py-2.5 rounded-xl bg-violet-500/20 border border-violet-400/40 text-violet-200 text-sm font-black text-center">
                  Bid {formatCr(state.pending_bid_amount)} Sent
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!myEligibility?.allowed}
                  onClick={() => {
                    soundFx.playBid(myTeam.short_code, { local: true });
                    exec('/api/auction/bid/submit', {
                      teamId: myTeam.id,
                      expectedAmount: myEligibility?.nextBid,
                    });
                  }}
                  className="w-full sm:w-auto px-7 py-3.5 sm:py-3 rounded-xl genz-btn-lime text-base sm:text-sm shadow-lg disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {myEligibility?.allowed
                    ? `🏏 Place Bid: ${formatCr(myEligibility.nextBid)}`
                    : myEligibility?.reason || 'Bidding Unavailable'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Team Rep sees ONLY their own franchise squad & purse; Auctioneer/Spectator see all teams */}
      {session.role === 'team' && myTeam ? (
        <button
          type="button"
          onClick={() => setShowMySquadLive(true)}
          className="w-full text-left genz-card rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-4 cursor-pointer group"
        >
          <div className="flex items-center gap-3.5">
            <TeamBadge team={myTeam} size="md" />
            <div>
              <div className="text-sm font-black text-white group-hover:text-lime-300 transition">
                {myTeam.name} — Your Live Squad &amp; Purse
              </div>
              <div className="text-xs text-slate-400 tabular-nums">
                {
                  players.filter(
                    (p) => p.sold_to_team_id === myTeam.id && (p.status === 'sold' || p.status === 'retained')
                  ).length
                }{' '}
                players • {formatCr(myTeam.remaining_purse)} left • {myTeam.remaining_slots} slots open
              </div>
            </div>
          </div>
          <span className="px-3.5 py-1.5 rounded-xl bg-lime-400/15 border border-lime-400/35 text-lime-300 text-xs font-black shrink-0">
            View My Squad →
          </span>
        </button>
      ) : (
        <TeamLedgerGrid
          teams={teams}
          players={players}
          sets={sets}
          highlightTeamId={session.teamId}
        />
      )}

      {selectedSetId && (
        <SetPlayersModal
          setObj={sets.find((s) => s.id === selectedSetId)}
          players={players}
          teams={teams}
          isAuctioneer={session.role === 'auctioneer'}
          isCurrentSet={selectedSetId === state.current_set_id}
          hasActivePlayer={Boolean(state.current_player_id)}
          onMoveToSet={(setId) => exec('/api/auction/switch-set', { setId })}
          onClose={() => setSelectedSetId(null)}
        />
      )}

      {showPlayingXI && myTeam && (
        <PlayingXIModal
          team={myTeam}
          players={players}
          seasonId={snapshot.activeSeason?.id}
          onClose={() => setShowPlayingXI(false)}
        />
      )}

      {showMySquadLive && myTeam && (
        <TeamSquadModal
          team={myTeam}
          players={players}
          retainedSetId={retainedSetId}
          onClose={() => setShowMySquadLive(false)}
        />
      )}
    </div>
  );
}
