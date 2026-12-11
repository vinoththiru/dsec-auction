import React, { useEffect, useState, useCallback, useRef } from 'react';
import { LogOut, Trophy, RotateCcw, Wifi, WifiOff, Volume2, VolumeX, Settings, ClipboardList, Gavel, Star, Sparkles, Share2, Check } from 'lucide-react';
import RoleLoginModal from './components/RoleLoginModal';
import PreAuctionSetup from './components/PreAuctionSetup';
import LiveAuctionArena from './components/LiveAuctionArena';
import AuctionSummary from './components/AuctionSummary';
import SoldHammerOverlay from './components/SoldHammerOverlay';
import VoiceRoomBar from './components/VoiceRoomBar';
import LiveChatDrawer from './components/LiveChatDrawer';
import AudioSettingsModal from './components/AudioSettingsModal';
import PlayingXIModal from './components/PlayingXIModal';
import TeamWatchlistModal from './components/TeamWatchlistModal';
import TeamSquadModal from './components/TeamSquadModal';
import TeamBadge from './components/TeamBadge';
import { formatCr } from './utils/formatPrice';
import { soundFx } from './utils/soundFx';
import { createDemoSnapshot, runDemoAction } from './utils/demoEngine';

function resolveRoom2WorkspaceId(workspaces = []) {
  const room2 =
    workspaces.find((w) => w.id !== 'default' && (/room\s*2/i.test(w.name || '') || w.id.includes('2'))) ||
    workspaces.find((w) => w.id !== 'default');
  return room2?.id || 'default';
}

