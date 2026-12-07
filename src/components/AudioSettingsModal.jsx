import React, { useState } from 'react';
import {
  X,
  Upload,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Shuffle,
  Scissors,
  Trash2,
  ChevronDown,
  ChevronUp,
  Plus,
} from 'lucide-react';
import { soundFx } from '../utils/soundFx';

export default function AudioSettingsModal({ teams, onClose, onSettingsChange }) {
  const [settings, setSettings] = useState(() => soundFx.getSettings());
  const [expandedKey, setExpandedKey] = useState('DRAW');
  const [msg, setMsg] = useState('');

  const update = (patch) => {
    const next = soundFx.updateSettings(patch);
    setSettings({ ...next });
    if (onSettingsChange) onSettingsChange(next);
  };

  const updateSlot = (slotKey, nextConfig) => {
    const next = soundFx.updateSlotConfig(slotKey, nextConfig);
    setSettings({ ...next });
    soundFx.preloadAll();
  };

  const resetSlot = (slotKey, label) => {
    const next = soundFx.resetSlotConfig(slotKey);
    setSettings({ ...next });
    setMsg(`Reset ${label} to defaults.`);
  };

  const handleAddClip = (slotKey, label, file) => {
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setMsg('Please choose an audio file under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const cfg = soundFx.getSlotConfig(slotKey);
      const nextClips = [
        ...(cfg.clips || []),
        {
          id: `${slotKey}-${Date.now()}`,
          name: file.name,
          src: reader.result,
          startSec: 0,
          durationSec: 0,
        },
      ];
      updateSlot(slotKey, { ...cfg, clips: nextClips });
      setExpandedKey(slotKey);
      setMsg(`Added "${file.name}" to ${label}.`);
    };
    reader.readAsDataURL(file);
  };

  const toggleShuffle = (slotKey) => {
    const cfg = soundFx.getSlotConfig(slotKey);
    updateSlot(slotKey, { ...cfg, shuffle: !cfg.shuffle });
  };

  const updateClipTrim = (slotKey, clipId, field, value) => {
    const cfg = soundFx.getSlotConfig(slotKey);
    const num = Math.max(0, Number(value) || 0);
    const nextClips = cfg.clips.map((c) => (c.id === clipId ? { ...c, [field]: num } : c));
    updateSlot(slotKey, { ...cfg, clips: nextClips });
  };

  const removeClip = (slotKey, clipId) => {
    const cfg = soundFx.getSlotConfig(slotKey);
    const nextClips = cfg.clips.filter((c) => c.id !== clipId);
    updateSlot(slotKey, { ...cfg, clips: nextClips });
  };

  const toggleRow = (label, desc, field) => (
    <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/70 border border-white/10 cursor-pointer">
      <div>
        <div className="text-sm font-bold text-white">{label}</div>
        <div className="text-[11px] text-slate-400">{desc}</div>
      </div>
      <input
        type="checkbox"
        checked={Boolean(settings[field])}
        onChange={(e) => update({ [field]: e.target.checked })}
        className="w-4 h-4 accent-amber-500 cursor-pointer"
      />
    </label>
  );

  const renderSlotCard = (slotKey, label, testFn) => {
    const cfg = soundFx.getSlotConfig(slotKey);
    const isExpanded = expandedKey === slotKey;
    const isCustomized = Boolean(settings.slots?.[slotKey]);

    return (
      <div key={slotKey} className="rounded-2xl bg-slate-950/70 border border-white/10 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <button
            type="button"
            onClick={() => setExpandedKey(isExpanded ? null : slotKey)}
            className="flex items-center gap-2 text-left cursor-pointer"
          >
            {isExpanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                {label}
                <span className="px-1.5 py-0.5 rounded bg-white/10 text-slate-300 text-[10px]">
                  {cfg.clips.length} clip{cfg.clips.length === 1 ? '' : 's'}
                </span>
                {isCustomized && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px]">
                    Edited
                  </span>
                )}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5 flex-wrap">
            {cfg.clips.length > 1 && (
              <button
                type="button"
                onClick={() => toggleShuffle(slotKey)}
                title={cfg.shuffle ? 'Shuffle ON (random order)' : 'Shuffle OFF (in-order)'}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  cfg.shuffle
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                <Shuffle className="w-3 h-3" /> {cfg.shuffle ? 'Shuffle' : 'Order'}
              </button>
            )}
            <button
              type="button"
              onClick={testFn}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-emerald-300 cursor-pointer"
            >
              <Play className="w-3 h-3" /> Test
            </button>
            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer">
              <Plus className="w-3 h-3" /> Add
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => handleAddClip(slotKey, label, e.target.files?.[0])}
                className="hidden"
              />
            </label>
            {isCustomized && (
              <button
                type="button"
                onClick={() => resetSlot(slotKey, label)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-slate-300 cursor-pointer"
                title="Reset to default"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Expanded Playlist: View all clips + Trim & Duration per clip */}
        {isExpanded && (
          <div className="border-t border-white/10 bg-slate-900/60 p-3 space-y-2">
            {cfg.clips.length === 0 ? (
              <div className="text-xs text-slate-500 italic">
                No audio clips assigned (uses built-in synth chime).
              </div>
            ) : (
              cfg.clips.map((clip, idx) => (
                <div
                  key={clip.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950/80 border border-white/5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[10px] font-black text-slate-500">#{idx + 1}</span>
                    <span className="font-semibold text-slate-200 truncate max-w-[160px]" title={clip.name}>
                      {clip.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Scissors className="w-3 h-3 text-amber-400" />
                      Start(s):
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={clip.startSec ?? 0}
                        onChange={(e) => updateClipTrim(slotKey, clip.id, 'startSec', e.target.value)}
                        className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-white/15 text-white text-[11px]"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      Dur(s):
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        placeholder="Full"
                        value={clip.durationSec ?? 0}
                        onChange={(e) => updateClipTrim(slotKey, clip.id, 'durationSec', e.target.value)}
                        title="0 = play full clip"
                        className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-white/15 text-white text-[11px]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => soundFx.playClipObject(clip)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 cursor-pointer"
                      title="Play this clip"
                    >
                      <Play className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeClip(slotKey, clip.id)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-rose-300 cursor-pointer"
                      title="Remove clip"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  };

  const eventRows = [
    { key: 'START', label: 'Auction Start / Team Join', test: () => soundFx.playStartAuction() },
    { key: 'DRAW', label: 'Player Drawn (Enter for Bid)', test: () => soundFx.playDraw() },
    { key: 'SOLD', label: 'Player Sold', test: () => soundFx.playSold() },
    { key: 'UNSOLD_SOLD', label: 'Unsold-List Player Sold', test: () => soundFx.playUnsoldSold() },
    { key: 'UNSOLD', label: 'Player Unsold', test: () => soundFx.playUnsold() },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl border border-white/15 bg-slate-900 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-950/70">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-amber-400" />
            <h3 className="text-lg font-black text-white">Audio Playlist, Trim &amp; Mute Settings</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {msg && (
            <div className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
              {msg}
            </div>
          )}

          {/* Mute Controls */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Mute Controls
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {toggleRow('Mute All Sounds', 'Silences every auction sound effect', 'muteAll')}
              {toggleRow('Mute Bid Sounds', 'Silence team & floor bid audio', 'muteBids')}
              {toggleRow('Mute Sold Sounds', 'Silence hammer / sold celebration audio', 'muteSold')}
              {toggleRow('Mute Unsold Sounds', 'Silence unsold player audio', 'muteUnsold')}
              {toggleRow('Mute Start & Set Sounds', 'Silence auction start & draw chimes', 'muteSystem')}
              {toggleRow('Use Minimal Synth Chimes', 'Replace MP3 clips with short soft tones', 'useSynthOnly')}
            </div>
          </div>

          {/* Event Playlists */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Event Audio Playlists (Click to View, Trim &amp; Shuffle)
            </div>
            <div className="space-y-2">
              {eventRows.map((row) => renderSlotCard(row.key, row.label, row.test))}
            </div>
          </div>

          {/* Team Bid Playlists */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Team Bid Audio Playlists
            </div>
            <div className="space-y-2">
              {teams.map((t) =>
                renderSlotCard(`BID_${t.short_code}`, `${t.short_code} — ${t.name}`, () =>
                  soundFx.playBid(t.short_code, { local: false })
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
