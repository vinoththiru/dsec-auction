import React, { useState } from 'react';
import { X, Volume2, VolumeX, Upload, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { soundFx } from '../utils/soundFx';

export default function AudioSettingsModal({ teams, onClose, onSettingsChange }) {
  const [settings, setSettings] = useState(() => soundFx.getSettings());
  const [msg, setMsg] = useState('');

  const update = (patch) => {
    const next = soundFx.updateSettings(patch);
    setSettings(next);
    if (onSettingsChange) onSettingsChange(next);
  };

  const handleCustomUpload = (key, file) => {
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setMsg('Please choose an audio file under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const overrides = { ...(settings.customOverrides || {}), [key]: reader.result };
      update({ customOverrides: overrides });
      soundFx.preloadAll();
      setMsg(`Updated custom sound for ${key}.`);
    };
    reader.readAsDataURL(file);
  };

  const resetOverride = (key) => {
    const overrides = { ...(settings.customOverrides || {}) };
    delete overrides[key];
    update({ customOverrides: overrides });
    setMsg(`Reset ${key} to default.`);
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

  const eventRows = [
    { key: 'START', label: 'Auction Start / Team Join', preview: () => soundFx.playStartAuction() },
    { key: 'DRAW', label: 'Player Drawn (Enter for Bid)', preview: () => soundFx.playDraw() },
    { key: 'SOLD', label: 'Player Sold', preview: () => soundFx.playSold() },
    { key: 'UNSOLD_SOLD', label: 'Unsold-List Player Sold', preview: () => soundFx.playUnsoldSold() },
    { key: 'UNSOLD', label: 'Player Unsold', preview: () => soundFx.playUnsold() },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-3xl border border-white/15 bg-slate-900 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-950/70">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-amber-400" />
            <h3 className="text-lg font-black text-white">Audio &amp; Sound Settings</h3>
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

          {/* Event Audio Customization */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Customize Event Audio
            </div>
            <div className="space-y-2">
              {eventRows.map((row) => {
                const hasCustom = Boolean(settings.customOverrides?.[row.key]);
                return (
                  <div
                    key={row.key}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-950/70 border border-white/10"
                  >
                    <div className="text-xs font-bold text-white">
                      {row.label}{' '}
                      {hasCustom && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px]">
                          Custom
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={row.preview}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-emerald-300 cursor-pointer"
                      >
                        <Play className="w-3 h-3" /> Test
                      </button>
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer">
                        <Upload className="w-3 h-3" /> Change
                        <input
                          type="file"
                          accept="audio/*"
                          onChange={(e) => handleCustomUpload(row.key, e.target.files?.[0])}
                          className="hidden"
                        />
                      </label>
                      {hasCustom && (
                        <button
                          type="button"
                          onClick={() => resetOverride(row.key)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-slate-300 cursor-pointer"
                          title="Reset to default"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Per-Team Bid Audio Customization */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Customize Team Bid Audio
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {teams.map((t) => {
                const key = `BID_${t.short_code}`;
                const hasCustom = Boolean(settings.customOverrides?.[key]);
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950/70 border border-white/10"
                  >
                    <span className="text-xs font-bold text-white truncate">
                      {t.short_code}
                      {hasCustom && <span className="ml-1 text-[10px] text-amber-300">(Custom)</span>}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => soundFx.playBid(t.short_code, { local: false })}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 cursor-pointer"
                        title="Test bid audio"
                      >
                        <Play className="w-3 h-3" />
                      </button>
                      <label
                        className="p-1.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-white cursor-pointer"
                        title="Upload custom audio"
                      >
                        <Upload className="w-3 h-3" />
                        <input
                          type="file"
                          accept="audio/*"
                          onChange={(e) => handleCustomUpload(key, e.target.files?.[0])}
                          className="hidden"
                        />
                      </label>
                      {hasCustom && (
                        <button
                          type="button"
                          onClick={() => resetOverride(key)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-slate-300 cursor-pointer"
                          title="Reset to default"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
