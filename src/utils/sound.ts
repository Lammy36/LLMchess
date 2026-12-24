import type { HelperPersona, PieceType } from '../game/types';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'triangle',
  delay = 0
): void {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.012, duration * 0.15));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

function playNoiseBurst(
  ctx: AudioContext,
  duration: number,
  filterFreqStart: number,
  filterFreqEnd: number,
  gainPeak: number,
  delay = 0,
  filterType: BiquadFilterType = 'lowpass'
): void {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }

  const now = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(filterFreqStart, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterFreqEnd), now + duration);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
  src.stop(now + duration + 0.02);
}

export function playMoveSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  // Crisp wooden tap
  playTone(ctx, 210, 95, 0.085, 0.22, 'triangle');
  playTone(ctx, 420, 180, 0.04, 0.08, 'sine');
}

/**
 * Unique piece-specific capture sound effects with tactile timbre and resonance.
 */
export function playCaptureSound(enabled: boolean, pieceType?: PieceType | null): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  switch (pieceType) {
    case 'p':
      // Pawn capture: crisp snappy wood strike + quick snap
      playTone(ctx, 360, 120, 0.075, 0.24, 'square');
      playTone(ctx, 190, 80, 0.09, 0.16, 'triangle', 0.01);
      playNoiseBurst(ctx, 0.04, 3200, 800, 0.08);
      break;

    case 'n':
    case 'b':
      // Minor pieces (Knight/Bishop): punchy crunch with pitch slide & resonant bite
      playTone(ctx, 440, 150, 0.1, 0.28, 'square');
      playTone(ctx, 280, 90, 0.12, 0.2, 'sawtooth', 0.01);
      playNoiseBurst(ctx, 0.07, 4500, 600, 0.14);
      break;

    case 'r':
      // Rook capture: heavy solid wooden thud with deep low-end punch
      playTone(ctx, 220, 60, 0.16, 0.35, 'triangle');
      playTone(ctx, 130, 45, 0.2, 0.3, 'sine', 0.01);
      playNoiseBurst(ctx, 0.12, 1800, 200, 0.24);
      break;

    case 'q':
      // Queen capture: dramatic glass/metallic shattering blast + sub boom & bright bell shimmer
      playTone(ctx, 880, 180, 0.26, 0.28, 'sawtooth');
      playTone(ctx, 120, 38, 0.38, 0.42, 'triangle', 0.01);
      playTone(ctx, 1760, 880, 0.28, 0.15, 'sine', 0.03);
      playNoiseBurst(ctx, 0.25, 6500, 400, 0.32);
      break;

    case 'k':
      // King capture: apocalyptic thunder crash with sub rumble
      playTone(ctx, 1100, 60, 0.45, 0.38, 'sawtooth');
      playTone(ctx, 90, 28, 0.65, 0.48, 'triangle', 0.01);
      playTone(ctx, 2200, 330, 0.32, 0.18, 'square', 0.02);
      playNoiseBurst(ctx, 0.5, 3400, 120, 0.38);
      break;

    default:
      // Fallback versatile capture
      playTone(ctx, 340, 110, 0.095, 0.26, 'square');
      playTone(ctx, 180, 70, 0.11, 0.18, 'triangle', 0.01);
      playNoiseBurst(ctx, 0.06, 3600, 600, 0.12);
      break;
  }
}

export function playCastleSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  playTone(ctx, 220, 100, 0.075, 0.2, 'triangle', 0);
  playTone(ctx, 250, 115, 0.075, 0.2, 'triangle', 0.11);
}

export function playCheckSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  playTone(ctx, 560, 420, 0.14, 0.14, 'sine', 0);
  playTone(ctx, 780, 620, 0.16, 0.1, 'triangle', 0.05);
}

/**
 * Majestic multi-layered checkmate fanfare for victory or dramatic descent for defeat.
 */
export function playCheckmateSound(enabled: boolean, won: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  if (won) {
    // Triumphant royal fanfare: ascending C-E-G-C-E chord progression with brass harmonics
    playTone(ctx, 261.63, 261.63, 0.22, 0.18, 'sawtooth', 0);
    playTone(ctx, 329.63, 329.63, 0.22, 0.18, 'sawtooth', 0.08);
    playTone(ctx, 392.0, 392.0, 0.26, 0.2, 'triangle', 0.16);
    playTone(ctx, 523.25, 523.25, 0.45, 0.24, 'triangle', 0.25);
    playTone(ctx, 659.25, 659.25, 0.55, 0.22, 'sine', 0.28);
    playTone(ctx, 1046.5, 1046.5, 0.65, 0.14, 'sine', 0.32);
    playNoiseBurst(ctx, 0.35, 4200, 800, 0.12, 0.25);
  } else {
    // Tragic dark descent: heavy minor dissonant gong & sinking brass
    playTone(ctx, 349.23, 220, 0.35, 0.22, 'sawtooth', 0);
    playTone(ctx, 277.18, 174.61, 0.42, 0.24, 'triangle', 0.1);
    playTone(ctx, 207.65, 110, 0.55, 0.26, 'triangle', 0.2);
    playTone(ctx, 98, 45, 0.75, 0.34, 'sine', 0.24);
    playNoiseBurst(ctx, 0.45, 1600, 80, 0.25, 0.2);
  }
}

