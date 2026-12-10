import React, { useEffect, useMemo, useState } from 'react';
import { X, GripVertical, Download, RotateCcw, Shield, Zap, AlertTriangle, Search } from 'lucide-react';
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

const SLOT_DEFAULT_ROLES = [
  'Batsman',
  'Batsman',
  'Batsman',
  'Batsman',
  'Batsman',
  'WK',
  'All-rounder',
  'All-rounder',
  'Bowler',
  'Bowler',
  'Bowler',
];

const SHORT_ROLE_OPTIONS = [
  { key: 'Batsman', label: 'BAT' },
  { key: 'WK', label: 'WK' },
  { key: 'All-rounder', label: 'AR' },
  { key: 'Bowler', label: 'BOWL' },
];

function normalizeRole(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'retained') return null;
  if (s.includes('wk') || s.includes('keeper')) return 'WK';
  if (s.includes('all') || s === 'ar') return 'All-rounder';
  if (s.includes('bowl') || s.includes('pacer') || s.includes('spin')) return 'Bowler';
  if (s.includes('bat')) return 'Batsman';
  return null;
}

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

  const [customRoles, setCustomRoles] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      return saved?.customRoles && typeof saved.customRoles === 'object' ? saved.customRoles : {};
    } catch {
      return {};
    }
  });

  const [captainId, setCaptainId] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || 'null')?.captainId || null;
    } catch {
      return null;
    }
  });
  const [viceCaptainId, setViceCaptainId] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || 'null')?.viceCaptainId || null;
    } catch {
      return null;
    }
  });
  const [wicketKeeperId, setWicketKeeperId] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || 'null')?.wicketKeeperId || null;
    } catch {
      return null;
    }
  });

  const [roleFilter, setRoleFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [dragOverTarget, setDragOverTarget] = useState(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState(null);

  // Clean out any player IDs no longer in the team's squad (e.g., traded/released/undone)
  useEffect(() => {
    setXiSlots((prev) => prev.map((id) => (id && squadIds.has(id) ? id : null)));
    setImpactSlot((prev) => (prev && squadIds.has(prev) ? prev : null));
    setCaptainId((prev) => (prev && squadIds.has(prev) ? prev : null));
    setViceCaptainId((prev) => (prev && squadIds.has(prev) ? prev : null));
    setWicketKeeperId((prev) => (prev && squadIds.has(prev) ? prev : null));
  }, [squadIds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ xiSlots, impactSlot, customRoles, captainId, viceCaptainId, wicketKeeperId })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [storageKey, xiSlots, impactSlot, customRoles, captainId, viceCaptainId, wicketKeeperId]);

  const getEffectiveRole = (player, xiIndex = null) => {
    if (!player) return 'Batsman';
    if (customRoles[player.id]) return customRoles[player.id];
    const fromDb = normalizeRole(player.role) || normalizeRole(player.stats?.Role || player.stats?.role);
    if (fromDb) return fromDb;
    if (xiIndex != null && SLOT_DEFAULT_ROLES[xiIndex]) return SLOT_DEFAULT_ROLES[xiIndex];
    return null;
  };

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
      const removedId = xiSlots[targetIndex];
      setXiSlots((prev) => prev.map((id, i) => (i === targetIndex ? null : id)));
      if (removedId) {
        if (captainId === removedId) setCaptainId(null);
        if (viceCaptainId === removedId) setViceCaptainId(null);
        if (wicketKeeperId === removedId) setWicketKeeperId(null);
      }
    } else {
      setImpactSlot(null);
    }
  };

  const toggleLeadership = (kind, playerId) => {
    if (kind === 'C') {
      setCaptainId((prev) => (prev === playerId ? null : playerId));
      if (viceCaptainId === playerId) setViceCaptainId(null);
    } else if (kind === 'VC') {
      setViceCaptainId((prev) => (prev === playerId ? null : playerId));
      if (captainId === playerId) setCaptainId(null);
    } else if (kind === 'WK') {
      setWicketKeeperId((prev) => (prev === playerId ? null : playerId));
    }
  };

  const handleExportJpg = () => {
    const width = 1080;
    const height = 1320;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const primary = team.primary_color || '#1d4ed8';
    const secondary = team.secondary_color || '#fbbf24';

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#020617');
    bg.addColorStop(0.55, '#0f172a');
    bg.addColorStop(1, '#020617');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Top accent bar
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, width, 12);

    // Header box
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.beginPath();
    ctx.roundRect(40, 36, width - 80, 124, 20);
    ctx.fill();
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Team short code badge
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.roundRect(64, 58, 84, 80, 16);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(team.short_code || 'XI', 106, 98);

    // Title
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${team.name}`, 170, 92);

    ctx.fillStyle = secondary;
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `PLAYING XI + IMPACT PLAYER  •  XI: ${xiFilledPlayers.length}/11  •  OS: ${xiOverseasCount}/4`,
      170,
      128
    );

    // Draw 11 XI slots in 2 columns (6 left, 5 right + summary)
    const startY = 188;
    const colW = 485;
    const rowH = 148;
    const gapX = 30;
    const gapY = 16;

    for (let i = 0; i < 11; i++) {
      const col = i < 6 ? 0 : 1;
      const row = i < 6 ? i : i - 6;
      const x = 40 + col * (colW + gapX);
      const y = startY + row * (rowH + gapY);
      const pl = xiSlots[i] ? playerById.get(xiSlots[i]) : null;

      ctx.fillStyle = pl ? 'rgba(30, 41, 59, 0.92)' : 'rgba(15, 23, 42, 0.65)';
      ctx.beginPath();
      ctx.roundRect(x, y, colW, rowH, 16);
      ctx.fill();
      ctx.strokeStyle = pl ? 'rgba(52, 211, 153, 0.55)' : 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Number badge
      ctx.fillStyle = pl ? '#10b981' : '#334155';
      ctx.beginPath();
      ctx.roundRect(x + 18, y + 46, 52, 52, 12);
      ctx.fill();
      ctx.fillStyle = pl ? '#020617' : '#cbd5e1';
      ctx.font = '900 24px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), x + 44, y + 72);

      // Player info
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 15px system-ui, -apple-system, sans-serif';
      ctx.fillText(SLOT_HINTS[i].toUpperCase(), x + 88, y + 44);

      if (pl) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 24px system-ui, -apple-system, sans-serif';
        const tags = [];
        if (pl.id === captainId) tags.push('C');
        if (pl.id === viceCaptainId) tags.push('VC');
        if (pl.id === wicketKeeperId) tags.push('WK');
        if (pl.is_overseas) tags.push('OS');
        const label = tags.length > 0 ? `${pl.name} (${tags.join(', ')})` : pl.name;
        ctx.fillText(label.slice(0, 28), x + 88, y + 82);

        ctx.fillStyle = '#38bdf8';
        ctx.font = '700 17px system-ui, -apple-system, sans-serif';
        ctx.fillText(`${getEffectiveRole(pl, i)}  •  ${formatCr(pl.sold_price || pl.base_price)}`, x + 88, y + 114);
      } else {
        ctx.fillStyle = '#475569';
        ctx.font = '700 22px system-ui, -apple-system, sans-serif';
        ctx.fillText('Empty Slot', x + 88, y + 86);
      }
    }

    // Impact Player Box in bottom right (column 2, row 6)
    const impX = 40 + (colW + gapX);
    const impY = startY + 5 * (rowH + gapY);
    ctx.fillStyle = 'rgba(88, 28, 135, 0.35)';
    ctx.beginPath();
    ctx.roundRect(impX, impY, colW, rowH, 16);
    ctx.fill();
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.roundRect(impX + 18, impY + 46, 86, 52, 12);
    ctx.fill();
    ctx.fillStyle = '#020617';
    ctx.font = '900 18px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('IMPACT', impX + 61, impY + 72);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#e9d5ff';
    ctx.font = '800 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('IMPACT PLAYER (SLOT 12)', impX + 120, impY + 44);

    if (impactPlayer) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 24px system-ui, -apple-system, sans-serif';
      const impLabel = impactPlayer.is_overseas ? `${impactPlayer.name} (OS)` : impactPlayer.name;
      ctx.fillText(impLabel.slice(0, 22), impX + 120, impY + 82);

      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 17px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `${getEffectiveRole(impactPlayer) || impactPlayer.role}  •  ${formatCr(impactPlayer.sold_price || impactPlayer.base_price)}`,
        impX + 120,
        impY + 114
      );
    } else {
      ctx.fillStyle = '#a78bfa';
      ctx.font = '700 20px system-ui, -apple-system, sans-serif';
      ctx.fillText('Not Selected', impX + 120, impY + 86);
    }

    // Footer
    ctx.fillStyle = '#64748b';
    ctx.font = '700 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `DSEC AUCTION  •  BAT: ${roleCounts.Batsman}   WK: ${roleCounts.WK}   AR: ${roleCounts['All-rounder']}   BOWL: ${roleCounts.Bowler}`,
      width / 2,
      height - 34
    );

    const link = document.createElement('a');
    link.download = `${(team.short_code || 'TEAM').toUpperCase()}_Playing_XI.jpg`;
    link.href = canvas.toDataURL('image/jpeg', 0.95);
    link.click();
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
  const roleCounts = xiSlots.reduce(
    (acc, id, idx) => {
      const pl = id ? playerById.get(id) : null;
      if (!pl) return acc;
      const role = getEffectiveRole(pl, idx) || 'Batsman';
      acc[role] = (acc[role] || 0) + 1;
      return acc;
    },
    { Batsman: 0, WK: 0, 'All-rounder': 0, Bowler: 0 }
  );

  const trimmedSearch = searchQuery.trim().toLowerCase();
  const filteredSquad = squadPlayers.filter((p) => {
    const effRole = getEffectiveRole(p) || p.role;
    const matchesRole = roleFilter === 'All' || effRole === roleFilter;
    const matchesSearch =
      !trimmedSearch ||
      p.name.toLowerCase().includes(trimmedSearch) ||
      String(effRole).toLowerCase().includes(trimmedSearch);
    return matchesRole && matchesSearch;
  });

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
              onClick={handleExportJpg}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-black text-slate-950 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export JPG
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
            {captainId && playerById.get(captainId) && (
              <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300">
                👑 C: {playerById.get(captainId).name}
              </span>
            )}
            {viceCaptainId && playerById.get(viceCaptainId) && (
              <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-300">
                ⭐ VC: {playerById.get(viceCaptainId).name}
              </span>
            )}
            {wicketKeeperId && playerById.get(wicketKeeperId) && (
              <span className="px-2 py-0.5 rounded bg-teal-500/20 border border-teal-400/40 text-teal-300">
                🧤 WK: {playerById.get(wicketKeeperId).name}
              </span>
            )}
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
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search squad players by name or role..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-900 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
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
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            {(() => {
                              const effRole = getEffectiveRole(player);
                              return (
                                <span
                                  className={`px-1.5 py-0.2 rounded border text-[10px] font-semibold ${
                                    ROLE_COLORS[effRole] || 'bg-slate-800 text-slate-300 border-white/10'
                                  }`}
                                >
                                  {effRole || player.role}
                                </span>
                              );
                            })()}
                            <span className="text-[10px] text-slate-400 font-semibold">
                              {formatCr(player.sold_price || player.base_price)}
                            </span>
                            {!normalizeRole(player.role) && (
                              <div className="flex items-center gap-0.5 ml-1" onClick={(e) => e.stopPropagation()}>
                                {SHORT_ROLE_OPTIONS.map((opt) => (
                                  <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() =>
                                      setCustomRoles((prev) => ({ ...prev, [player.id]: opt.key }))
                                    }
                                    className={`px-1 py-0.2 rounded text-[9px] font-black cursor-pointer ${
                                      customRoles[player.id] === opt.key
                                        ? 'bg-amber-500 text-slate-950'
                                        : 'bg-slate-800 text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            )}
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
                              {getEffectiveRole(player, idx)} • {SLOT_HINTS[idx]}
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
                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => toggleLeadership('C', player.id)}
                            title="Assign Captain (C)"
                            className={`px-1.5 py-0.5 rounded text-[10px] font-black cursor-pointer transition ${
                              captainId === player.id
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-slate-900/80 text-slate-400 hover:text-amber-300'
                            }`}
                          >
                            C
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleLeadership('VC', player.id)}
                            title="Assign Vice-Captain (VC)"
                            className={`px-1.5 py-0.5 rounded text-[10px] font-black cursor-pointer transition ${
                              viceCaptainId === player.id
                                ? 'bg-sky-400 text-slate-950'
                                : 'bg-slate-900/80 text-slate-400 hover:text-sky-300'
                            }`}
                          >
                            VC
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleLeadership('WK', player.id)}
                            title="Assign Wicket-Keeper (WK)"
                            className={`px-1.5 py-0.5 rounded text-[10px] font-black cursor-pointer transition ${
                              wicketKeeperId === player.id
                                ? 'bg-teal-400 text-slate-950'
                                : 'bg-slate-900/80 text-slate-400 hover:text-teal-300'
                            }`}
                          >
                            WK
                          </button>
                          <button
                            type="button"
                            onClick={() => clearSlot('xi', idx)}
                            title="Remove from slot"
                            className="p-1 rounded-lg bg-slate-900/80 hover:bg-rose-600/80 text-slate-400 hover:text-white transition cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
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
