export type CountdownState = {
  durationMs: number;
  remainingMs: number;
  running: boolean;
  cycles: number;
};

export const CYCLE_DURATION_MS = 30000;

export function createCountdown(durationMs: number = CYCLE_DURATION_MS): CountdownState {
  return { durationMs, remainingMs: durationMs, running: false, cycles: 0 };
}

export function start(state: CountdownState): CountdownState {
  return { ...state, running: true };
}

export function pause(state: CountdownState): CountdownState {
  return { ...state, running: false };
}

export function reset(state: CountdownState): CountdownState {
  return createCountdown(state.durationMs);
}

export function tick(state: CountdownState, elapsedMs: number): CountdownState {
  if (!state.running) {
    return state;
  }
  const remainingMs = state.remainingMs - elapsedMs;
  if (remainingMs > 0) {
    return { ...state, remainingMs };
  }
  return { ...state, remainingMs: state.durationMs, running: false, cycles: state.cycles + 1 };
}

export function setDuration(state: CountdownState, durationMs: number): CountdownState {
  return { ...createCountdown(durationMs), cycles: state.cycles };
}
