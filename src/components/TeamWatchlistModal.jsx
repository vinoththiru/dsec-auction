import React, { useMemo, useState } from 'react';
import { X, Star, Search, Zap, Trash2, CheckCircle2 } from 'lucide-react';
import TeamBadge from './TeamBadge';
import { formatCr } from '../utils/formatPrice';

export default function TeamWatchlistModal({
  team,
  players,
  sets,
  watchlist,
  token,
  workspaceId,
  isDemo = false,
  onWatchlistUpdate,
  onClose,
}) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [drafts, setDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [savedId, setSavedId] = useState(null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? '' : cur));
    }, 2600);
  };

  const retainedSetId = sets.find((s) => s.name === 'Retained')?.id;
  const setMap = useMemo(() => new Map(sets.map((s) => [s.id, s.name])), [sets]);
  const watchMap = useMemo(() => new Map((watchlist || []).map((w) => [w.player_id, w])), [watchlist]);

  const poolPlayers = useMemo(
    () =>
      players
        .filter((p) => p.set_id !== retainedSetId && p.status !== 'sold')
        .sort((a, b) => Number(b.base_price || 0) - Number(a.base_price || 0)),
    [players, retainedSetId]
  );

  const term = search.trim().toLowerCase();
  const filtered = poolPlayers.filter((p) => {
    const isMarked = watchMap.has(p.id);
    if (onlyBookmarked && !isMarked) return false;
    if (roleFilter !== 'All' && p.role !== roleFilter) return false;
    if (!term) return true;
    const setName = (setMap.get(p.set_id) || '').toLowerCase();
    return (
      p.name.toLowerCase().includes(term) ||
      String(p.role || '').toLowerCase().includes(term) ||
      setName.includes(term)
    );
  });

  const getDraft = (playerId) => {
    if (drafts[playerId]) return drafts[playerId];
    const existing = watchMap.get(playerId);
    return {
      autoStartBid: existing ? Boolean(existing.auto_start_bid) : false,
      maxAutoBid: existing?.max_auto_bid != null ? String(existing.max_auto_bid) : '',
    };
  };

  const saveBookmark = async (playerId, nextAutoStart, nextMax, isNewBookmark = false) => {
    setBusyId(playerId);
    setError('');
    try {
      let nextItems = [];
      if (isDemo) {
        const filtered = watchlist.filter((w) => w.player_id !== playerId);
        nextItems = [
          ...filtered,
          {
            player_id: playerId,
            auto_start_bid: nextAutoStart ? 1 : 0,
            max_auto_bid: nextMax !== '' ? Number(nextMax) : null,
          },
        ];
      } else {
        const res = await fetch('/api/watchlist/save', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'x-workspace-id': workspaceId || 'default',
          },
          body: JSON.stringify({
            playerId,
            autoStartBid: nextAutoStart,
            maxAutoBid: nextMax !== '' ? Number(nextMax) : null,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save bookmark');
        nextItems = data.items || [];
      }
      onWatchlistUpdate(nextItems);
      const pl = players.find((p) => p.id === playerId);
      setSavedId(playerId);
      setTimeout(() => setSavedId((cur) => (cur === playerId ? null : cur)), 2000);
      showToast(
        isNewBookmark
          ? `${pl?.name || 'Player'} added to shortlist!`
          : `Saved auto-bid settings for ${pl?.name || 'player'}!`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const removeBookmark = async (playerId) => {
    setBusyId(playerId);
    setError('');
    try {
      let nextItems = [];
      if (isDemo) {
        nextItems = watchlist.filter((w) => w.player_id !== playerId);
      } else {
        const res = await fetch('/api/watchlist/remove', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'x-workspace-id': workspaceId || 'default',
          },
          body: JSON.stringify({ playerId }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to remove bookmark');
        nextItems = data.items || [];
      }
      onWatchlistUpdate(nextItems);
      const pl = players.find((p) => p.id === playerId);
      showToast(`Removed ${pl?.name || 'player'} from shortlist.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] rounded-3xl border border-[#f43f5e]/25 bg-[#0f172a]/95 backdrop-blur-2xl shadow-2xl flex flex-col overflow-hidden animate-card-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 bg-[#090d16]/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <TeamBadge team={team} size="md" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <Star className="w-4 h-4 text-[#fb7185] fill-[#fb7185]" />
                <span>{team.short_code} Watchlist &amp; Auto-Bid Planner</span>
              </h2>
              <p className="text-xs text-slate-400">
                Bookmark targets for drop alerts, enable Auto-Start Bid, and set your Max Auto-Bid ceiling (Lakhs).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filters */}
        <div className="p-4 border-b border-white/10 bg-slate-900/80 space-y-2.5">
          {toast && (
            <div className="px-3.5 py-2 rounded-xl border border-[#f43f5e]/45 bg-[#e11d48]/35 text-[#ffffff] text-xs font-bold flex items-center justify-between shadow-lg">
              <span>{toast}</span>
              <button
                type="button"
                onClick={() => setToast('')}
                className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer ml-3"
              >
                OK
              </button>
            </div>
          )}
          {error && (
            <div className="px-3 py-2 rounded-xl border border-rose-400/40 bg-rose-500/15 text-rose-300 text-xs font-bold">
              {error}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search upcoming players by name, role, or set..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-400"
              />
            </div>

            <button
              type="button"
              onClick={() => setOnlyBookmarked((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition cursor-pointer ${
                onlyBookmarked
                  ? 'border-[#f43f5e] bg-[#e11d48]/40 text-[#ffffff]'
                  : 'border-white/10 bg-[#090d16] text-slate-300 hover:border-white/25'
              }`}
            >
              <Star className="w-3.5 h-3.5 text-[#fb7185]" />
              Bookmarked ({watchlist.length})
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['All', 'Batsman', 'WK', 'All-rounder', 'Bowler'].map((rf) => (
              <button
                key={rf}
                type="button"
                onClick={() => setRoleFilter(rf)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                  roleFilter === rf
                    ? 'bg-[#e11d48] text-white border border-[#f43f5e]/40'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {rf}
              </button>
            ))}
          </div>
        </div>

        {/* Player List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {filtered.slice(0, 120).map((player) => {
            const isMarked = watchMap.has(player.id);
            const draft = getDraft(player.id);
            const isBusy = busyId === player.id;

            return (
              <div
                key={player.id}
                className={`p-3 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isMarked
                    ? 'border-blue-400/40 bg-blue-500/10'
                    : 'border-white/10 bg-slate-950/60 hover:border-white/25'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                    <span>{player.name}</span>
                    {player.is_overseas && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 text-[10px] font-bold">
                        OS
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-white/10 text-slate-300 text-[10px] font-semibold">
                      {player.role}
                    </span>
                    <span className="text-xs text-blue-400 font-bold">
                      Base {formatCr(player.base_price)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Set: {setMap.get(player.set_id) || 'Auction Pool'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isMarked ? (
                    <>
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-white/15 text-[11px] font-bold text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.autoStartBid}
                          onChange={(e) => {
                            const nextAuto = e.target.checked;
                            setDrafts((prev) => ({
                              ...prev,
                              [player.id]: { ...draft, autoStartBid: nextAuto },
                            }));
                            saveBookmark(player.id, nextAuto, draft.maxAutoBid);
                          }}
                          className="accent-blue-500"
                        />
                        <Zap className="w-3 h-3 text-blue-400" />
                        Auto-Start
                      </label>

                      <input
                        type="number"
                        min={Number(player.base_price)}
                        value={draft.maxAutoBid}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [player.id]: { ...draft, maxAutoBid: e.target.value },
                          }))
                        }
                        placeholder="Max Bid (Lakhs)"
                        className="w-32 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-white/15 text-xs text-white"
                      />

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => saveBookmark(player.id, draft.autoStartBid, draft.maxAutoBid, false)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${
                          savedId === player.id
                            ? 'bg-[#fb7185] text-[#090d16]'
                            : 'genz-btn-lime'
                        } disabled:opacity-50`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isBusy ? 'Saving...' : savedId === player.id ? 'Saved!' : 'Save'}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => removeBookmark(player.id)}
                        title="Remove bookmark"
                        className="p-1.5 rounded-full bg-white/5 hover:bg-rose-900/60 text-slate-300 hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => saveBookmark(player.id, false, '', true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full genz-btn-violet text-xs cursor-pointer disabled:opacity-50"
                    >
                      <Star className="w-3.5 h-3.5" /> {isBusy ? 'Adding...' : 'Bookmark'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
