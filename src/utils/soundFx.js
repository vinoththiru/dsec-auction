export const DEFAULT_CLIP_BANK = {
  START: {
    shuffle: false,
    clips: [{ id: 'start-1', name: 'auction-start.mp3', src: '/audio/auction-start.mp3', startSec: 0, durationSec: 0 }],
  },
  DRAW: {
    shuffle: true,
    clips: [
      { id: 'draw-1', name: 'player-draw.mp3', src: '/audio/player-draw.mp3', startSec: 0, durationSec: 0 },
      { id: 'draw-2', name: 'player-draw-2.mp3', src: '/audio/player-draw-2.mp3', startSec: 0, durationSec: 0 },
    ],
  },
  SOLD: {
    shuffle: false,
    clips: [{ id: 'sold-1', name: 'player-sold.mp3', src: '/audio/player-sold.mp3', startSec: 0, durationSec: 0 }],
  },
  UNSOLD_SOLD: {
    shuffle: false,
    clips: [{ id: 'usold-1', name: 'unsold-sold.mp3', src: '/audio/unsold-sold.mp3', startSec: 0, durationSec: 0 }],
  },
  UNSOLD: {
    shuffle: true,
    clips: [
      { id: 'unsold-1', name: 'player-unsold.mp3', src: '/audio/player-unsold.mp3', startSec: 0, durationSec: 0 },
      { id: 'unsold-2', name: 'player-unsold-2.mp3', src: '/audio/player-unsold-2.mp3', startSec: 0, durationSec: 0 },
    ],
  },
  BID_CSK: {
    shuffle: false,
    clips: [{ id: 'csk-1', name: 'csk-bid.mp3', src: '/audio/csk-bid.mp3', startSec: 0, durationSec: 0 }],
  },
  BID_DC: {
    shuffle: false,
    clips: [{ id: 'dc-1', name: 'dc-bid.mp3', src: '/audio/dc-bid.mp3', startSec: 0, durationSec: 0 }],
  },
  BID_KKR: {
    shuffle: false,
    clips: [{ id: 'kkr-1', name: 'kkr-bid.mp3', src: '/audio/kkr-bid.mp3', startSec: 0, durationSec: 0 }],
  },
  BID_LSG: {
    shuffle: false,
    clips: [{ id: 'lsg-1', name: 'lsg-bid.mp3', src: '/audio/lsg-bid.mp3', startSec: 0, durationSec: 0 }],
  },
  BID_MI: {
    shuffle: false,
    clips: [{ id: 'mi-1', name: 'mi-bid.mp3', src: '/audio/mi-bid.mp3', startSec: 0, durationSec: 1.5 }],
  },
  BID_PBKS: {
    shuffle: false,
    clips: [{ id: 'pbks-1', name: 'pbks-bid.mp3', src: '/audio/pbks-bid.mp3', startSec: 0, durationSec: 0 }],
  },
  BID_RCB: {
    shuffle: true,
    clips: [
      { id: 'rcb-1', name: 'rcb-bid-1.mp3', src: '/audio/rcb-bid-1.mp3', startSec: 0, durationSec: 0 },
      { id: 'rcb-2', name: 'rcb-bid-2.mp3', src: '/audio/rcb-bid-2.mp3', startSec: 0, durationSec: 0 },
    ],
  },
  BID_RR: {
    shuffle: false,
    clips: [{ id: 'rr-1', name: 'rr-bid.mp3', src: '/audio/rr-bid.mp3', startSec: 0, durationSec: 0 }],
  },
  BID_SRH: {
    shuffle: false,
    clips: [{ id: 'srh-1', name: 'srh-bid.mp3', src: '/audio/srh-bid.mp3', startSec: 0, durationSec: 0 }],
  },
};

const STORAGE_KEY = 'dsec_audio_settings_v2';

const DEFAULT_SETTINGS = {
  muteAll: false,
  muteBids: false,
  muteSold: false,
  muteUnsold: false,
  muteSystem: false,
  useSynthOnly: false,
  slots: {}, // slotKey -> { shuffle: boolean, clips: [{ id, name, src, startSec, durationSec }] }
};