export function playGameEndSound(enabled: boolean, won: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  if (won) {
    playTone(ctx, 523.25, 523.25, 0.18, 0.14, 'triangle', 0);
    playTone(ctx, 659.25, 659.25, 0.18, 0.14, 'triangle', 0.12);
    playTone(ctx, 783.99, 783.99, 0.3, 0.16, 'triangle', 0.24);
  } else {
    playTone(ctx, 392, 349.23, 0.22, 0.14, 'triangle', 0);
    playTone(ctx, 311.13, 261.63, 0.34, 0.15, 'triangle', 0.18);
  }
}

export function playLaserChargeSound(enabled: boolean, isHeal = false): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  if (isHeal) {
    // Ascending celestial harmonic charge
    playTone(ctx, 196, 784, 0.85, 0.16, 'sine', 0);
    playTone(ctx, 392, 1175, 0.85, 0.12, 'triangle', 0.02);
    playTone(ctx, 587, 1568, 0.85, 0.08, 'sine', 0.04);
  } else {
    playTone(ctx, 95, 960, 0.8, 0.14, 'sawtooth', 0);
    playTone(ctx, 145, 1480, 0.8, 0.08, 'triangle', 0.03);
    playTone(ctx, 55, 120, 0.82, 0.12, 'sine', 0);
  }
}

/**
 * Persona-distinct laser firing sounds:
 * - Levy: aggressive searing plasma beam screech + explosive thunder boom.
 * - Mittens: supernatural phased cosmic feline beam + abyssal dimensional drop.
 * - Heal: divine celestial resurrection sweep.
 */
export function playLaserFireSound(
  enabled: boolean,
  persona: HelperPersona = 'levy',
  isHeal = false
): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  if (isHeal) {
    playLaserHealSound(enabled);
    return;
  }

  if (persona === 'mittens') {
    // Mittens: supernatural feline cosmic laser — dual sweeping sine overtones + abyssal dimensional drop
    playTone(ctx, 2200, 140, 0.48, 0.22, 'sine', 0);
    playTone(ctx, 1760, 110, 0.5, 0.18, 'triangle', 0.01);
    playTone(ctx, 75, 26, 0.65, 0.35, 'sine', 0);
    playNoiseBurst(ctx, 0.52, 4800, 220, 0.22, 0, 'bandpass');
    playTone(ctx, 3500, 440, 0.32, 0.08, 'square', 0.02);
  } else {
    // Levy: high-energy searing plasma blast + heavy detonation boom + lightning debris
    playTone(ctx, 1750, 75, 0.44, 0.25, 'sawtooth', 0);
    playTone(ctx, 260, 34, 0.65, 0.36, 'triangle', 0);
    playTone(ctx, 2400, 240, 0.24, 0.12, 'square', 0.01);
    playNoiseBurst(ctx, 0.6, 3200, 120, 0.3, 0);
    playNoiseBurst(ctx, 0.42, 5200, 700, 0.14, 0.07);
  }
}

/**
 * Divine celestial resurrection sound when Levy or Mittens laser-heals the King.
 */
export function playLaserHealSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  // Ascending golden chimes
  const notes = [392.0, 587.33, 783.99, 1174.66, 1567.98];
  notes.forEach((freq, idx) => {
    playTone(ctx, freq, freq, 0.55, 0.14, 'sine', idx * 0.07);
    playTone(ctx, freq * 1.5, freq * 1.5, 0.45, 0.08, 'triangle', idx * 0.07 + 0.02);
  });

  // Holy choir major 7th chord (C-E-G-B)
  playTone(ctx, 261.63, 261.63, 0.9, 0.18, 'triangle', 0.25);
  playTone(ctx, 329.63, 329.63, 0.9, 0.16, 'sine', 0.25);
  playTone(ctx, 392.0, 392.0, 0.9, 0.16, 'sine', 0.25);
  playTone(ctx, 493.88, 493.88, 0.95, 0.14, 'triangle', 0.25);

  // Radiant sparkling holy breath
  playNoiseBurst(ctx, 0.75, 6000, 1200, 0.18, 0.22, 'bandpass');
}

export function playLaserSpareSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  playTone(ctx, 520, 240, 0.28, 0.11, 'triangle', 0);
  playTone(ctx, 260, 190, 0.22, 0.07, 'sine', 0.14);
}

/**
 * Metallic coin toss sound for Levy's 0.5s bonus laser roll.
 */
export function playCoinFlipSound(enabled: boolean, isHeads: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  // Crisp metallic thumb flick & spinning ring
  playTone(ctx, 1850, 2650, 0.16, 0.14, 'sine', 0);
  playTone(ctx, 2790, 3420, 0.22, 0.09, 'triangle', 0.02);
  playTone(ctx, 2100, 1900, 0.12, 0.07, 'sine', 0.14);

  // Result accent right as the 0.5s cutscene lands
  if (isHeads) {
    playTone(ctx, 1046.5, 1318.5, 0.18, 0.15, 'triangle', 0.32);
    playTone(ctx, 1567.98, 2093, 0.2, 0.11, 'sine', 0.36);
  } else {
    playTone(ctx, 520, 340, 0.18, 0.11, 'triangle', 0.32);
  }
}
