export const DEFAULT_TEAM_BID_AUDIO = {
  CSK: { src: '/audio/csk-bid.mp3' },
  DC: { src: '/audio/dc-bid.mp3' },
  KKR: { src: '/audio/kkr-bid.mp3' },
  LSG: { src: '/audio/lsg-bid.mp3' },
  MI: { src: '/audio/mi-bid.mp3', maxDurationMs: 1500 },
  PBKS: { src: '/audio/pbks-bid.mp3' },
  RCB: [{ src: '/audio/rcb-bid-1.mp3' }, { src: '/audio/rcb-bid-2.mp3' }],
  RR: { src: '/audio/rr-bid.mp3' },
  SRH: { src: '/audio/srh-bid.mp3' },
};

export const DEFAULT_EVENT_AUDIO = {
  START: '/audio/auction-start.mp3',
  DRAW: '/audio/player-draw.mp3',
  DRAW_2: '/audio/player-draw-2.mp3',
  SOLD: '/audio/player-sold.mp3',
  UNSOLD_SOLD: '/audio/unsold-sold.mp3',
  UNSOLD_1: '/audio/player-unsold.mp3',
  UNSOLD_2: '/audio/player-unsold-2.mp3',
};

const STORAGE_KEY = 'dsec_audio_settings_v1';

const DEFAULT_SETTINGS = {
  muteAll: false,
  muteBids: false,
  muteSold: false,
  muteUnsold: false,
  muteSystem: false,
  useSynthOnly: false,
  customOverrides: {}, // key -> dataUrl or 'synth'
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
    if (typeof window === 'undefined') return;
    const urls = new Set(Object.values(DEFAULT_EVENT_AUDIO));
    for (const entry of Object.values(DEFAULT_TEAM_BID_AUDIO)) {
      if (Array.isArray(entry)) {
        entry.forEach((e) => urls.add(e.src));
      } else {
        urls.add(entry.src);
      }
    }
    for (const val of Object.values(this.settings.customOverrides || {})) {
      if (val && val !== 'synth') urls.add(val);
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

  _playClip(src, maxDurationMs, fallbackFn) {
    if (this.settings.muteAll || typeof window === 'undefined') return;
    if (this.settings.useSynthOnly || src === 'synth') {
      if (fallbackFn) fallbackFn();
      return;
    }
    try {
      this._stopActive();
      let audio = this.cache.get(src);
      if (!audio) {
        audio = new Audio(src);
        audio.preload = 'auto';
        this.cache.set(src, audio);
      }
      audio.currentTime = 0;
      audio.volume = 0.95;
      this.activeAudio = audio;
      audio
        .play()
        .then(() => {
          if (maxDurationMs) {
            this.activeTimer = setTimeout(() => {
              if (this.activeAudio === audio) {
                audio.pause();
                audio.currentTime = 0;
                this.activeAudio = null;
              }
            }, maxDurationMs);
          }
        })
        .catch(() => {
          if (fallbackFn) fallbackFn();
        });
    } catch {
      if (fallbackFn) fallbackFn();
    }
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
    const override = this.settings.customOverrides?.[`BID_${code}`];
    if (override) {
      this._playClip(override, null, () => this._playSynthBid());
      return;
    }

    const entry = DEFAULT_TEAM_BID_AUDIO[code];
    const customClip = Array.isArray(entry)
      ? entry[Math.floor(Math.random() * entry.length)]
      : entry;

    if (customClip) {
      this._playClip(customClip.src, customClip.maxDurationMs, () => this._playSynthBid());
    } else {
      this._playSynthBid();
    }
  }

  _playSynthDraw() {
    this._tone(392, 0.12, 'sine', 0.1, 0);
    this._tone(493.88, 0.12, 'sine', 0.11, 0.06);
    this._tone(587.33, 0.22, 'triangle', 0.12, 0.12);
  }

  playDraw() {
    if (this.settings.muteAll || this.settings.muteSystem) return;
    const override = this.settings.customOverrides?.DRAW;
    if (override) {
      this._playClip(override, null, () => this._playSynthDraw());
      return;
    }
    const clips = [DEFAULT_EVENT_AUDIO.DRAW, DEFAULT_EVENT_AUDIO.DRAW_2];
    const chosen = clips[Math.floor(Math.random() * clips.length)];
    this._playClip(chosen, null, () => this._playSynthDraw());
  }

  playSold() {
    if (this.settings.muteAll || this.settings.muteSold) return;
    const src = this.settings.customOverrides?.SOLD || DEFAULT_EVENT_AUDIO.SOLD;
    this._playClip(src, null, () => this._playSynthSold());
  }

  playUnsoldSold() {
    if (this.settings.muteAll || this.settings.muteSold) return;
    const src = this.settings.customOverrides?.UNSOLD_SOLD || DEFAULT_EVENT_AUDIO.UNSOLD_SOLD;
    this._playClip(src, null, () => this._playSynthSold());
  }

  playUnsold() {
    if (this.settings.muteAll || this.settings.muteUnsold) return;
    const override = this.settings.customOverrides?.UNSOLD;
    if (override) {
      this._playClip(override, null, () => this._playSynthUnsold());
      return;
    }
    const clips = [DEFAULT_EVENT_AUDIO.UNSOLD_1, DEFAULT_EVENT_AUDIO.UNSOLD_2];
    const chosen = clips[Math.floor(Math.random() * clips.length)];
    this._playClip(chosen, null, () => this._playSynthUnsold());
  }

  playSetAdvance() {
    if (this.settings.muteAll || this.settings.muteSystem) return;
    this._tone(440, 0.12, 'triangle', 0.12, 0);
    this._tone(554.37, 0.12, 'triangle', 0.12, 0.08);
    this._tone(659.25, 0.24, 'triangle', 0.14, 0.16);
  }

  playStartAuction() {
    if (this.settings.muteAll || this.settings.muteSystem) return;
    const src = this.settings.customOverrides?.START || DEFAULT_EVENT_AUDIO.START;
    this._playClip(src, null, () => this.playSetAdvance());
  }
}

export const soundFx = new SoundFX();
