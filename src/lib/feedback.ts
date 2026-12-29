import type { HouseholdStateDTO } from './types.ts';

const MUTE_KEY = 'wattistry_sound_muted';

export function isSoundMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean) {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore storage limits
  }
}

let audioCtx: AudioContext | null = null;
function getCtx(): AudioContext | null {
  if (typeof window === 'undefined' || isSoundMuted()) return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, delay: number, duration: number, type: OscillatorType = 'triangle', gainPeak = 0.09) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Playful subtle tap sound */
export function playTapChime() {
  playTone(520, 0, 0.06, 'sine', 0.045);
}

/** Rewarding claim ding (e.g. applying an energy-saving action) */
export function playClaimChime() {
  playTone(587.33, 0, 0.14, 'triangle', 0.08);
  playTone(880, 0.065, 0.22, 'triangle', 0.09);
}

/** Celebratory ascending triad (e.g. completing a quest node or earning a badge) */
export function playCelebrateChime() {
  playTone(523.25, 0, 0.14, 'triangle', 0.08);
  playTone(659.25, 0.08, 0.16, 'triangle', 0.08);
  playTone(783.99, 0.16, 0.18, 'triangle', 0.09);
  playTone(1046.5, 0.25, 0.34, 'triangle', 0.1);
}

export interface GamificationStats {
  xp: number;
  level: number;
  levelTitle: string;
  xpIntoLevel: number;
  xpForNextLevel: number;
  levelPct: number;
  verifiedCount: number;
  rhythmDays: number;
}

const LEVEL_TITLES = [
  'Spark Seeker',
  'Watt Watcher',
  'Slab Tamer',
  'Home Optimizer',
  'Grid Guardian',
  'Energy Artisan',
];

/**
 * Computes transparent, earned XP derived purely from real user actions in PostgreSQL.
 */
export function computeGamificationStats(state: HouseholdStateDTO): GamificationStats {
  const verifiedCount = state.appliances.filter((a) => a.verificationStatus === 'verified').length;
  const userProvidedCount = state.appliances.filter((a) => a.verificationStatus === 'user_provided').length;

  const xp =
    state.appliances.length * 15 +
    userProvidedCount * 20 +
    verifiedCount * 60 +
    state.appliedRecommendations.length * 45 +
    state.completedChallenges.length * 100;

  const xpPerLevel = 200;
  const level = Math.floor(xp / xpPerLevel) + 1;
  const xpIntoLevel = xp % xpPerLevel;
  const levelTitle = LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, level - 1)];

  // Gentle check-in counter (never punitive or guilt-inducing)
  const rhythmDays = Math.max(
    1,
    Math.min(30, state.appliedRecommendations.length + state.completedChallenges.length + (state.appliances.length > 0 ? 1 : 0)),
  );

  return {
    xp,
    level,
    levelTitle,
    xpIntoLevel,
    xpForNextLevel: xpPerLevel,
    levelPct: Math.max(8, Math.round((xpIntoLevel / xpPerLevel) * 100)),
    verifiedCount,
    rhythmDays,
  };
}
