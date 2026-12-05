import React, { useState, useEffect } from 'react';
import { Globe, Flag, Sparkles, Shuffle, ArrowRight, Gavel, Ban, Clock } from 'lucide-react';
import TeamBadge from './TeamBadge';

function getInitials(name) {
  return String(name || 'PL')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function PlayerAvatarArt({ player }) {
  const initials = getInitials(player.name);
  const role = String(player.role || '').toLowerCase();
  const accent = player.is_overseas ? '#a855f7' : '#0ea5e9';
  const secondary = '#f59e0b';

  return (
    <div className="w-full h-full flex flex-col items-center justify-center relative bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 select-none overflow-hidden">
      {/* Subtle radial glow */}
      <div
        className="absolute inset-0 opacity-30"
        style={{
          background: `radial-gradient(circle at 50% 35%, ${accent}, transparent 70%)`,
        }}
      />
      {/* Player Silhouette + Role Gear */}
      <svg viewBox="0 0 120 140" className="w-32 h-36 relative z-10 drop-shadow-xl">
        {/* Head */}
        <circle cx="60" cy="40" r="18" fill="#cbd5e1" opacity="0.9" />
        {/* Helmet / Cap Peak */}
        <path d="M42 35 Q60 18 78 35 L84 39 L40 39 Z" fill={accent} />
        {/* Shoulders / Jersey */}
        <path
          d="M24 128 C24 90 38 74 60 74 C82 74 96 90 96 128 Z"
          fill="#1e293b"
          stroke={secondary}
          strokeWidth="2.5"
        />
        {/* Jersey Collar */}
        <path d="M48 74 L60 88 L72 74" fill="none" stroke={secondary} strokeWidth="2.5" />
        {/* Role Icon Accent */}
        {role.includes('bowl') ? (
          <circle cx="92" cy="102" r="9" fill="#ef4444" stroke="#fecaca" strokeWidth="1.5" />
        ) : role.includes('wk') ? (
          <rect x="82" y="92" width="16" height="20" rx="5" fill={secondary} opacity="0.9" />
        ) : (
          <path d="M90 66 L96 66 L94 118 L88 118 Z" fill={secondary} opacity="0.9" />
        )}
        {/* Initials on Jersey */}
        <text
          x="60"
          y="112"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="18"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
          letterSpacing="1"
        >
          {initials}
        </text>
      </svg>
    </div>
  );
}

export default function PlayerSpotlightCard({
  player,
  currentSet,
  state,
  teams,
  isAuctioneer = false,
  availableInSet = 0,
  onDrawRandom,
  onAdvanceSet,
  onFinalize,
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(null);

  const totalTimerSec = Math.min(
    60,
    Math.max(45, state?.timer_seconds != null ? Number(state.timer_seconds) : 60)
  );

  useEffect(() => {
    if (!player || !state?.bid_deadline) {
      setSecondsLeft(null);
      return;
    }
    const update = () => {
      const diff = Math.max(0, Math.ceil((new Date(state.bid_deadline).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [player, state?.bid_deadline]);

  if (!player) {
    return (
      <div className="rounded-3xl border border-amber-400/20 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/60 p-10 text-center flex flex-col items-center justify-center min-h-[320px] shadow-2xl">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center mb-4">
          <Sparkles className="w-8 h-8 text-amber-400" />
        </div>
        <div className="text-2xl font-black text-white">
          {currentSet ? currentSet.name : 'Auction Stage'}
        </div>
        <div className="text-sm text-slate-400 mt-1 mb-6">
          {availableInSet > 0
            ? `${availableInSet} player${availableInSet === 1 ? '' : 's'} remaining in this set`
            : 'All players in this set have been auctioned'}
        </div>

        {isAuctioneer ? (
          availableInSet > 0 ? (
            <button
              type="button"
              onClick={onDrawRandom}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 active:scale-95 text-slate-950 font-black text-base shadow-xl shadow-amber-500/25 transition-all duration-150 cursor-pointer"
            >
              <Shuffle className="w-5 h-5" />
              Select Random Player
            </button>
          ) : (
            <button
              type="button"
              onClick={onAdvanceSet}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl bg-gradient-to-r from-indigo-500 to-sky-500 hover:from-indigo-400 hover:to-sky-400 active:scale-95 text-white font-black text-base shadow-xl shadow-indigo-500/25 transition-all duration-150 cursor-pointer"
            >
              <ArrowRight className="w-5 h-5" />
              Advance to Next Set
            </button>
          )
        ) : (
          <div className="px-4 py-2 rounded-xl bg-slate-950/60 border border-white/10 text-xs font-semibold text-slate-300">
            Waiting for Auctioneer to select the next player...
          </div>
        )}
      </div>
    );
  }

  const highestTeam = teams.find((t) => t.id === state.highest_bidder_team_id);

  return (
    <div
      key={player.id}
      className="rounded-3xl border border-amber-400/25 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/70 p-4 sm:p-6 md:p-8 shadow-2xl"
    >
      <div className="flex flex-col md:flex-row gap-4 md:gap-6 items-center md:items-stretch">
        {/* Player Photo / Broadcast Portrait */}
        <div className="w-32 h-40 sm:w-40 sm:h-48 md:w-44 md:h-52 rounded-2xl overflow-hidden border border-white/15 bg-slate-950 flex items-center justify-center shrink-0 relative shadow-lg">
          {player.photo_url && !imgFailed ? (
            <img
              src={player.photo_url}
              alt={player.name}
              className="w-full h-full object-cover"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <PlayerAvatarArt player={player} />
          )}
          <div
            className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 shadow ${
              player.is_overseas
                ? 'bg-purple-600/90 text-white'
                : 'bg-sky-600/90 text-white'
            }`}
          >
            {player.is_overseas ? <Globe className="w-3 h-3" /> : <Flag className="w-3 h-3" />}
            {player.nationality}
          </div>
        </div>

        {/* Player Info & Live Bid */}
        <div className="flex-1 flex flex-col justify-between w-full text-center md:text-left">
          <div>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-1.5 sm:gap-2 mb-2">
              <span className="px-3 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-bold uppercase tracking-wider">
                {currentSet?.name || 'Active Set'}
              </span>
              <span className="px-3 py-0.5 rounded-full bg-white/10 text-slate-200 text-xs font-semibold">
                {player.role}
              </span>
              {player.stats?.Country && (
                <span className="px-3 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-200 text-xs font-semibold">
                  {player.stats.Country}
                  {player.stats.State ? ` (${player.stats.State})` : ''}
                </span>
              )}
              {player.stats?.Status && (
                <span className="px-3 py-0.5 rounded-full bg-purple-500/15 border border-purple-400/30 text-purple-200 text-xs font-semibold">
                  {player.stats.Status}
                </span>
              )}
            </div>

            <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-white tracking-tight">
              {player.name}
            </h2>

            <div className="mt-3 flex flex-wrap justify-center md:justify-start gap-2 text-sm">
              <div className="px-3.5 py-2 rounded-xl bg-slate-950/60 border border-white/10">
                <span className="text-slate-400 text-[11px] block">Base Price</span>
                <span className="text-white font-bold">₹ {(Number(player.base_price || 0) / 100).toFixed(2)} Cr</span>
              </div>

              {player.stats &&
                Object.entries(player.stats)
                  .filter(([k]) => !['Country', 'State', 'Status'].includes(k))
                  .map(([k, v]) => (
                    <div key={k} className="px-3.5 py-2 rounded-xl bg-slate-950/60 border border-white/10">
                      <span className="text-slate-400 text-[11px] block">{k}</span>
                      <span className="text-white font-bold text-xs md:text-sm">{v}</span>
                    </div>
                  ))}
            </div>
          </div>

          {/* Fair Time Countdown Bar */}
          {secondsLeft !== null && (
            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <Clock className={`w-3.5 h-3.5 ${secondsLeft <= 8 ? 'text-rose-400 animate-pulse' : 'text-amber-400'}`} />
                  {state.highest_bidder_team_id ? 'Auto-Sold Countdown' : 'Auto-Unsold Countdown'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md font-black ${
                    secondsLeft <= 8
                      ? 'bg-rose-500/20 text-rose-300 animate-pulse'
                      : secondsLeft <= 15
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {secondsLeft}s
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    secondsLeft <= 8
                      ? 'bg-rose-500'
                      : secondsLeft <= 15
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.min(100, (secondsLeft / totalTimerSec) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Current Bid Banner */}
          <div className="mt-4 p-3.5 sm:p-4 rounded-2xl bg-slate-950/80 border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div>
              <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                {state.current_bid != null ? 'Current Highest Bid' : 'Opening Bid'}
              </div>
              <div
                key={state.current_bid ?? 'base'}
                className="animate-bid-pop text-3xl font-black text-emerald-400 transition-colors duration-200"
              >
                ₹ {(Number(state.current_bid != null ? state.current_bid : player.base_price) / 100).toFixed(2)} Cr
              </div>
            </div>

            {highestTeam ? (
              <div className="flex items-center gap-3 bg-slate-900 px-4 py-2 rounded-xl border border-emerald-500/30">
                <TeamBadge team={highestTeam} size="sm" />
                <div>
                  <div className="text-[11px] text-emerald-300 font-bold uppercase">Leading</div>
                  <div className="text-sm font-bold text-white">{highestTeam.name}</div>
                </div>
              </div>
            ) : (
              <div className="text-xs font-semibold text-slate-400 italic">
                No confirmed bids yet
              </div>
            )}

            {isAuctioneer && onFinalize && (
              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={!state.highest_bidder_team_id}
                  onClick={onFinalize}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 active:scale-95 text-slate-950 font-black text-sm disabled:opacity-40 transition-all duration-150 cursor-pointer"
                >
                  <Gavel className="w-4 h-4" /> Mark SOLD
                </button>
                <button
                  type="button"
                  disabled={Boolean(state.highest_bidder_team_id)}
                  onClick={onFinalize}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 active:scale-95 text-white font-bold text-sm disabled:opacity-40 transition-all duration-150 cursor-pointer"
                >
                  <Ban className="w-4 h-4" /> Mark UNSOLD
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