function loadSettings() {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

class SoundFX {
  constructor() {
    this.ctx = null;
    this.settings = loadSettings();
    this.cache = new Map(); // src -> HTMLAudioElement
    this.activeAudio = null;
    this.activeTimer = null;
    this.pendingLocalEchoes = 0;
    this.lastLocalBidTime = 0;
    this.lastIndexBySlot = new Map();
    this.forceSynthOnly = false;
  }

  get muted() {
    return this.settings.muteAll;
  }

  set muted(val) {
    this.updateSettings({ muteAll: Boolean(val) });
  }

  getSettings() {
    return this.settings;
  }

  getSlotConfig(slotKey) {
    const custom = this.settings.slots?.[slotKey];
    if (custom) return custom;
    const def = DEFAULT_CLIP_BANK[slotKey];
    if (def) {
      return {
        shuffle: def.shuffle,
        clips: def.clips.map((c) => ({ ...c })),
      };
    }
    return { shuffle: false, clips: [] };
  }

  updateSlotConfig(slotKey, config) {
    const slots = { ...(this.settings.slots || {}), [slotKey]: config };
    return this.updateSettings({ slots });
  }

  resetSlotConfig(slotKey) {
    const slots = { ...(this.settings.slots || {}) };
    delete slots[slotKey];
    return this.updateSettings({ slots });
  }

  updateSettings(patch) {
    this.settings = { ...this.settings, ...patch };
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
      } catch {
        // ignore storage quota errors
      }
    }
    return this.settings;
  }

  preloadAll() {
    if (typeof window === 'undefined' || this.forceSynthOnly) return;
    const urls = new Set();
    for (const def of Object.values(DEFAULT_CLIP_BANK)) {
      def.clips.forEach((c) => urls.add(c.src));
    }
    for (const slot of Object.values(this.settings.slots || {})) {
      (slot.clips || []).forEach((c) => {
        if (c.src) urls.add(c.src);
      });
    }
    for (const url of urls) {
      if (!this.cache.has(url)) {
        const audio = new Audio(url);
        audio.preload = 'auto';
        audio.load();
        this.cache.set(url, audio);
      }
    }
  }

  _getCtx() {
    if (this.settings.muteAll || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, duration, type = 'sine', gainVal = 0.14, delay = 0) {
    const ctx = this._getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _stopActive() {
    if (this.activeTimer) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeAudio = null;
    }
  }

  playClipObject(clip, fallbackFn) {
    if (this.settings.muteAll || typeof window === 'undefined') return;
    if (this.forceSynthOnly || this.settings.useSynthOnly || !clip?.src) {
      if (fallbackFn) fallbackFn();
      return;
    }
    try {
      this._stopActive();
      let audio = this.cache.get(clip.src);
      if (!audio) {
        audio = new Audio(clip.src);
        audio.preload = 'auto';
        this.cache.set(clip.src, audio);
      }
      const startSec = Math.max(0, Number(clip.startSec) || 0);
      const durationSec = Math.max(0, Number(clip.durationSec) || 0);
      audio.currentTime = startSec;
      audio.volume = 0.95;
      this.activeAudio = audio;
      audio
        .play()
        .then(() => {
          if (durationSec > 0) {
            this.activeTimer = setTimeout(() => {
              if (this.activeAudio === audio) {
                audio.pause();
                audio.currentTime = 0;
                this.activeAudio = null;
              }
            }, durationSec * 1000);
          }
        })
        .catch(() => {
          if (fallbackFn) fallbackFn();
        });
    } catch {
      if (fallbackFn) fallbackFn();
    }
  }

  _playSlot(slotKey, fallbackFn) {
    const cfg = this.getSlotConfig(slotKey);
    const clips = cfg.clips || [];
    if (clips.length === 0) {
      if (fallbackFn) fallbackFn();
      return;
    }
    let idx = 0;
    if (clips.length > 1) {
      const prev = this.lastIndexBySlot.get(slotKey);
      if (cfg.shuffle) {
        do {
          idx = Math.floor(Math.random() * clips.length);
        } while (idx === prev && clips.length > 1);
      } else {
        idx = prev != null ? (prev + 1) % clips.length : 0;
      }
      this.lastIndexBySlot.set(slotKey, idx);
    }
    this.playClipObject(clips[idx], fallbackFn);
  }

  _playSynthBid() {
    this._tone(587.33, 0.09, 'triangle', 0.16, 0);
    this._tone(880, 0.14, 'sine', 0.14, 0.05);
  }

  _playSynthSold() {
    this._tone(110, 0.18, 'triangle', 0.28, 0);
    this._tone(523.25, 0.35, 'triangle', 0.15, 0.08);
    this._tone(659.25, 0.35, 'triangle', 0.14, 0.14);
    this._tone(783.99, 0.45, 'sine', 0.16, 0.2);
    this._tone(1046.5, 0.55, 'sine', 0.14, 0.26);
  }

  _playSynthUnsold() {
    this._tone(311.13, 0.16, 'sine', 0.12, 0);
    this._tone(233.08, 0.28, 'sine', 0.12, 0.12);
  }

  _playSynthDraw() {
    this._tone(392, 0.12, 'sine', 0.1, 0);
    this._tone(493.88, 0.12, 'sine', 0.11, 0.06);
    this._tone(587.33, 0.22, 'triangle', 0.12, 0.12);
  }

  playBid(teamShortCode, { local = false } = {}) {
    if (this.settings.muteAll || this.settings.muteBids) return;
    const now = Date.now();
    if (local) {
      this.pendingLocalEchoes += 1;
      this.lastLocalBidTime = now;
    } else if (this.pendingLocalEchoes > 0 && now - this.lastLocalBidTime < 10000) {
      this.pendingLocalEchoes -= 1;
      return;
    } else if (now - this.lastLocalBidTime >= 10000) {
      this.pendingLocalEchoes = 0;
    }

    const code = String(teamShortCode || '').toUpperCase();
    this._playSlot(`BID_${code}`, () => this._playSynthBid());
  }

  playDraw() {
    if (this.settings.muteAll || this.settings.muteSystem) return;
    this._playSlot('DRAW', () => this._playSynthDraw());
  }

  playSold() {
    if (this.settings.muteAll || this.settings.muteSold) return;
    this._playSlot('SOLD', () => this._playSynthSold());
  }

  playUnsoldSold() {
    if (this.settings.muteAll || this.settings.muteSold) return;
    this._playSlot('UNSOLD_SOLD', () => this._playSynthSold());
  }

  playUnsold() {
    if (this.settings.muteAll || this.settings.muteUnsold) return;
    this._playSlot('UNSOLD', () => this._playSynthUnsold());
  }

  playSetAdvance() {
    if (this.settings.muteAll || this.settings.muteSystem) return;
    this._tone(440, 0.12, 'triangle', 0.12, 0);
    this._tone(554.37, 0.12, 'triangle', 0.12, 0.08);
    this._tone(659.25, 0.24, 'triangle', 0.14, 0.16);
  }

  playStartAuction() {
    if (this.settings.muteAll || this.settings.muteSystem) return;
    this._playSlot('START', () => this.playSetAdvance());
  }
}

export const soundFx = new SoundFX();
