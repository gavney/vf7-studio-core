let audioCtx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(freq: number, durationSec: number, type: OscillatorType = 'sine', vol = 0.06) {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  gain.gain.setValueAtTime(vol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + durationSec);
}

export const soundFx = {
  setMuted(val: boolean) {
    muted = val;
  },
  isMuted() {
    return muted;
  },
  click() {
    tone(520, 0.05, 'triangle', 0.04);
  },
  jump() {
    tone(380, 0.09, 'sine', 0.05);
  },
  pickup() {
    tone(740, 0.09, 'triangle', 0.05);
  },
  win() {
    tone(523.25, 0.12, 'triangle', 0.06);
    setTimeout(() => tone(659.25, 0.12, 'triangle', 0.06), 90);
    setTimeout(() => tone(783.99, 0.18, 'triangle', 0.07), 180);
  },
  hit() {
    tone(160, 0.08, 'square', 0.035);
  },
  shoot() {
    tone(880, 0.04, 'square', 0.018);
  },
  explode() {
    tone(110, 0.16, 'sawtooth', 0.04);
  },
  lose() {
    tone(330, 0.15, 'triangle', 0.05);
    setTimeout(() => tone(220, 0.25, 'triangle', 0.05), 140);
  },
};

export type SoundName = 'click' | 'jump' | 'pickup' | 'win' | 'hit' | 'shoot' | 'explode' | 'lose';

export function playSound(name: SoundName): void {
  soundFx[name]();
}
