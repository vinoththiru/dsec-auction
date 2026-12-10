import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Mic, MicOff, Headphones, HeadphoneOff, PhoneCall, PhoneOff, Volume2 } from 'lucide-react';

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    ...(import.meta.env.VITE_TURN_URL
      ? [
          {
            urls: import.meta.env.VITE_TURN_URL,
            username: import.meta.env.VITE_TURN_USERNAME || undefined,
            credential: import.meta.env.VITE_TURN_CREDENTIAL || undefined,
          },
        ]
      : []),
  ],
};

export default function VoiceRoomBar({
  wsRef,
  myPeerId,
  voicePeers,
  session,
  teams,
  onSignalRef,
}) {
  const [joined, setJoined] = useState(false);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [micError, setMicError] = useState('');
  const [speakingMap, setSpeakingMap] = useState({});

  const localStreamRef = useRef(null);
  const pcsRef = useRef(new Map()); // remotePeerId -> RTCPeerConnection
  const audioElsRef = useRef(new Map()); // remotePeerId -> HTMLAudioElement
  const analyzersRef = useRef(new Map()); // peerId -> { ctx, interval }

  const canSpeak = session.role === 'auctioneer' || session.role === 'team';
  const myTeam = session.role === 'team' ? teams.find((t) => t.id === session.teamId) : null;

  const stopSpeakingMonitor = useCallback((peerId) => {
    const entry = analyzersRef.current.get(peerId);
    if (entry) {
      clearInterval(entry.interval);
      entry.ctx.close().catch(() => {});
      analyzersRef.current.delete(peerId);
    }
    setSpeakingMap((prev) => {
      if (!prev[peerId]) return prev;
      const copy = { ...prev };
      delete copy[peerId];
      return copy;
    });
  }, []);

  const startSpeakingMonitor = useCallback((peerId, stream) => {
    stopSpeakingMonitor(peerId);
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const interval = setInterval(() => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const isSpeaking = avg > 14;
        setSpeakingMap((prev) =>
          Boolean(prev[peerId]) === isSpeaking ? prev : { ...prev, [peerId]: isSpeaking }
        );
      }, 120);

      analyzersRef.current.set(peerId, { ctx, interval });
    } catch {
      // ignore AudioContext restriction
    }
  }, [stopSpeakingMonitor]);

  const closePeer = useCallback(
    (remoteId) => {
      const pc = pcsRef.current.get(remoteId);
      if (pc) {
        pc.close();
        pcsRef.current.delete(remoteId);
      }
      const audio = audioElsRef.current.get(remoteId);
      if (audio) {
        audio.srcObject = null;
        audio.remove();
        audioElsRef.current.delete(remoteId);
      }
      stopSpeakingMonitor(remoteId);
    },
    [stopSpeakingMonitor]
  );

  const sendWs = useCallback(
    (payload) => {
      if (wsRef.current && wsRef.current.readyState === 1) {
        wsRef.current.send(JSON.stringify(payload));
      }
    },
    [wsRef]
  );

  const createPeerConnection = useCallback(
    (remoteId, shouldOffer) => {
      if (pcsRef.current.has(remoteId)) return pcsRef.current.get(remoteId);

      const pc = new RTCPeerConnection(ICE_CONFIG);
      pcsRef.current.set(remoteId, pc);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      } else {
        // Spectator / receive-only
        pc.addTransceiver('audio', { direction: 'recvonly' });
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendWs({ type: 'VOICE_SIGNAL', to: remoteId, data: { candidate: e.candidate } });
        }
      };

      pc.ontrack = (e) => {
        const [stream] = e.streams;
        if (!stream) return;
        let audio = audioElsRef.current.get(remoteId);
        if (!audio) {
          audio = document.createElement('audio');
          audio.autoplay = true;
          audio.playsInline = true;
          document.body.appendChild(audio);
          audioElsRef.current.set(remoteId, audio);
        }
        audio.srcObject = stream;
        audio.muted = deafened;
        startSpeakingMonitor(remoteId, stream);
      };

      pc.onconnectionstatechange = () => {
        if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
          closePeer(remoteId);
        }
      };

      if (shouldOffer) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer))
          .then(() => {
            sendWs({ type: 'VOICE_SIGNAL', to: remoteId, data: { sdp: pc.localDescription } });
          })
          .catch(() => {});
      }

      return pc;
    },
    [closePeer, deafened, sendWs, startSpeakingMonitor]
  );

  // Register WebRTC signaling handler with App.jsx
  useEffect(() => {
    onSignalRef.current = async ({ from, data }) => {
      if (!joined) return;
      const pc = createPeerConnection(from, false);
      try {
        if (data.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          if (data.sdp.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendWs({ type: 'VOICE_SIGNAL', to: from, data: { sdp: pc.localDescription } });
          }
        } else if (data.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
        }
      } catch {
        // ignore transient ICE errors
      }
    };
  }, [createPeerConnection, joined, onSignalRef, sendWs]);

  // Connect to newly joined peers & clean up departed peers
  useEffect(() => {
    if (!joined || !myPeerId) return;
    const activeIds = new Set(voicePeers.map((p) => p.peerId));

    for (const remoteId of pcsRef.current.keys()) {
      if (!activeIds.has(remoteId)) {
        closePeer(remoteId);
      }
    }

    for (const peer of voicePeers) {
      if (peer.peerId === myPeerId) continue;
      if (!pcsRef.current.has(peer.peerId)) {
        // Deterministic offerer to avoid glare
        const shouldOffer = myPeerId < peer.peerId;
        createPeerConnection(peer.peerId, shouldOffer);
      }
    }
  }, [closePeer, createPeerConnection, joined, myPeerId, voicePeers]);

  // Sync deafen state to all remote audio elements
  useEffect(() => {
    for (const audio of audioElsRef.current.values()) {
      audio.muted = deafened;
    }
  }, [deafened]);

  const leaveVoice = useCallback(() => {
    sendWs({ type: 'VOICE_LEAVE' });
    for (const remoteId of Array.from(pcsRef.current.keys())) {
      closePeer(remoteId);
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (myPeerId) stopSpeakingMonitor(myPeerId);
    setJoined(false);
    setMuted(false);
  }, [closePeer, myPeerId, sendWs, stopSpeakingMonitor]);

  useEffect(() => {
    return () => {
      leaveVoice();
    };
  }, [leaveVoice]);

  const joinVoice = async () => {
    setMicError('');
    if (canSpeak) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        localStreamRef.current = stream;
        if (myPeerId) startSpeakingMonitor(myPeerId, stream);
      } catch {
        setMicError('Microphone permission denied or unavailable.');
        return;
      }
    }

    setJoined(true);
    setMuted(!canSpeak);
    const slotSuffix = session.memberSlot ? ` ${session.memberSlot}` : '';
    sendWs({
      type: 'VOICE_JOIN',
      role: session.role,
      teamId: session.teamId || null,
      label:
        session.role === 'auctioneer'
          ? 'Auctioneer'
          : myTeam
          ? `${myTeam.name}${slotSuffix}`
          : 'Spectator',
      shortCode: myTeam ? `${myTeam.short_code}${slotSuffix}` : (session.role === 'auctioneer' ? 'AUC' : 'SPEC'),
      color: myTeam?.primary_color || (session.role === 'auctioneer' ? '#d97706' : '#475569'),
      muted: !canSpeak,
    });
  };

  const toggleMute = () => {
    if (!canSpeak || !localStreamRef.current) return;
    const nextMuted = !muted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMuted(nextMuted);
    sendWs({ type: 'VOICE_MUTE', muted: nextMuted });
  };

  return (
    <div className="bg-[#1e1f22] border-b border-white/10">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2.5">
        {/* Channel Name + Connected Voice Participants */}
        <div className="flex items-center gap-2.5 flex-wrap min-w-0 flex-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 shrink-0">
            <Volume2 className="w-4 h-4 text-[#23a55a]" />
            <span className="hidden sm:inline">Auction Voice</span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
            {voicePeers.length === 0 ? (
              <span className="text-[11px] text-slate-500 italic">No one in voice yet</span>
            ) : (
              voicePeers.map((p) => {
                const isSpeaking = Boolean(speakingMap[p.peerId]) && !p.muted;
                return (
                  <div
                    key={p.peerId}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all duration-150 shrink-0 ${
                      isSpeaking
                        ? 'border-[#23a55a] bg-[#23a55a]/20 text-white shadow-[0_0_10px_rgba(35,165,90,0.45)]'
                        : 'border-white/10 bg-[#2b2d31] text-slate-200'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: p.color || '#64748b' }}
                    />
                    <span>{p.label}</span>
                    {!p.canSpeak ? (
                      <Headphones className="w-3 h-3 text-slate-400" title="Listen-only" />
                    ) : p.muted ? (
                      <MicOff className="w-3 h-3 text-rose-400" title="Muted" />
                    ) : (
                      <Mic className={`w-3 h-3 ${isSpeaking ? 'text-[#23a55a]' : 'text-slate-400'}`} />
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Discord-style Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {micError && <span className="text-[11px] text-rose-400 mr-1">{micError}</span>}

          {!joined ? (
            <button
              type="button"
              onClick={joinVoice}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700/80 hover:bg-blue-600 border border-blue-400/30 active:scale-95 text-white text-xs font-bold transition cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              {canSpeak ? 'Join Voice' : 'Listen Live'}
            </button>
          ) : (
            <>
              {canSpeak && (
                <button
                  type="button"
                  onClick={toggleMute}
                  title={muted ? 'Unmute Mic' : 'Mute Mic'}
                  className={`p-2 rounded-lg active:scale-95 transition cursor-pointer ${
                    muted
                      ? 'bg-rose-500/20 text-rose-400 hover:bg-rose-500/30'
                      : 'bg-[#2b2d31] text-slate-200 hover:bg-[#35373c]'
                  }`}
                >
                  {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}

              <button
                type="button"
                onClick={() => setDeafened((d) => !d)}
                title={deafened ? 'Undeafen' : 'Deafen'}
                className={`p-2 rounded-lg active:scale-95 transition cursor-pointer ${
                  deafened
                    ? 'bg-rose-500/20 text-rose-400 hover:bg-rose-500/30'
                    : 'bg-[#2b2d31] text-slate-200 hover:bg-[#35373c]'
                }`}
              >
                {deafened ? <HeadphoneOff className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={leaveVoice}
                title="Disconnect Voice"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 active:scale-95 text-white text-xs font-bold transition cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Leave</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
