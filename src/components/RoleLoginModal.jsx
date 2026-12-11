import React, { useState, useEffect } from 'react';
import { Shield, Users, Eye, Lock, Calendar, Gavel, Layers, Sparkles } from 'lucide-react';
import TeamBadge from './TeamBadge';
import { formatCr } from '../utils/formatPrice';

function getClientId() {
  let cid = sessionStorage.getItem('dsec_client_id');
  if (!cid) {
    cid = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2);
    sessionStorage.setItem('dsec_client_id', cid);
  }
  return cid;
}

export default function RoleLoginModal({
  teams: initialTeams,
  seasons = [],
  activeSeason,
  workspaces = [],
  workspaceId = 'default',
  onWorkspaceChange,
  onLogin,
  onStartDemo,
}) {
  const [selectedSeasonId, setSelectedSeasonId] = useState(
    activeSeason?.id || seasons[0]?.id || ''
  );
  const [teams, setTeams] = useState(initialTeams || []);
  const [selectedRole, setSelectedRole] = useState('auctioneer');
  const [selectedTeamId, setSelectedTeamId] = useState(initialTeams[0]?.id || '');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setTeams(initialTeams || []);
    setSelectedTeamId(initialTeams[0]?.id || '');
  }, [initialTeams, workspaceId]);

  useEffect(() => {
    if (activeSeason?.id) {
      setSelectedSeasonId(activeSeason.id);
    } else if (seasons[0]?.id) {
      setSelectedSeasonId(seasons[0].id);
    }
  }, [activeSeason, seasons, workspaceId]);

  const handleSeasonSelect = async (seasonId) => {
    setSelectedSeasonId(seasonId);
    setError('');
    try {
      const res = await fetch(
        `/api/state?workspace=${encodeURIComponent(workspaceId)}&seasonId=${encodeURIComponent(seasonId)}`
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.teams)) {
        setTeams(data.teams);
        setSelectedTeamId(data.teams[0]?.id || '');
      }
    } catch {
      // ignore preview error
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const clientId = getClientId();
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-workspace-id': workspaceId },
        body: JSON.stringify({
          role: selectedRole,
          teamId: selectedRole === 'team' ? selectedTeamId || teams[0]?.id : undefined,
          pin,
          clientId,
          seasonId: selectedSeasonId || undefined,
          workspaceId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed');
      onLogin({
        role: data.role,
        teamId: data.teamId || null,
        memberSlot: data.memberSlot || null,
        workspaceId: data.workspaceId || workspaceId,
        token: data.token,
        clientId,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-genz-canvas p-4">
      <div className="w-full max-w-lg genz-card rounded-3xl p-8 shadow-2xl animate-card-enter">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#f59e0b]/15 border border-[#f59e0b]/30 text-[#fbbf24] text-xs font-semibold tracking-widest uppercase mb-3">
            <span>IPL-Style Live Player Auction</span>
          </div>
          <h1 className="text-4xl font-black tracking-tight text-white inline-flex items-center justify-center gap-3">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl genz-btn-lime shadow-lg">
              <Gavel className="w-6 h-6" />
            </span>
            <span>
              DSEC <span className="text-[#fbbf24]">AUCTION</span>
            </span>
          </h1>
          <p className="text-slate-400 text-sm mt-2">Select your room, season &amp; role to enter</p>
        </div>

        {workspaces.length > 1 && (
          <div className="mb-4">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#fbbf24]" />
              Select Auction Room / Set
            </label>
            <select
              value={workspaceId}
              onChange={(e) => {
                setError('');
                setPin('');
                onWorkspaceChange?.(e.target.value);
              }}
              className="w-full px-4 py-2.5 rounded-xl bg-[#0f172a] border border-white/15 text-sm font-semibold text-white focus:outline-none focus:border-[#f43f5e] cursor-pointer"
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id} className="bg-slate-900 text-white">
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {seasons.length > 0 && (
          <div className="mb-5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#fbbf24]" />
              Select Auction Season / Year
            </label>
            <select
              value={selectedSeasonId || ''}
              onChange={(e) => handleSeasonSelect(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-[#0f172a] border border-white/15 text-sm font-semibold text-white focus:outline-none focus:border-[#f43f5e] cursor-pointer"
            >
              {seasons.map((s) => (
                <option key={s.id} value={s.id} className="bg-slate-900 text-white">
                  {s.name}{activeSeason?.id === s.id ? ' (Active)' : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3 mb-6">
          <button
            type="button"
            onClick={() => {
              setSelectedRole('auctioneer');
              setPin('');
              setError('');
            }}
            className={`p-3.5 rounded-2xl border text-center transition cursor-pointer ${
              selectedRole === 'auctioneer'
                ? 'border-[#fbbf24] bg-[#f59e0b]/15 text-[#ededed] shadow-md'
                : 'border-white/10 bg-white/5 text-slate-300 hover:border-[#fbbf24]/40'
            }`}
          >
            <Shield className={`w-5 h-5 mx-auto mb-1.5 ${selectedRole === 'auctioneer' ? 'text-[#fbbf24]' : 'text-[#a1a1aa]'}`} />
            <div className="text-xs font-bold">Auctioneer</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedRole('team');
              setPin('');
              setError('');
              if (!selectedTeamId && teams[0]) setSelectedTeamId(teams[0].id);
            }}
            className={`p-3.5 rounded-2xl border text-center transition cursor-pointer ${
              selectedRole === 'team'
                ? 'border-[#fbbf24] bg-[#f59e0b]/15 text-[#ededed] shadow-md'
                : 'border-white/10 bg-white/5 text-slate-300 hover:border-[#fbbf24]/40'
            }`}
          >
            <Users className={`w-5 h-5 mx-auto mb-1.5 ${selectedRole === 'team' ? 'text-[#fbbf24]' : 'text-[#a1a1aa]'}`} />
            <div className="text-xs font-bold">Team Rep</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedRole('spectator');
              setPin('');
              setError('');
            }}
            className={`p-3.5 rounded-2xl border text-center transition cursor-pointer ${
              selectedRole === 'spectator'
                ? 'border-[#fbbf24] bg-[#f59e0b]/15 text-[#ededed] shadow-md'
                : 'border-white/10 bg-white/5 text-slate-300 hover:border-[#fbbf24]/40'
            }`}
          >
            <Eye className={`w-5 h-5 mx-auto mb-1.5 ${selectedRole === 'spectator' ? 'text-[#fbbf24]' : 'text-[#a1a1aa]'}`} />
            <div className="text-xs font-bold">Spectator</div>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {selectedRole === 'team' && (
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                Select Franchise Team
              </label>
              {teams.length === 0 ? (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-amber-200 text-xs">
                  No teams configured yet. Ask the Auctioneer to upload team data first.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 max-h-44 overflow-y-auto pr-1">
                  {teams.map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => setSelectedTeamId(t.id)}
                      className={`flex items-center gap-3 p-2.5 rounded-xl border text-left transition ${
                        (selectedTeamId || teams[0]?.id) === t.id
                          ? 'border-sky-400 bg-sky-500/15'
                          : 'border-white/10 bg-slate-800/60 hover:bg-slate-800'
                      }`}
                    >
                      <TeamBadge team={t} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-white truncate">{t.name}</div>
                        <div className="text-[11px] text-slate-400">
                          Purse: {formatCr(t.remaining_purse)} • Slots: {t.remaining_slots}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
              {selectedRole === 'auctioneer'
                ? 'Admin PIN'
                : selectedRole === 'team'
                ? 'Team Access PIN'
                : 'Spectator PIN'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Enter PIN"
                autoComplete="new-password"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0f172a] border border-white/15 text-white text-sm focus:outline-none focus:border-[#f43f5e]"
                required
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || (selectedRole === 'team' && teams.length === 0)}
            className="w-full py-3.5 rounded-full genz-btn-lime tracking-wide text-sm shadow-lg disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Verifying...' : 'Enter Auction Room'}
          </button>
        </form>

        {onStartDemo && (
          <div className="mt-6 pt-5 border-t border-white/10">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#fbbf24]">
                <Sparkles className="w-3.5 h-3.5" />
                Portfolio / LinkedIn Preview
              </span>
              <span className="text-[11px] text-slate-400">No PIN • Isolated Sandbox</span>
            </div>
            <button
              type="button"
              onClick={() => onStartDemo('auctioneer', teams[0]?.id)}
              className="w-full py-2.5 rounded-xl genz-btn-violet text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#fbbf24]" />
              Try Interactive Live Demo (No PIN Required)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
