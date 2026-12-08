import React, { useState } from 'react';
import {
  Play,
  AlertTriangle,
  Users,
  Layers,
  Plus,
  Upload,
  Download,
  CheckCircle2,
  Trash2,
  Calendar,
  ArrowLeftRight,
  RotateCw,
  ShieldCheck,
} from 'lucide-react';
import TeamBadge from './TeamBadge';
import TeamSquadModal from './TeamSquadModal';
import { formatCr } from '../utils/formatPrice';
import {
  parsePlayersFile,
  parseTeamsFile,
  downloadSamplePlayersCsv,
  downloadSampleTeamsCsv,
} from '../utils/csvExcel';

export default function PreAuctionSetup({ snapshot, onAction }) {
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [showNewSeason, setShowNewSeason] = useState(false);
  const [showSeasonTools, setShowSeasonTools] = useState(false);
  const [selectedSquadTeamId, setSelectedSquadTeamId] = useState(null);

  const [seasonName, setSeasonName] = useState('');
  const [seasonYear, setSeasonYear] = useState('');
  const [bidIncrement, setBidIncrement] = useState(25);
  const [stagedPlayers, setStagedPlayers] = useState([]);
  const [stagedTeams, setStagedTeams] = useState([]);

  // Rollover state
  const [rolloverName, setRolloverName] = useState('');
  const [rolloverYear, setRolloverYear] = useState('');
  const [rolloverPurseCr, setRolloverPurseCr] = useState('125');
  const [rolloverRetainIds, setRolloverRetainIds] = useState([]);

  // Trade state
  const [tradeFromTeamId, setTradeFromTeamId] = useState('');
  const [tradePlayerId, setTradePlayerId] = useState('');
  const [tradePlayer2Id, setTradePlayer2Id] = useState('');
  const [tradeToTeamId, setTradeToTeamId] = useState('');
  const [tradeSwapPlayerId, setTradeSwapPlayerId] = useState('');
  const [tradeSwapPlayer2Id, setTradeSwapPlayer2Id] = useState('');
  const [tradePriceLakhs, setTradePriceLakhs] = useState('');

  // Retention / Release state
  const [retSearch, setRetSearch] = useState('');
  const [retPlayerId, setRetPlayerId] = useState('');
  const [retTeamId, setRetTeamId] = useState('');
  const [retPriceLakhs, setRetPriceLakhs] = useState('');

  // Rollover checklist filter & feedback banner
  const [rolloverTeamFilter, setRolloverTeamFilter] = useState('');
  const [toolMessage, setToolMessage] = useState(null);

  const seasons = snapshot.seasons || [];
  const activeSeason = snapshot.activeSeason;
  const squadPlayers = snapshot.players.filter((p) => p.status === 'sold' || p.status === 'retained');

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

  const handleSwitchSeason = async (seasonId) => {
    setBusy(true);
    setErrors([]);
    try {
      await onAction('/api/seasons/switch', { seasonId });
    } catch (err) {
      setErrors([err.message]);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSeason = async (seasonId, name) => {
    if (!window.confirm(`Delete season "${name}" permanently?`)) return;
    setBusy(true);
    setErrors([]);
    try {
      await onAction('/api/seasons/delete', { seasonId });
    } catch (err) {
      setErrors([err.message]);
    } finally {
      setBusy(false);
    }
  };

  const handlePlayersUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await parsePlayersFile(file);
    setStagedPlayers(res.players);
    setErrors(res.errors);
  };

  const handleTeamsUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await parseTeamsFile(file);
    setStagedTeams(res.teams);
    setErrors((prev) => [...prev, ...res.errors]);
  };

  const handleCreateSeason = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    try {
      await onAction('/api/seasons/create', {
        name: seasonName,
        year: seasonYear ? Number(seasonYear) : null,
        players: stagedPlayers,
        teams: stagedTeams,
        bidIncrement: Number(bidIncrement) || 25,
      });
      setShowNewSeason(false);
      setSeasonName('');
      setSeasonYear('');
      setStagedPlayers([]);
      setStagedTeams([]);
    } catch (err) {
      setErrors([err.message]);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenSeasonTools = () => {
    setShowSeasonTools((v) => {
      const next = !v;
      if (next) {
        const nextYr = activeSeason?.year ? Number(activeSeason.year) + 1 : '';
        setRolloverYear(nextYr ? String(nextYr) : '');
        setRolloverName(nextYr ? `IPL ${nextYr}` : '');
        setRolloverRetainIds(squadPlayers.map((p) => p.id));
        setToolMessage(null);
      }
      return next;
    });
  };

  const handleRollover = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    setToolMessage(null);
    try {
      await onAction('/api/seasons/rollover', {
        sourceSeasonId: activeSeason?.id,
        name: rolloverName,
        year: rolloverYear ? Number(rolloverYear) : null,
        newTotalPurse: Math.round((Number(rolloverPurseCr) || 125) * 100),
        retainedPlayerIds: rolloverRetainIds,
      });
      setShowSeasonTools(false);
    } catch (err) {
      setErrors([err.message]);
      setToolMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleTrade = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    setToolMessage(null);
    try {
      const pIds = [tradePlayerId, tradePlayer2Id].filter(Boolean);
      const sIds = [tradeSwapPlayerId, tradeSwapPlayer2Id].filter(Boolean);
      const fromNames = pIds.map((id) => squadPlayers.find((p) => p.id === id)?.name).filter(Boolean).join(' + ');
      const swapNames = sIds.map((id) => squadPlayers.find((p) => p.id === id)?.name).filter(Boolean).join(' + ');
      const toT = snapshot.teams.find((t) => t.id === tradeToTeamId);
      await onAction('/api/auction/trade', {
        playerIds: pIds,
        toTeamId: tradeToTeamId,
        swapPlayerIds: sIds,
        tradePrice: pIds.length === 1 && tradePriceLakhs !== '' ? Number(tradePriceLakhs) : undefined,
      });
      setToolMessage({
        type: 'success',
        text: swapNames
          ? `Swapped ${fromNames} to ${toT?.short_code} for ${swapNames}!`
          : `Traded ${fromNames} to ${toT?.short_code}!`,
      });
      setTradePlayerId('');
      setTradePlayer2Id('');
      setTradeToTeamId('');
      setTradeSwapPlayerId('');
      setTradeSwapPlayer2Id('');
      setTradePriceLakhs('');
    } catch (err) {
      setErrors([err.message]);
      setToolMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeTrade = async (tradeId, summary) => {
    setBusy(true);
    setErrors([]);
    setToolMessage(null);
    try {
      await onAction('/api/auction/trade/revoke', { tradeId });
      setToolMessage({
        type: 'success',
        text: `Revoked trade: ${summary}`,
      });
    } catch (err) {
      setErrors([err.message]);
      setToolMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleRetentionToggle = async (retain) => {
    if (!retPlayerId) return;
    setBusy(true);
    setErrors([]);
    setToolMessage(null);
    try {
      const targetP = snapshot.players.find((p) => p.id === retPlayerId);
      const targetT = snapshot.teams.find((t) => t.id === retTeamId);
      if (!retain && (!retPriceLakhs || Number(retPriceLakhs) <= 0)) {
        throw new Error('Please enter a New Base Price (in Lakhs) to release this player.');
      }
      const res = await onAction('/api/auction/retention', {
        playerId: retPlayerId,
        teamId: retTeamId,
        retentionPrice: retain && retPriceLakhs !== '' ? Number(retPriceLakhs) : undefined,
        newBasePrice: !retain ? Number(retPriceLakhs) : undefined,
        retain,
      });
      setToolMessage({
        type: 'success',
        text: retain
          ? `Retained ${targetP?.name} to ${targetT?.short_code}!`
          : `Released ${targetP?.name} at ₹${Number(retPriceLakhs)}L base price into ${res?.payload?.releasedSetName || 'Released set'}!`,
      });
      setRetPlayerId('');
      setRetPriceLakhs('');
    } catch (err) {
      setErrors([err.message]);
      setToolMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeRelease = async (playerId) => {
    setBusy(true);
    setErrors([]);
    setToolMessage(null);
    try {
      const targetP = snapshot.players.find((p) => p.id === playerId);
      await onAction('/api/auction/release/revoke', { playerId });
      setToolMessage({
        type: 'success',
        text: `Revoked release for ${targetP?.name} — restored back to original squad!`,
      });
    } catch (err) {
      setErrors([err.message]);
      setToolMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Active Season Bar (locked to login selection) */}
      <div className="bg-slate-900/80 border border-white/10 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Calendar className="w-4 h-4 text-amber-400" />
            <span>Active Season:</span>
            <span className="px-3 py-1 rounded-lg border border-amber-400/50 bg-amber-500/15 text-amber-300 text-xs font-extrabold">
              {activeSeason?.name || 'IPL'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleOpenSeasonTools}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600/80 hover:bg-emerald-500 text-xs font-bold text-white transition cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {showSeasonTools ? 'Close Retention / Trade / Rollover' : 'Retain / Trade / Rollover'}
            </button>
            <button
              type="button"
              onClick={() => setShowNewSeason((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600/80 hover:bg-indigo-500 text-xs font-bold text-white transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {showNewSeason ? 'Cancel New Season' : 'Add New Year / Season'}
            </button>
          </div>
        </div>
      </div>

      {/* Retention, Trade & Rollover Tools */}
      {showSeasonTools && (() => {
        const selectedTradePlayer = squadPlayers.find((p) => p.id === tradePlayerId);
        const tradeSourcePlayers = squadPlayers.filter(
          (p) => !tradeFromTeamId || p.sold_to_team_id === tradeFromTeamId
        );
        const swapCandidates = tradeToTeamId
          ? squadPlayers.filter((p) => p.sold_to_team_id === tradeToTeamId)
          : [];
        const retTerm = retSearch.trim().toLowerCase();
        const filteredRetPlayers = snapshot.players
          .filter((p) => !retTerm || p.name.toLowerCase().includes(retTerm))
          .slice(0, 120);
        const selectedRetPlayer = snapshot.players.find((p) => p.id === retPlayerId);
        const isSelectedRetSquad =
          selectedRetPlayer && (selectedRetPlayer.status === 'sold' || selectedRetPlayer.status === 'retained');
        const rolloverVisibleSquad = squadPlayers.filter(
          (p) => !rolloverTeamFilter || p.sold_to_team_id === rolloverTeamFilter
        );

        return (
          <div className="rounded-2xl border border-emerald-400/30 bg-slate-900/90 p-5 space-y-5">
            {toolMessage && (
              <div
                className={`px-4 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between ${
                  toolMessage.type === 'success'
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                }`}
              >
                <span>{toolMessage.text}</span>
                <button
                  type="button"
                  onClick={() => setToolMessage(null)}
                  className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer ml-3"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Player Trade (Cash, 1-for-1, 1-for-2, or Multi-Swap) */}
              <form onSubmit={handleTrade} className="p-4 rounded-xl bg-slate-950/70 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <ArrowLeftRight className="w-4 h-4 text-amber-400" />
                    <span>Trade Player (Cash or Multi-Player Swap)</span>
                  </div>
                  {(tradeFromTeamId || tradePlayerId || tradePlayer2Id || tradeToTeamId || tradeSwapPlayerId || tradeSwapPlayer2Id || tradePriceLakhs) && (
                    <button
                      type="button"
                      onClick={() => {
                        setTradeFromTeamId('');
                        setTradePlayerId('');
                        setTradePlayer2Id('');
                        setTradeToTeamId('');
                        setTradeSwapPlayerId('');
                        setTradeSwapPlayer2Id('');
                        setTradePriceLakhs('');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-300 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={tradeFromTeamId}
                    onChange={(e) => {
                      setTradeFromTeamId(e.target.value);
                      setTradePlayerId('');
                      setTradePlayer2Id('');
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white"
                  >
                    <option value="">All Source Teams</option>
                    {snapshot.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        From: {t.short_code}
                      </option>
                    ))}
                  </select>
                  <select
                    value={tradeToTeamId}
                    onChange={(e) => {
                      setTradeToTeamId(e.target.value);
                      setTradeSwapPlayerId('');
                      setTradeSwapPlayer2Id('');
                    }}
                    required
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white"
                  >
                    <option value="">Target Team...</option>
                    {snapshot.teams
                      .filter((t) => !selectedTradePlayer || t.id !== selectedTradePlayer.sold_to_team_id)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          To {t.short_code} ({formatCr(t.remaining_purse)}, {t.remaining_foreign_slots} OS)
                        </option>
                      ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={tradePlayerId}
                    onChange={(e) => {
                      setTradePlayerId(e.target.value);
                      if (e.target.value === tradePlayer2Id) setTradePlayer2Id('');
                    }}
                    required
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white"
                  >
                    <option value="">Outgoing Player 1...</option>
                    {tradeSourcePlayers.map((p) => {
                      const tm = snapshot.teams.find((t) => t.id === p.sold_to_team_id);
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} ({tm?.short_code || '?'}) — {formatCr(p.sold_price || 0)}
                        </option>
                      );
                    })}
                  </select>
                  <select
                    value={tradePlayer2Id}
                    onChange={(e) => setTradePlayer2Id(e.target.value)}
                    disabled={!selectedTradePlayer}
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white disabled:opacity-40"
                  >
                    <option value="">+ 2nd Outgoing (optional)</option>
                    {squadPlayers
                      .filter(
                        (p) =>
                          selectedTradePlayer &&
                          p.sold_to_team_id === selectedTradePlayer.sold_to_team_id &&
                          p.id !== tradePlayerId
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — {formatCr(p.sold_price || 0)}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={tradeSwapPlayerId}
                    onChange={(e) => {
                      setTradeSwapPlayerId(e.target.value);
                      if (e.target.value === tradeSwapPlayer2Id) setTradeSwapPlayer2Id('');
                    }}
                    disabled={!tradeToTeamId}
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white disabled:opacity-40"
                  >
                    <option value="">Swap Player 1 (Cash Only)</option>
                    {swapCandidates.map((p) => (
                      <option key={p.id} value={p.id}>
                        Swap: {p.name} ({formatCr(p.sold_price || 0)})
                      </option>
                    ))}
                  </select>
                  <select
                    value={tradeSwapPlayer2Id}
                    onChange={(e) => setTradeSwapPlayer2Id(e.target.value)}
                    disabled={!tradeToTeamId || !tradeSwapPlayerId}
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white disabled:opacity-40"
                  >
                    <option value="">+ Swap Player 2 (optional)</option>
                    {swapCandidates
                      .filter((p) => p.id !== tradeSwapPlayerId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          Swap: {p.name} ({formatCr(p.sold_price || 0)})
                        </option>
                      ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="0"
                    value={tradePriceLakhs}
                    onChange={(e) => setTradePriceLakhs(e.target.value)}
                    disabled={Boolean(tradePlayer2Id)}
                    placeholder="Override Price (Lakhs, opt.)"
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white disabled:opacity-40"
                  />
                  <button
                    type="submit"
                    disabled={busy || !tradePlayerId || !tradeToTeamId}
                    className="py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-40"
                  >
                    {tradeSwapPlayerId ? 'Execute Swap Trade' : 'Execute Cash Trade'}
                  </button>
                </div>

                {(() => {
                  const tradeGroups = new Map();
                  for (const p of snapshot.players) {
                    const tb = p.stats?._tradeBackup;
                    if (tb?.tradeId && p.sold_to_team_id === tb.nextTeamId) {
                      if (!tradeGroups.has(tb.tradeId)) {
                        tradeGroups.set(tb.tradeId, tb);
                      }
                    }
                  }
                  const list = Array.from(tradeGroups.values());
                  if (list.length === 0) return null;
                  return (
                    <div className="pt-2 border-t border-white/10 space-y-1.5">
                      <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">
                        Recent Trades (Click Revoke to Undo)
                      </div>
                      <div className="max-h-24 overflow-y-auto space-y-1">
                        {list.map((tr) => (
                          <div
                            key={tr.tradeId}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-white/10 text-[11px]"
                          >
                            <span className="text-slate-200 truncate">{tr.summary}</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRevokeTrade(tr.tradeId, tr.summary)}
                              className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-300 font-bold shrink-0 cursor-pointer"
                            >
                              Revoke
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </form>

              {/* Retain / Release Player */}
              <div className="p-4 rounded-xl bg-slate-950/70 border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>Retain or Release Player</span>
                  </div>
                  {(retSearch || retPlayerId || retTeamId || retPriceLakhs) && (
                    <button
                      type="button"
                      onClick={() => {
                        setRetSearch('');
                        setRetPlayerId('');
                        setRetTeamId('');
                        setRetPriceLakhs('');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-300 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={retSearch}
                    onChange={(e) => setRetSearch(e.target.value)}
                    placeholder="Search player name..."
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white"
                  />
                  <select
                    value={retPlayerId}
                    onChange={(e) => setRetPlayerId(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white"
                  >
                    <option value="">Select Player ({filteredRetPlayers.length})...</option>
                    {filteredRetPlayers.map((p) => {
                      const tm = snapshot.teams.find((t) => t.id === p.sold_to_team_id);
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} [{tm ? tm.short_code : p.status}] — {formatCr(p.sold_price || p.base_price)}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={retTeamId}
                    onChange={(e) => setRetTeamId(e.target.value)}
                    disabled={Boolean(isSelectedRetSquad)}
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white disabled:opacity-40"
                  >
                    <option value="">Team (for Retain)...</option>
                    {snapshot.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.short_code} ({formatCr(t.remaining_purse)} left)
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={retPriceLakhs}
                    onChange={(e) => setRetPriceLakhs(e.target.value)}
                    placeholder={
                      isSelectedRetSquad
                        ? 'New Base Price (Lakhs, req.)'
                        : 'Retention Price (Lakhs)'
                    }
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy || !retPlayerId || !retTeamId || Boolean(isSelectedRetSquad)}
                    onClick={() => handleRetentionToggle(true)}
                    className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer disabled:opacity-40"
                  >
                    Retain to Team
                  </button>
                  <button
                    type="button"
                    disabled={busy || !isSelectedRetSquad || !retPriceLakhs || Number(retPriceLakhs) <= 0}
                    onClick={() => handleRetentionToggle(false)}
                    className="py-2 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer disabled:opacity-40"
                  >
                    Release to Pool
                  </button>
                </div>

                {(() => {
                  const releasedList = snapshot.players.filter(
                    (p) => p.status === 'available' && p.stats?._releaseBackup
                  );
                  if (releasedList.length === 0) return null;
                  return (
                    <div className="pt-2 border-t border-white/10 space-y-1.5">
                      <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">
                        Released Players (Click Revoke to Undo)
                      </div>
                      <div className="max-h-24 overflow-y-auto space-y-1">
                        {releasedList.map((rp) => {
                          const origTeam = snapshot.teams.find(
                            (t) => t.id === rp.stats._releaseBackup.teamId
                          );
                          const setName =
                            snapshot.sets.find((s) => s.id === rp.set_id)?.name || 'Released';
                          return (
                            <div
                              key={rp.id}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-white/10 text-[11px]"
                            >
                              <span className="text-slate-200 truncate">
                                <strong>{rp.name}</strong> • {setName} • Base {formatCr(rp.base_price)} (was{' '}
                                {origTeam?.short_code})
                              </span>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRevokeRelease(rp.id)}
                                className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-300 font-bold shrink-0 cursor-pointer"
                              >
                                Revoke
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Season Rollover */}
            <form onSubmit={handleRollover} className="p-4 rounded-xl bg-slate-950/70 border border-white/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <RotateCw className="w-4 h-4 text-indigo-400" />
                  <span>Roll Over {activeSeason?.name} to Next Season</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <select
                    value={rolloverTeamFilter}
                    onChange={(e) => setRolloverTeamFilter(e.target.value)}
                    className="px-2 py-1 rounded-lg bg-slate-900 border border-white/15 text-[11px] text-white"
                  >
                    <option value="">Filter Squad by Team (All)</option>
                    {snapshot.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.short_code}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setRolloverRetainIds(squadPlayers.map((p) => p.id))}
                    className="text-emerald-400 hover:underline cursor-pointer"
                  >
                    Retain All ({squadPlayers.length})
                  </button>
                  <span className="text-slate-600">|</span>
                  <button
                    type="button"
                    onClick={() => setRolloverRetainIds([])}
                    className="text-rose-400 hover:underline cursor-pointer"
                  >
                    Release All (Mega Auction)
                  </button>
                </div>
              </div>

              {rolloverVisibleSquad.length > 0 && (
                <div className="max-h-36 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 p-2 rounded-xl bg-slate-900/60 border border-white/10">
                  {rolloverVisibleSquad.map((p) => {
                    const checked = rolloverRetainIds.includes(p.id);
                    const tm = snapshot.teams.find((t) => t.id === p.sold_to_team_id);
                    return (
                      <label
                        key={p.id}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] cursor-pointer border ${
                          checked
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                            : 'border-white/5 bg-slate-950/60 text-slate-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setRolloverRetainIds((prev) =>
                              checked ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                            )
                          }
                          className="accent-emerald-500"
                        />
                        <span className="truncate">
                          {p.name} ({tm?.short_code})
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={rolloverName}
                  onChange={(e) => setRolloverName(e.target.value)}
                  placeholder="New Season Name (e.g. IPL 2028)"
                  required
                  className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white"
                />
                <input
                  type="number"
                  value={rolloverYear}
                  onChange={(e) => setRolloverYear(e.target.value)}
                  placeholder="Year (e.g. 2028)"
                  className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white"
                />
                <input
                  type="number"
                  min="10"
                  value={rolloverPurseCr}
                  onChange={(e) => setRolloverPurseCr(e.target.value)}
                  placeholder="Purse Cap (Cr)"
                  className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs cursor-pointer"
                >
                  Create Rollover Season ({rolloverRetainIds.length} retained)
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* Add New Season Uploader */}
      {showNewSeason && (
        <form
          onSubmit={handleCreateSeason}
          className="rounded-2xl border border-indigo-400/30 bg-slate-900/90 p-6 space-y-5"
        >
          <div>
            <h3 className="text-lg font-black text-white">Create New IPL Season</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Upload any year&apos;s Player Master &amp; Team Configuration Excel/CSV (supports new team names, custom budgets, and slots).
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase mb-1">
                Season Name
              </label>
              <input
                type="text"
                value={seasonName}
                onChange={(e) => setSeasonName(e.target.value)}
                placeholder="e.g. IPL 2016"
                required
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase mb-1">
                Year (optional)
              </label>
              <input
                type="number"
                value={seasonYear}
                onChange={(e) => setSeasonYear(e.target.value)}
                placeholder="2016"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase mb-1">
                Bid Increment (Lakhs)
              </label>
              <input
                type="number"
                min="1"
                value={bidIncrement}
                onChange={(e) => setBidIncrement(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-950/60 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">1. Players (.xlsx / .csv)</span>
                <button
                  type="button"
                  onClick={downloadSamplePlayersCsv}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300"
                >
                  <Download className="w-3 h-3" /> Sample
                </button>
              </div>
              <label className="flex flex-col items-center justify-center border border-dashed border-white/20 hover:border-amber-400/60 rounded-xl p-4 cursor-pointer">
                <Upload className="w-5 h-5 text-amber-400 mb-1" />
                <span className="text-xs text-slate-300">Select Players File</span>
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handlePlayersUpload} className="hidden" />
              </label>
              {stagedPlayers.length > 0 && (
                <div className="text-xs text-emerald-300 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {stagedPlayers.length} players ready
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-slate-950/60 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">2. Teams (.xlsx / .csv)</span>
                <button
                  type="button"
                  onClick={downloadSampleTeamsCsv}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300"
                >
                  <Download className="w-3 h-3" /> Sample
                </button>
              </div>
              <label className="flex flex-col items-center justify-center border border-dashed border-white/20 hover:border-sky-400/60 rounded-xl p-4 cursor-pointer">
                <Upload className="w-5 h-5 text-sky-400 mb-1" />
                <span className="text-xs text-slate-300">Select Teams File</span>
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleTeamsUpload} className="hidden" />
              </label>
              {stagedTeams.length > 0 && (
                <div className="text-xs text-emerald-300 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {stagedTeams.length} teams ready
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy || !seasonName.trim() || stagedPlayers.length === 0 || stagedTeams.length < 2}
              className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm disabled:opacity-40 transition cursor-pointer"
            >
              {busy ? 'Creating...' : 'Create & Activate Season'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 border border-white/10 rounded-2xl p-6">
        <div>
          <h2 className="text-2xl font-black text-white">
            🏟️ Pre-Auction War Room {activeSeason?.name ? `• ${activeSeason.name}` : ''}
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Review the loaded teams, sets, and player pool before starting the live auction.
          </p>
        </div>
        {hasSavedSetup && (
          <button
            type="button"
            disabled={busy}
            onClick={handleStartAuction}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 disabled:opacity-50 transition cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            {busy ? 'Starting...' : '🏏 Start Auction'}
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
              <span className="text-xs text-slate-400">(Click any team to view current squad)</span>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 font-semibold">
              🟢 Pitch Ready
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {snapshot.teams.map((t) => {
              const teamCount = snapshot.players.filter(
                (p) => p.sold_to_team_id === t.id && (p.status === 'sold' || p.status === 'retained')
              ).length;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedSquadTeamId(t.id)}
                  className="text-left flex items-center gap-3 p-3 rounded-xl bg-slate-950/70 hover:bg-slate-900 border border-white/10 hover:border-amber-400/50 transition cursor-pointer group"
                >
                  <TeamBadge team={t} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-white truncate group-hover:text-amber-300 transition">
                      {t.name}
                    </div>
                    <div className="text-xs text-emerald-400 font-semibold">
                      {formatCr(t.remaining_purse)} left
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {teamCount} squad • {t.remaining_slots} open • PIN: {t.access_pin}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-8 text-center text-sm text-slate-400">
          No auction data loaded for this season yet.
        </div>
      )}

      {selectedSquadTeamId && (
        <TeamSquadModal
          team={snapshot.teams.find((t) => t.id === selectedSquadTeamId)}
          players={snapshot.players}
          retainedSetId={retainedSetId}
          onClose={() => setSelectedSquadTeamId(null)}
        />
      )}
    </div>
  );
}
