import type { CountdownState } from './countdown';

const PAIRS = 4;
const PAIR_SECONDS = 0.375;
const BEEP_SECONDS = 0.08;
const BEEP_GAP_SECONDS = 0.07;
const FREQUENCY_HZ = 2000;
const VOLUME = 0.15;
const RAMP_SECONDS = 0.005;

let context: AudioContext | null = null;

export function shouldRing(prev: CountdownState, next: CountdownState): boolean {
  return !prev.finished && next.finished;
}

// AudioContext is absent on native platforms, so this also covers non-web.
function audioContext(): AudioContext | null {
  if (!context && typeof AudioContext !== 'undefined') {
    context = new AudioContext();
  }
  return context;
}

// Browsers only allow audio after a user gesture, so call this from a press handler.
export function unlockAlarm(): void {
  try {
    audioContext()?.resume().catch(() => {});
  } catch {
    // Sound is optional; the timer must keep working without it.
  }
}

export function playAlarm(): void {
  try {
    const ctx = audioContext();
    if (!ctx) {
      return;
    }
    ctx.resume().catch(() => {});

    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'square';
    oscillator.frequency.value = FREQUENCY_HZ;
    gain.gain.value = 0;
    oscillator.connect(gain).connect(ctx.destination);

    const startAt = ctx.currentTime;
    for (let pair = 0; pair < PAIRS; pair++) {
      const pairAt = startAt + pair * PAIR_SECONDS;
      beep(gain.gain, pairAt);
      beep(gain.gain, pairAt + BEEP_SECONDS + BEEP_GAP_SECONDS);
    }

    const endAt = startAt + PAIRS * PAIR_SECONDS;
    oscillator.start(startAt);
    oscillator.stop(endAt);
    oscillator.onended = () => gain.disconnect();
  } catch {
    // Sound is optional; the timer must keep working without it.
  }
}

function beep(volume: AudioParam, at: number): void {
  volume.setValueAtTime(0, at);
  volume.linearRampToValueAtTime(VOLUME, at + RAMP_SECONDS);
  volume.setValueAtTime(VOLUME, at + BEEP_SECONDS - RAMP_SECONDS);
  volume.linearRampToValueAtTime(0, at + BEEP_SECONDS);
}
