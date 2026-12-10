import React, { useState, useEffect } from 'react';
import { Shield, Users, Eye, Lock, Calendar, Gavel, Layers } from 'lucide-react';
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
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-slate-900/90 backdrop-blur-xl p-8 shadow-2xl">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-bold tracking-widest uppercase mb-3">
            <span>🏏</span>
            <span>IPL-Style Live Player Auction</span>
            <span>🏆</span>
          </div>
          <h1 className="text-4xl font-black tracking-tight text-white inline-flex items-center justify-center gap-3">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-lg shadow-amber-500/25">
              <Gavel className="w-6 h-6" />
            </span>
            <span>
              DSEC <span className="text-amber-400">AUCTION</span>
            </span>
            <span className="text-3xl" aria-hidden="true">🏏</span>
          </h1>
          <p className="text-slate-400 text-sm mt-2">Select your season &amp; role to enter the auction room ⚡</p>
        </div>

        {workspaces.length > 1 && (
          <div className="mb-4">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-indigo-400" />
              Select Auction Room / Set
            </label>
            <select
              value={workspaceId}
              onChange={(e) => {
                setError('');
                setPin('');
                onWorkspaceChange?.(e.target.value);
              }}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-800/90 border border-indigo-400/30 text-sm font-bold text-white focus:outline-none focus:border-indigo-400 cursor-pointer"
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
              <Calendar className="w-3.5 h-3.5 text-amber-400" />
              Select Auction Season / Year
            </label>
            <select
              value={selectedSeasonId || ''}
              onChange={(e) => handleSeasonSelect(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-800/90 border border-white/15 text-sm font-bold text-white focus:outline-none focus:border-amber-400 cursor-pointer"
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
            className={`p-3.5 rounded-2xl border text-center transition ${
              selectedRole === 'auctioneer'
                ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                : 'border-white/10 bg-slate-800/60 text-slate-300 hover:border-white/25'
            }`}
          >
            <Shield className="w-5 h-5 mx-auto mb-1.5" />
            <div className="text-xs font-bold">🔨 Auctioneer</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedRole('team');
              setPin('');
              setError('');
              if (!selectedTeamId && teams[0]) setSelectedTeamId(teams[0].id);
            }}
            className={`p-3.5 rounded-2xl border text-center transition ${
              selectedRole === 'team'
                ? 'border-sky-400 bg-sky-500/15 text-sky-300'
                : 'border-white/10 bg-slate-800/60 text-slate-300 hover:border-white/25'
            }`}
          >
            <Users className="w-5 h-5 mx-auto mb-1.5" />
            <div className="text-xs font-bold">🏏 Team Rep</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedRole('spectator');
              setPin('');
              setError('');
            }}
            className={`p-3.5 rounded-2xl border text-center transition ${
              selectedRole === 'spectator'
                ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                : 'border-white/10 bg-slate-800/60 text-slate-300 hover:border-white/25'
            }`}
          >
            <Eye className="w-5 h-5 mx-auto mb-1.5" />
            <div className="text-xs font-bold">🎟️ Spectator</div>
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
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-white text-sm focus:outline-none focus:border-amber-400"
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
            className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black tracking-wide text-sm shadow-lg shadow-amber-500/20 disabled:opacity-50 transition"
          >
            {loading ? 'Verifying...' : '🏏 Enter Auction Room'}
          </button>
        </form>
      </div>
    </div>
  );
}
