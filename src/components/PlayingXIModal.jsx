import React, { useEffect, useMemo, useState } from 'react';
import { X, GripVertical, Sparkles, RotateCcw, Shield, Zap, AlertTriangle } from 'lucide-react';
import TeamBadge from './TeamBadge';
import { formatCr } from '../utils/formatPrice';

const SLOT_HINTS = [
  'Opener 1',
  'Opener 2',
  'No. 3 / Top Order',
  'No. 4 / Anchor',
  'No. 5 / Middle Order',
  'No. 6 / Finisher',
  'No. 7 / All-Rounder',
  'No. 8 / Bowling AR',
  'No. 9 / Bowler',
  'No. 10 / Bowler',
  'No. 11 / Bowler',
];

const ROLE_COLORS = {
  Batsman: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
  WK: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
  'All-rounder': 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
  Bowler: 'bg-rose-500/20 text-rose-300 border-rose-400/30',
};

export default function PlayingXIModal({ team, players, seasonId, onClose }) {
  const storageKey = `dsec_playing_xi_${seasonId || 'default'}_${team.id}`;

  const squadPlayers = useMemo(
    () =>
      players
        .filter((p) => p.sold_to_team_id === team.id && (p.status === 'sold' || p.status === 'retained'))
        .sort((a, b) => Number(b.sold_price || 0) - Number(a.sold_price || 0)),
    [players, team.id]
  );

  const squadIds = useMemo(() => new Set(squadPlayers.map((p) => p.id)), [squadPlayers]);

  const [xiSlots, setXiSlots] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (saved && Array.isArray(saved.xiSlots) && saved.xiSlots.length === 11) {
        return saved.xiSlots;
      }
    } catch {
      // ignore
    }
    return Array(11).fill(null);
  });

  const [impactSlot, setImpactSlot] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      return saved?.impactSlot || null;
    } catch {
      return null;
    }
  });

  const [roleFilter, setRoleFilter] = useState('All');
  const [dragOverTarget, setDragOverTarget] = useState(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState(null);

  // Clean out any player IDs no longer in the team's squad (e.g., traded/released/undone)
  useEffect(() => {
    setXiSlots((prev) => prev.map((id) => (id && squadIds.has(id) ? id : null)));
    setImpactSlot((prev) => (prev && squadIds.has(prev) ? prev : null));
  }, [squadIds]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ xiSlots, impactSlot }));
    } catch {
      // ignore storage quota errors
    }
  }, [storageKey, xiSlots, impactSlot]);

  const playerById = useMemo(() => new Map(squadPlayers.map((p) => [p.id, p])), [squadPlayers]);

  const placedLocation = useMemo(() => {
    const map = new Map();
    xiSlots.forEach((id, idx) => {
      if (id) map.set(id, `#${idx + 1}`);
    });
    if (impactSlot) map.set(impactSlot, 'IMPACT');
    return map;
  }, [xiSlots, impactSlot]);

  const assignPlayerToSlot = (playerId, targetType, targetIndex = null) => {
    if (!playerId || !squadIds.has(playerId)) return;

    // Find if player is already placed somewhere so we can swap cleanly
    const prevXiIdx = xiSlots.findIndex((id) => id === playerId);
    const wasImpact = impactSlot === playerId;
    const displacedId = targetType === 'xi' ? xiSlots[targetIndex] : impactSlot;

    const nextXi = [...xiSlots];
    let nextImpact = impactSlot;

    if (prevXiIdx !== -1) nextXi[prevXiIdx] = displacedId || null;
    if (wasImpact) nextImpact = displacedId || null;

    if (targetType === 'xi') {
      nextXi[targetIndex] = playerId;
    } else {
      nextImpact = playerId;
    }

    setXiSlots(nextXi);
    setImpactSlot(nextImpact);
    setSelectedPlayerId(null);
  };

  const clearSlot = (targetType, targetIndex = null) => {
    if (targetType === 'xi') {
      setXiSlots((prev) => prev.map((id, i) => (i === targetIndex ? null : id)));
    } else {
      setImpactSlot(null);
    }
  };

  const handleAutoFill = () => {
    const filled = squadPlayers.slice(0, 11).map((p) => p.id);
    while (filled.length < 11) filled.push(null);
    setXiSlots(filled);
    setImpactSlot(squadPlayers[11]?.id || null);
  };

  const handleClearAll = () => {
    setXiSlots(Array(11).fill(null));
    setImpactSlot(null);
  };

  const onDragStart = (e, playerId) => {
    e.dataTransfer.setData('text/plain', playerId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const onDropOnSlot = (e, targetType, targetIndex = null) => {
    e.preventDefault();
    setDragOverTarget(null);
    const playerId = e.dataTransfer.getData('text/plain');
    if (playerId) {
      assignPlayerToSlot(playerId, targetType, targetIndex);
    }
  };

  const xiFilledPlayers = xiSlots.map((id) => (id ? playerById.get(id) : null)).filter(Boolean);
  const impactPlayer = impactSlot ? playerById.get(impactSlot) : null;
  const xiOverseasCount = xiFilledPlayers.filter((p) => p.is_overseas).length;
  const roleCounts = xiFilledPlayers.reduce(
    (acc, p) => {
      acc[p.role] = (acc[p.role] || 0) + 1;
      return acc;
    },
    { Batsman: 0, WK: 0, 'All-rounder': 0, Bowler: 0 }
  );

  const filteredSquad = squadPlayers.filter((p) => roleFilter === 'All' || p.role === roleFilter);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[92vh] rounded-3xl border border-white/15 bg-slate-900 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 bg-slate-950/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <TeamBadge team={team} size="md" />
            <div>
              <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                <span>{team.name} — Playing XI &amp; Impact Player</span>
              </h2>
              <p className="text-xs text-slate-400">
                Drag players from your current squad into the 11 lineup boxes + 1 Impact slot (or click a player then click a box)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAutoFill}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600/80 hover:bg-indigo-500 text-xs font-bold text-white cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" /> Auto-Fill
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-900/60 text-xs font-bold text-slate-300 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Clear
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Balance Strip */}
        <div className="px-5 py-2.5 border-b border-white/10 bg-slate-900/90 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-bold">
              XI: {xiFilledPlayers.length} / 11
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-400/30 text-purple-300 font-bold">
              Impact: {impactPlayer ? '1 / 1' : '0 / 1'}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg border font-bold inline-flex items-center gap-1 ${
                xiOverseasCount > 4
                  ? 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                  : 'bg-amber-500/15 border-amber-400/30 text-amber-300'
              }`}
            >
              {xiOverseasCount > 4 && <AlertTriangle className="w-3.5 h-3.5" />}
              Overseas in XI: {xiOverseasCount} / 4
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300">BAT: {roleCounts.Batsman}</span>
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">WK: {roleCounts.WK}</span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">AR: {roleCounts['All-rounder']}</span>
            <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300">BOWL: {roleCounts.Bowler}</span>
          </div>
        </div>

        {/* Body: Left Squad + Right 11 Boxes + Impact Box */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* LEFT: Current Squad */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col overflow-hidden bg-slate-950/40">
            <div className="p-3.5 border-b border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-amber-400" />
                  Current Squad ({squadPlayers.length})
                </h3>
                {selectedPlayerId && (
                  <span className="text-[11px] text-amber-300 font-semibold animate-pulse">
                    Now click any empty box →
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['All', 'Batsman', 'WK', 'All-rounder', 'Bowler'].map((rf) => (
                  <button
                    key={rf}
                    type="button"
                    onClick={() => setRoleFilter(rf)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      roleFilter === rf
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {rf}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[34vh] lg:max-h-none">
              {filteredSquad.length === 0 ? (
                <div className="text-center py-10 text-xs text-slate-500">
                  No players in your squad for this filter yet.
                </div>
              ) : (
                filteredSquad.map((player) => {
                  const placed = placedLocation.get(player.id);
                  const isSelected = selectedPlayerId === player.id;
                  return (
                    <div
                      key={player.id}
                      draggable
                      onDragStart={(e) => onDragStart(e, player.id)}
                      onClick={() => setSelectedPlayerId(isSelected ? null : player.id)}
                      className={`group flex items-center justify-between gap-2.5 p-2.5 rounded-xl border transition cursor-grab active:cursor-grabbing ${
                        isSelected
                          ? 'border-amber-400 bg-amber-500/15'
                          : placed
                          ? 'border-emerald-500/30 bg-emerald-950/20 opacity-75 hover:opacity-100'
                          : 'border-white/10 bg-slate-900/80 hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <GripVertical className="w-4 h-4 text-slate-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                            <span>{player.name}</span>
                            {player.is_overseas ? (
                              <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[9px] font-extrabold">
                                OS
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span
                              className={`px-1.5 py-0.2 rounded border text-[10px] font-semibold ${
                                ROLE_COLORS[player.role] || 'bg-slate-800 text-slate-300 border-white/10'
                              }`}
                            >
                              {player.role}
                            </span>
                            <span className="text-[10px] text-slate-400 font-semibold">
                              {formatCr(player.sold_price || player.base_price)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {placed && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-black shrink-0">
                          {placed}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT: 11 Playing XI Boxes + 1 Impact Player Box */}
          <div className="lg:col-span-7 overflow-y-auto p-4 space-y-4">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300 mb-2.5">
                Starting Playing XI (Drag &amp; Drop into Slots 1–11)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {xiSlots.map((playerId, idx) => {
                  const player = playerId ? playerById.get(playerId) : null;
                  const targetKey = `xi-${idx}`;
                  const isOver = dragOverTarget === targetKey;

                  return (
                    <div
                      key={idx}
                      draggable={Boolean(player)}
                      onDragStart={(e) => player && onDragStart(e, player.id)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverTarget(targetKey);
                      }}
                      onDragLeave={() => setDragOverTarget(null)}
                      onDrop={(e) => onDropOnSlot(e, 'xi', idx)}
                      onClick={() => {
                        if (selectedPlayerId) assignPlayerToSlot(selectedPlayerId, 'xi', idx);
                      }}
                      className={`relative flex items-center justify-between gap-2 p-2.5 rounded-xl border-2 transition min-h-[58px] ${
                        isOver
                          ? 'border-amber-400 bg-amber-500/20 scale-[1.01]'
                          : player
                          ? 'border-emerald-400/40 bg-slate-800/80 cursor-grab active:cursor-grabbing'
                          : selectedPlayerId
                          ? 'border-dashed border-amber-400/60 bg-amber-500/5 hover:bg-amber-500/15 cursor-pointer'
                          : 'border-dashed border-white/15 bg-slate-950/50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                            player ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {idx + 1}
                        </div>

                        {player ? (
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-white truncate flex items-center gap-1.5">
                              <span>{player.name}</span>
                              {player.is_overseas ? (
                                <span className="px-1 rounded bg-amber-500/25 text-amber-300 text-[9px] font-black">
                                  OS
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[10px] text-slate-400 font-semibold">
                              {player.role} • {SLOT_HINTS[idx]}
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div className="text-xs font-semibold text-slate-400">{SLOT_HINTS[idx]}</div>
                            <div className="text-[10px] text-slate-600">Drop player here</div>
                          </div>
                        )}
                      </div>

                      {player && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            clearSlot('xi', idx);
                          }}
                          title="Remove from slot"
                          className="p-1 rounded-lg bg-slate-900/80 hover:bg-rose-600/80 text-slate-400 hover:text-white transition cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 12th Box: Impact Player */}
            <div className="pt-2 border-t border-white/10">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-purple-300 mb-2 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                Impact Player Substitute (Slot 12)
              </h3>
              <div
                draggable={Boolean(impactPlayer)}
                onDragStart={(e) => impactPlayer && onDragStart(e, impactPlayer.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverTarget('impact');
                }}
                onDragLeave={() => setDragOverTarget(null)}
                onDrop={(e) => onDropOnSlot(e, 'impact')}
                onClick={() => {
                  if (selectedPlayerId) assignPlayerToSlot(selectedPlayerId, 'impact');
                }}
                className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border-2 transition ${
                  dragOverTarget === 'impact'
                    ? 'border-amber-400 bg-amber-500/20'
                    : impactPlayer
                    ? 'border-purple-400/60 bg-gradient-to-r from-purple-950/60 to-indigo-950/60 cursor-grab active:cursor-grabbing'
                    : selectedPlayerId
                    ? 'border-dashed border-purple-400/70 bg-purple-500/10 cursor-pointer'
                    : 'border-dashed border-purple-400/35 bg-purple-950/20'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="px-2.5 py-1.5 rounded-xl bg-gradient-to-br from-purple-500 to-amber-500 text-slate-950 text-[11px] font-black shrink-0">
                    IMPACT
                  </div>
                  {impactPlayer ? (
                    <div className="min-w-0">
                      <div className="text-sm font-black text-white truncate flex items-center gap-1.5">
                        <span>{impactPlayer.name}</span>
                        {impactPlayer.is_overseas ? (
                          <span className="px-1.5 py-0.2 rounded bg-amber-500/25 text-amber-300 text-[10px] font-black">
                            OS
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs text-purple-200/80 font-semibold">
                        {impactPlayer.role} • {formatCr(impactPlayer.sold_price || impactPlayer.base_price)}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="text-xs font-bold text-purple-200">Drop Impact Player Here</div>
                      <div className="text-[11px] text-purple-300/60">
                        Tactical 12th player for batting/bowling substitution
                      </div>
                    </div>
                  )}
                </div>

                {impactPlayer && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      clearSlot('impact');
                    }}
                    title="Remove Impact Player"
                    className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-rose-600/80 text-slate-300 hover:text-white transition cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