export default function App() {
  const [snapshot, setSnapshot] = useState(null);
  const [demoSnapshot, setDemoSnapshot] = useState(null);
  const [copiedDemoLink, setCopiedDemoLink] = useState(false);
  const demoBaseRef = useRef(null);
  const demoAutoLaunchedRef = useRef(false);
  const [connected, setConnected] = useState(false);
  const [hammerEvent, setHammerEvent] = useState(null);
  const [showSummary, setShowSummary] = useState(false);
  const [showPlayingXIHeader, setShowPlayingXIHeader] = useState(false);
  const [showWatchlistModal, setShowWatchlistModal] = useState(false);
  const [showMySquadPreAuction, setShowMySquadPreAuction] = useState(false);
  const [watchlist, setWatchlist] = useState([]);
  const [auctioneerViewingSetup, setAuctioneerViewingSetup] = useState(false);
  const [exitPrompt, setExitPrompt] = useState(null);
  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [muted, setMuted] = useState(() => soundFx.muted);
  const [isSyncing, setIsSyncing] = useState(false);
  const [myPeerId, setMyPeerId] = useState(null);
  const [voicePeers, setVoicePeers] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const wsRef = useRef(null);
  const voiceSignalRef = useRef(null);
  const allowExitRef = useRef(false);
  const [session, setSession] = useState(() => {
    try {
      const saved = sessionStorage.getItem('dsec_auction_session');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [workspaceId, setWorkspaceId] = useState(() => {
    try {
      const saved = sessionStorage.getItem('dsec_auction_session');
      const parsed = saved ? JSON.parse(saved) : null;
      return parsed?.workspaceId || sessionStorage.getItem('dsec_workspace_id') || 'default';
    } catch {
      return 'default';
    }
  });

  const handleWorkspaceChange = useCallback((nextWs) => {
    const id = nextWs || 'default';
    setWorkspaceId(id);
    sessionStorage.setItem('dsec_workspace_id', id);
  }, []);

  const handleLogin = (sess) => {
    if (sess.workspaceId) handleWorkspaceChange(sess.workspaceId);
    setSession(sess);
    setAuctioneerViewingSetup(false);
    sessionStorage.setItem('dsec_auction_session', JSON.stringify(sess));
    if (sess.role === 'team') {
      soundFx.playStartAuction();
    }
  };

  const handleLogout = useCallback(() => {
    if (session?.isDemo) {
      setSession(null);
      setDemoSnapshot(null);
      setHammerEvent(null);
      setAuctioneerViewingSetup(false);
      setShowSummary(false);
      sessionStorage.removeItem('dsec_auction_session');
      if (window.location.search.includes('demo=1')) {
        window.history.replaceState({}, '', window.location.pathname);
      }
      return;
    }
    if (session?.role === 'team' && session?.teamId && session?.clientId) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId: session.teamId, clientId: session.clientId }),
      }).catch(() => {});
    }
    setSession(null);
    setAuctioneerViewingSetup(false);
    setShowSummary(false);
    sessionStorage.removeItem('dsec_auction_session');
  }, [session]);

  const startDemoMode = useCallback(
    async (role = 'auctioneer', teamId = null) => {
      if (!snapshot) return;
      const demoWsId = resolveRoom2WorkspaceId(snapshot.workspaces || []);

      let base = demoBaseRef.current;
      if (!base || base.activeWorkspace?.id !== demoWsId) {
        try {
          const res = await fetch(`/api/state?workspace=${encodeURIComponent(demoWsId)}`);
          if (res.ok) {
            base = await res.json();
          }
        } catch {
          // fallback to current snapshot
        }
      }
      if (!base) base = snapshot;
      demoBaseRef.current = base;
      const freshDemo = createDemoSnapshot(base);
      setDemoSnapshot(freshDemo);
      const demoSession = {
        role,
        teamId: role === 'team' ? teamId || freshDemo.teams?.[0]?.id || null : null,
        workspaceId: demoWsId,
        isDemo: true,
        clientId: 'demo-visitor',
      };
      setSession(demoSession);
      setAuctioneerViewingSetup(false);
      setHammerEvent(null);
      setShowSummary(false);
      sessionStorage.setItem('dsec_auction_session', JSON.stringify(demoSession));
    },
    [snapshot]
  );

  const switchDemoRole = useCallback(
    (nextRole, nextTeamId = null) => {
      setSession((prev) => {
        if (!prev?.isDemo) return prev;
        const resolvedTeamId =
          nextRole === 'team'
            ? nextTeamId || prev.teamId || demoSnapshot?.teams?.[0]?.id || null
            : null;
        const nextSess = { ...prev, role: nextRole, teamId: resolvedTeamId };
        sessionStorage.setItem('dsec_auction_session', JSON.stringify(nextSess));
        return nextSess;
      });
      setAuctioneerViewingSetup(false);
    },
    [demoSnapshot]
  );

  const resetDemoMode = useCallback(() => {
    const base = demoBaseRef.current || snapshot;
    if (!base) return;
    setDemoSnapshot(createDemoSnapshot(base));
    setHammerEvent(null);
    setShowSummary(false);
    setWatchlist([]);
  }, [snapshot]);

  const handleCopyDemoLink = useCallback(() => {
    const demoUrl = `${window.location.origin}${window.location.pathname}?demo=1`;
    navigator.clipboard?.writeText(demoUrl).catch(() => {});
    setCopiedDemoLink(true);
    setTimeout(() => setCopiedDemoLink(false), 2200);
  }, []);

  useEffect(() => {
    soundFx.forceSynthOnly = Boolean(session?.isDemo);
    if (!session?.isDemo) {
      soundFx.preloadAll();
    }
  }, [session?.isDemo]);

  useEffect(() => {
    if (!session?.isDemo) {
      soundFx.preloadAll();
    }
    fetch(`/api/state?workspace=${encodeURIComponent(workspaceId)}`)
      .then((r) => r.json())
      .then(async (data) => {
        setSnapshot(data);
        const room2Id = resolveRoom2WorkspaceId(data.workspaces || []);
        if (session?.isDemo) {
          let demoSource = data;
          if (room2Id !== data.activeWorkspace?.id) {
            try {
              const r2 = await fetch(`/api/state?workspace=${encodeURIComponent(room2Id)}`);
              if (r2.ok) demoSource = await r2.json();
            } catch {
              // fallback to current workspace data
            }
          }
          demoBaseRef.current = demoSource;
          setDemoSnapshot((prev) => prev || createDemoSnapshot(demoSource));
        } else if (!demoBaseRef.current && data.activeWorkspace?.id === room2Id) {
          demoBaseRef.current = data;
        }
      })
      .catch(() => {});

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws?workspace=${encodeURIComponent(workspaceId)}`);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onmessage = (msg) => {
      try {
        const { event, payload, snapshot: nextSnap } = JSON.parse(msg.data);
        if (nextSnap) {
          setSnapshot(nextSnap);
        } else if (payload?.state) {
          setSnapshot((prev) => (prev ? { ...prev, state: payload.state } : prev));
        }

        if (event === 'SNAPSHOT') {
          if (payload?.peerId) setMyPeerId(payload.peerId);
          if (payload?.peers) setVoicePeers(payload.peers);
          if (payload?.chatMessages) setChatMessages(payload.chatMessages);
        } else if (event === 'SEASON_SWITCHED' || event === 'SEASON_CREATED') {
          setHammerEvent(null);
          setShowSummary(false);
          if (payload?.chatMessages) setChatMessages(payload.chatMessages);
        } else if (event === 'CHAT_MESSAGE') {
          if (payload) setChatMessages((prev) => [...prev.slice(-99), payload]);
        } else if (event === 'VOICE_PEERS') {
          setVoicePeers(payload?.peers || []);
        } else if (event === 'VOICE_SIGNAL') {
          if (voiceSignalRef.current) voiceSignalRef.current(payload);
        } else if (event === 'PLAYER_SOLD') {
          if (payload?.fromUnsoldList) {
            soundFx.playUnsoldSold();
          } else {
            soundFx.playSold();
          }
          setHammerEvent({ type: 'SOLD', ...payload });
        } else if (event === 'PLAYER_UNSOLD') {
          soundFx.playUnsold();
          setHammerEvent({ type: 'UNSOLD', ...payload });
        } else if (event === 'PLAYER_DRAWN' || event === 'SET_ADVANCED' || event === 'AUCTION_RESET') {
          setHammerEvent(null);
          if (event === 'PLAYER_DRAWN') soundFx.playDraw();
          if (event === 'SET_ADVANCED') soundFx.playSetAdvance();
        } else if (event === 'BID_CONFIRMED' || event === 'BID_PENDING') {
          soundFx.playBid(payload?.teamShortCode);
        } else if (event === 'AUCTION_STARTED' || event === 'AUCTION_RESUMED') {
          setAuctioneerViewingSetup(false);
          if (event === 'AUCTION_STARTED') soundFx.playStartAuction();
        }
      } catch {
        // ignore malformed message
      }
    };

    return () => ws.close();
  }, [workspaceId]);

  const performAction = useCallback(async (url, body = {}) => {
    if (session?.isDemo) {
      setIsSyncing(true);
      try {
        if (url === '/api/auction/reset') {
          resetDemoMode();
          return { ok: true };
        }
        const data = await runDemoAction(demoSnapshot, url, body);
        if (data.snapshot) {
          setDemoSnapshot(data.snapshot);
        }
        if (data.event === 'PLAYER_SOLD') {
          if (data.payload?.fromUnsoldList) soundFx.playUnsoldSold();
          else soundFx.playSold();
          setHammerEvent({ type: 'SOLD', ...data.payload });
        } else if (data.event === 'PLAYER_UNSOLD') {
          soundFx.playUnsold();
          setHammerEvent({ type: 'UNSOLD', ...data.payload });
        } else if (data.event === 'PLAYER_DRAWN') {
          setHammerEvent(null);
          soundFx.playDraw();
        } else if (data.event === 'SET_ADVANCED') {
          setHammerEvent(null);
          soundFx.playSetAdvance();
        } else if (data.event === 'BID_CONFIRMED' || data.event === 'BID_PENDING') {
          soundFx.playBid(data.payload?.teamShortCode);
        } else if (data.event === 'AUCTION_STARTED') {
          setAuctioneerViewingSetup(false);
          soundFx.playStartAuction();
        }
        if (url === '/api/auction/start') {
          setAuctioneerViewingSetup(false);
        }
        return data;
      } finally {
        setIsSyncing(false);
      }
    }
    setIsSyncing(true);
    try {
      const headers = { 'Content-Type': 'application/json', 'x-workspace-id': workspaceId };
      if (session?.token) {
        headers.Authorization = `Bearer ${session.token}`;
      }
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.status === 401) {
        handleLogout();
        throw new Error(data.error || 'Session expired. Please log in again.');
      }
      if (!res.ok) {
        throw new Error(data.error || 'Action failed');
      }
      if (!connected) {
        if (data.snapshot) {
          setSnapshot(data.snapshot);
        } else if (data.payload?.state) {
          setSnapshot((prev) => (prev ? { ...prev, state: data.payload.state } : prev));
        }
      }
      if (url === '/api/auction/start') {
        setAuctioneerViewingSetup(false);
      }
      return data;
    } finally {
      setIsSyncing(false);
    }
  }, [connected, session, workspaceId, demoSnapshot, resetDemoMode]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1' && snapshot && !session && !demoAutoLaunchedRef.current) {
      demoAutoLaunchedRef.current = true;
      startDemoMode('auctioneer');
    }
  }, [snapshot, session, startDemoMode]);

  useEffect(() => {
    if (!session?.isDemo || !demoSnapshot?.state?.current_player_id || !demoSnapshot?.state?.bid_deadline) {
      return undefined;
    }
    const msLeft = new Date(demoSnapshot.state.bid_deadline).getTime() - Date.now();
    const timer = setTimeout(() => {
      performAction('/api/auction/finalize').catch(() => {});
    }, Math.max(100, msLeft + 150));
    return () => clearTimeout(timer);
  }, [
    session?.isDemo,
    demoSnapshot?.state?.current_player_id,
    demoSnapshot?.state?.bid_deadline,
    performAction,
  ]);

  useEffect(() => {
    if (session?.role === 'team' && session?.token) {
      fetch('/api/watchlist', {
        headers: {
          Authorization: `Bearer ${session.token}`,
          'x-workspace-id': workspaceId,
        },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.items) setWatchlist(data.items);
        })
        .catch(() => {});
    } else {
      setWatchlist([]);
    }
  }, [session, workspaceId, snapshot?.activeSeason?.id]);

  useEffect(() => {
    if (connected && wsRef.current?.readyState === 1 && session?.role === 'team' && session?.teamId && session?.clientId) {
      wsRef.current.send(
        JSON.stringify({
          type: 'SESSION_REGISTER',
          teamId: session.teamId,
          clientId: session.clientId,
        })
      );
    }
  }, [connected, session]);

  const handleSendChat = useCallback((msg) => {
    if (session?.isDemo) {
      setChatMessages((prev) => [
        ...prev.slice(-99),
        {
          id: `demo-${Date.now()}`,
          ...msg,
          createdAt: new Date().toISOString(),
        },
      ]);
      return;
    }
    if (wsRef.current?.readyState === 1) {
      wsRef.current.send(JSON.stringify({ type: 'CHAT_SEND', ...msg }));
    }
  }, [session?.isDemo]);

  const currentStageSnapshot = session?.isDemo && demoSnapshot ? demoSnapshot : snapshot;
  const currentStage = !session
    ? 'login'
    : session.role === 'auctioneer' && (currentStageSnapshot?.state?.status === 'setup' || auctioneerViewingSetup)
    ? 'setup'
    : 'auction';

  // Keep a history guard entry so browser Back triggers confirmation instead of closing the site
  useEffect(() => {
    if (!snapshot) return;
    if (window.history.state?.dsecStage !== currentStage) {
      window.history.pushState({ dsecStage: currentStage }, '');
    }
  }, [currentStage, snapshot]);

  useEffect(() => {
    if (!snapshot) return undefined;

    const onPopState = () => {
      if (allowExitRef.current) return;
      // Re-push guard immediately so user stays on current view until confirming
      window.history.pushState({ dsecStage: currentStage }, '');

      if (currentStage === 'auction' && session?.role === 'auctioneer') {
        setExitPrompt({
          title: 'Back to Start Auction Page?',
          message: 'Do you want to exit the live auction view and return to the Start Auction (Setup) page?',
          confirmLabel: 'Go to Setup Page',
          onConfirm: () => {
            setShowSummary(false);
            setAuctioneerViewingSetup(true);
            setExitPrompt(null);
          },
        });
      } else if (currentStage === 'setup' || (currentStage === 'auction' && session)) {
        setExitPrompt({
          title: 'Exit to Login Page?',
          message: 'Do you want to log out of your current session and return to the Login page?',
          confirmLabel: 'Exit to Login',
          onConfirm: () => {
            setExitPrompt(null);
            handleLogout();
          },
        });
      } else {
        setExitPrompt({
          title: 'Exit Mock Auction?',
          message: 'Do you want to exit the website?',
          confirmLabel: 'Exit Website',
          onConfirm: () => {
            setExitPrompt(null);
            allowExitRef.current = true;
            window.history.go(-2);
          },
        });
      }
    };

    const onBeforeUnload = (e) => {
      if (session && !allowExitRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('popstate', onPopState);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [currentStage, session, snapshot, handleLogout]);

  const exitConfirmModal = exitPrompt && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-6 shadow-2xl space-y-4">
        <h3 className="text-lg font-black text-white">{exitPrompt.title}</h3>
        <p className="text-sm text-slate-300">{exitPrompt.message}</p>
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => setExitPrompt(null)}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
          >
            Stay Here
          </button>
          <button
            type="button"
            onClick={exitPrompt.onConfirm}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white cursor-pointer"
          >
            {exitPrompt.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );

  if (!snapshot) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-slate-300 text-sm gap-4">
        <div className="fixed top-0 left-0 right-0 h-1 bg-slate-900 overflow-hidden z-50">
          <div className="h-full w-1/2 bg-gradient-to-r from-amber-400 via-sky-400 to-emerald-400 animate-top-progress" />
        </div>
        <div className="w-10 h-10 rounded-full border-2 border-amber-400/30 border-t-amber-400 animate-spin" />
        <div className="font-semibold tracking-wide text-slate-300">Loading Mock Auction...</div>
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <RoleLoginModal
          teams={snapshot.teams}
          seasons={snapshot.seasons || []}
          activeSeason={snapshot.activeSeason}
          workspaces={snapshot.workspaces || []}
          workspaceId={workspaceId}
          onWorkspaceChange={handleWorkspaceChange}
          onLogin={handleLogin}
          onStartDemo={startDemoMode}
        />
        {exitConfirmModal}
      </>
    );
  }

  const activeSnapshot = session?.isDemo && demoSnapshot ? demoSnapshot : snapshot;
  const { state } = activeSnapshot;
  const isAuctioneer = session.role === 'auctioneer';
  const myTeam = session.role === 'team' ? activeSnapshot.teams.find((t) => t.id === session.teamId) : null;
  const roleDisplayLabel = isAuctioneer
    ? 'Auctioneer'
    : myTeam
    ? `${myTeam.name}${session.memberSlot ? ` ${session.memberSlot}` : ''}`
    : 'Spectator';
  const roleColor = myTeam?.primary_color || (isAuctioneer ? '#d97706' : '#475569');

  return (
    <div className="min-h-screen bg-genz-canvas text-slate-100 flex flex-col">
      {isSyncing && (
        <div className="fixed top-0 left-0 right-0 h-0.5 bg-[#1e1e1e] overflow-hidden z-50 pointer-events-none">
          <div className="h-full w-1/2 bg-gradient-to-r from-[#f59e0b] via-[#fbbf24] to-[#f59e0b] animate-top-progress" />
        </div>
      )}
      <SoldHammerOverlay
        eventInfo={hammerEvent}
        teams={activeSnapshot.teams}
        onClose={() => setHammerEvent(null)}
      />

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090d16]/85 backdrop-blur-2xl">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 text-xl font-black tracking-tight text-white">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl genz-btn-lime shadow-md">
                <Gavel className="w-4 h-4" />
              </span>
              <span>
                MOCK <span className="text-[#fbbf24]">AUCTION</span>
              </span>
            </span>
            {activeSnapshot.activeWorkspace?.name && !session?.isDemo && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#f59e0b]/15 border border-[#f59e0b]/30 text-[#fbbf24]">
                {activeSnapshot.activeWorkspace.name}
              </span>
            )}
            {activeSnapshot.activeSeason?.name && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/10 border border-white/15 text-slate-200">
                {activeSnapshot.activeSeason.name}
              </span>
            )}
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-white/10 text-slate-300">
              {roleDisplayLabel}
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                connected ? 'text-[#fbbf24]' : 'text-rose-400'
              }`}
            >
              {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {connected ? 'Live' : 'Offline'}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowAudioSettings(true)}
              title="Audio & Mute Settings"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 active:scale-95 text-xs font-bold text-slate-200 transition-all duration-150 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-[#fbbf24]" />
              <span className="hidden sm:inline">Audio</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                soundFx.muted = next;
              }}
              title={muted ? 'Unmute Sound FX' : 'Mute Sound FX'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 active:scale-95 text-xs font-bold text-slate-200 transition-all duration-150"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-[#fbbf24]" />}
            </button>

            {session.role === 'team' && myTeam && (
              <>
                <button
                  type="button"
                  onClick={() => setShowWatchlistModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full genz-btn-violet text-xs cursor-pointer"
                >
                  <Star className="w-3.5 h-3.5 text-[#fbbf24] fill-[#fbbf24]" />
                  <span className="hidden sm:inline">Shortlist ({watchlist.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPlayingXIHeader(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full genz-btn-lime text-xs cursor-pointer"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Playing XI</span>
                </button>
              </>
            )}

            {state.status !== 'setup' && (
              <button
                type="button"
                onClick={() => setShowSummary((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                {showSummary ? 'Back to Arena' : 'Squads & Export'}
              </button>
            )}

            {isAuctioneer && state.status !== 'setup' && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Reset the entire auction back to setup?')) {
                    performAction('/api/auction/reset');
                    setShowSummary(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-900/60 text-xs font-bold text-slate-300"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setExitPrompt({
                  title: 'Exit to Login Page?',
                  message: 'Do you want to log out and return to the Login page?',
                  confirmLabel: 'Exit to Login',
                  onConfirm: () => {
                    setExitPrompt(null);
                    handleLogout();
                  },
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Switch Role
            </button>
          </div>
        </div>
        {session?.isDemo && (
          <div className="border-t border-[#f59e0b]/25 bg-[#f59e0b]/10">
            <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fbbf24] text-[#140e02] font-black uppercase tracking-wider text-[10px]">
                  <Sparkles className="w-3 h-3" /> Demo Mode
                </span>
                <span className="text-slate-300 hidden md:inline">
                  Switch view:
                </span>
                <div className="inline-flex items-center gap-1 bg-black/30 p-0.5 rounded-lg border border-white/10">
                  <button
                    type="button"
                    onClick={() => switchDemoRole('auctioneer')}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer transition ${
                      session.role === 'auctioneer'
                        ? 'bg-[#fbbf24] text-[#140e02]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Auctioneer
                  </button>
                  <button
                    type="button"
                    onClick={() => switchDemoRole('team')}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer transition ${
                      session.role === 'team'
                        ? 'bg-[#fbbf24] text-[#140e02]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Team Rep
                  </button>
                  <button
                    type="button"
                    onClick={() => switchDemoRole('spectator')}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer transition ${
                      session.role === 'spectator'
                        ? 'bg-[#fbbf24] text-[#140e02]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Spectator
                  </button>
                </div>
                {session.role === 'team' && (
                  <select
                    value={session.teamId || ''}
                    onChange={(e) => switchDemoRole('team', e.target.value)}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold border border-white/15 cursor-pointer"
                  >
                    {activeSnapshot.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.short_code} — {t.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyDemoLink}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 font-bold cursor-pointer"
                >
                  {copiedDemoLink ? <Check className="w-3.5 h-3.5 text-[#fbbf24]" /> : <Share2 className="w-3.5 h-3.5 text-[#fbbf24]" />}
                  {copiedDemoLink ? 'Copied Demo Link!' : 'Copy Demo Link'}
                </button>
                <button
                  type="button"
                  onClick={resetDemoMode}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Demo
                </button>
              </div>
            </div>
          </div>
        )}
        <VoiceRoomBar
          wsRef={wsRef}
          myPeerId={myPeerId}
          voicePeers={voicePeers}
          session={session}
          teams={activeSnapshot.teams}
          onSignalRef={voiceSignalRef}
        />
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-6">
        {showSummary || state.status === 'completed' ? (
          <AuctionSummary
            snapshot={activeSnapshot}
            isAuctioneer={isAuctioneer}
            onReset={() => {
              performAction('/api/auction/reset');
              setShowSummary(false);
            }}
          />
        ) : state.status === 'setup' || (isAuctioneer && auctioneerViewingSetup) ? (
          isAuctioneer ? (
            <PreAuctionSetup snapshot={activeSnapshot} onAction={performAction} />
          ) : session.role === 'team' && myTeam ? (
            <div className="max-w-4xl mx-auto space-y-6 animate-card-enter">
              <div className="genz-card rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <TeamBadge team={myTeam} size="lg" />
                  <div>
                    <div className="text-xs font-bold uppercase tracking-widest text-[#fbbf24]">
                      Franchise War Room • Waiting for Auctioneer to Start
                    </div>
                    <h2 className="text-2xl font-black text-white mt-0.5">{myTeam.name}</h2>
                    <div className="text-xs text-slate-300 mt-1 tabular-nums">
                      Purse Left: <span className="text-[#fbbf24] font-bold">{formatCr(myTeam.remaining_purse)}</span> •{' '}
                      {myTeam.remaining_slots} open slots • {myTeam.remaining_foreign_slots} overseas slots
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowWatchlistModal(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full genz-btn-violet text-xs cursor-pointer"
                  >
                    <Star className="w-4 h-4 text-[#fbbf24] fill-[#fbbf24]" />
                    Shortlist &amp; Auto-Bid ({watchlist.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPlayingXIHeader(true)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full genz-btn-lime text-xs cursor-pointer"
                  >
                    <ClipboardList className="w-4 h-4" />
                    Playing XI + Impact
                  </button>
                </div>
              </div>

              {/* Own Franchise Squad Only (privacy: other teams hidden from Team Reps) */}
              <button
                type="button"
                onClick={() => setShowMySquadPreAuction(true)}
                className="w-full text-left genz-card rounded-3xl p-5 flex items-center justify-between gap-4 cursor-pointer group"
              >
                <div className="flex items-center gap-3.5">
                  <TeamBadge team={myTeam} size="md" />
                  <div>
                    <div className="text-sm font-bold text-white group-hover:text-[#fbbf24] transition">
                      View Your Current Squad &amp; Retentions
                    </div>
                    <div className="text-xs text-slate-400">
                      {
                        activeSnapshot.players.filter(
                          (p) => p.sold_to_team_id === myTeam.id && (p.status === 'sold' || p.status === 'retained')
                        ).length
                      }{' '}
                      players locked • Click to open full {myTeam.short_code} roster
                    </div>
                  </div>
                </div>
                <span className="px-4 py-1.5 rounded-full bg-[#f59e0b]/15 border border-[#f59e0b]/30 text-[#fbbf24] text-xs font-bold">
                  Open Squad
                </span>
              </button>
            </div>
          ) : (
            <div className="max-w-lg mx-auto mt-16 text-center p-8 rounded-3xl border border-white/10 bg-slate-900/80">
              <h2 className="text-xl font-bold text-white">Auction Has Not Started Yet</h2>
              <p className="text-sm text-slate-400 mt-2">
                Waiting for the Auctioneer to finish setup and start the auction. This screen will update automatically.
              </p>
            </div>
          )
        ) : (
          <LiveAuctionArena
            snapshot={activeSnapshot}
            session={session}
            onAction={performAction}
            watchlist={watchlist}
            onOpenWatchlist={() => setShowWatchlistModal(true)}
          />
        )}
      </main>
      <LiveChatDrawer
        messages={chatMessages}
        onSend={handleSendChat}
        senderLabel={roleDisplayLabel}
        senderRole={session.role}
        senderColor={roleColor}
      />

      {showAudioSettings && (
        <AudioSettingsModal
          teams={activeSnapshot.teams}
          onClose={() => setShowAudioSettings(false)}
          onSettingsChange={(s) => setMuted(Boolean(s.muteAll))}
        />
      )}
      {showPlayingXIHeader && myTeam && (
        <PlayingXIModal
          team={myTeam}
          players={activeSnapshot.players}
          seasonId={activeSnapshot.activeSeason?.id}
          onClose={() => setShowPlayingXIHeader(false)}
        />
      )}
      {showWatchlistModal && myTeam && (
        <TeamWatchlistModal
          team={myTeam}
          players={activeSnapshot.players}
          sets={activeSnapshot.sets}
          watchlist={watchlist}
          token={session.token}
          workspaceId={workspaceId}
          isDemo={Boolean(session?.isDemo)}
          onWatchlistUpdate={setWatchlist}
          onClose={() => setShowWatchlistModal(false)}
        />
      )}
      {showMySquadPreAuction && myTeam && (
        <TeamSquadModal
          team={myTeam}
          players={activeSnapshot.players}
          retainedSetId={activeSnapshot.sets.find((s) => s.name === 'Retained')?.id}
          onClose={() => setShowMySquadPreAuction(false)}
        />
      )}
      {exitConfirmModal}
    </div>
  );
}
