const TEAM_BID_AUDIO = {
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

class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _getCtx() {
    if (this.muted || typeof window === 'undefined') return null;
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

  playBid(teamShortCode) {
    const code = String(teamShortCode || '').toUpperCase();
    const entry = TEAM_BID_AUDIO[code];
    const customClip = Array.isArray(entry)
      ? entry[Math.floor(Math.random() * entry.length)]
      : entry;
    if (customClip) {
      if (this.muted || typeof window === 'undefined') return;
      try {
        const audio = new Audio(customClip.src);
        audio.volume = 0.95;
        audio
          .play()
          .then(() => {
            if (customClip.maxDurationMs) {
              setTimeout(() => {
                audio.pause();
                audio.currentTime = 0;
              }, customClip.maxDurationMs);
            }
          })
          .catch(() => {
            this._tone(587.33, 0.09, 'triangle', 0.16, 0);
            this._tone(880, 0.14, 'sine', 0.14, 0.05);
          });
        return;
      } catch {
        // fallback below
      }
    }
    this._tone(587.33, 0.09, 'triangle', 0.16, 0);
    this._tone(880, 0.14, 'sine', 0.14, 0.05);
  }

  playDraw() {
    this._tone(392, 0.12, 'sine', 0.1, 0);
    this._tone(493.88, 0.12, 'sine', 0.11, 0.06);
    this._tone(587.33, 0.22, 'triangle', 0.12, 0.12);
  }

  _playSynthSold() {
    this._tone(110, 0.18, 'triangle', 0.28, 0);
    this._tone(523.25, 0.35, 'triangle', 0.15, 0.08);
    this._tone(659.25, 0.35, 'triangle', 0.14, 0.14);
    this._tone(783.99, 0.45, 'sine', 0.16, 0.2);
    this._tone(1046.5, 0.55, 'sine', 0.14, 0.26);
  }

  playSold() {
    if (this.muted || typeof window === 'undefined') return;
    try {
      const audio = new Audio('/audio/player-sold.mp3');
      audio.volume = 0.95;
      audio.play().catch(() => {
        this._playSynthSold();
      });
    } catch {
      this._playSynthSold();
    }
  }

  playUnsold() {
    if (this.muted || typeof window === 'undefined') return;
    const clips = ['/audio/player-unsold.mp3', '/audio/player-unsold-2.mp3'];
    const chosen = clips[Math.floor(Math.random() * clips.length)];
    try {
      const audio = new Audio(chosen);
      audio.volume = 0.95;
      audio.play().catch(() => {
        this._tone(311.13, 0.16, 'sine', 0.12, 0);
        this._tone(233.08, 0.28, 'sine', 0.12, 0.12);
      });
    } catch {
      this._tone(311.13, 0.16, 'sine', 0.12, 0);
      this._tone(233.08, 0.28, 'sine', 0.12, 0.12);
    }
  }

  playSetAdvance() {
    this._tone(440, 0.12, 'triangle', 0.12, 0);
    this._tone(554.37, 0.12, 'triangle', 0.12, 0.08);
    this._tone(659.25, 0.24, 'triangle', 0.14, 0.16);
  }

  playStartAuction() {
    if (this.muted || typeof window === 'undefined') return;
    try {
      const audio = new Audio('/audio/auction-start.mp3');
      audio.volume = 0.9;
      audio.play().catch(() => {
        this.playSetAdvance();
      });
    } catch {
      this.playSetAdvance();
    }
  }

  playUnsoldSold() {
    if (this.muted || typeof window === 'undefined') return;
    try {
      const audio = new Audio('/audio/unsold-sold.mp3');
      audio.volume = 0.95;
      audio.play().catch(() => {
        this.playSold();
      });
    } catch {
      this.playSold();
    }
  }
}

export const soundFx = new SoundFX();
