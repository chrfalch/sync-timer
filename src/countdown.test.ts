import {
  createCountdown,
  pause,
  reset,
  setDuration,
  start,
  tick,
} from './countdown';

describe('createCountdown', () => {
  it('starts stopped at 30 seconds with zero cycles', () => {
    expect(createCountdown()).toEqual({
      durationMs: 30000,
      remainingMs: 30000,
      running: false,
      cycles: 0,
    });
  });
});

describe('start and tick', () => {
  it('counts down by the elapsed time while running', () => {
    const state = tick(start(createCountdown()), 1000);
    expect(state.remainingMs).toBe(29000);
    expect(state.running).toBe(true);
  });

  it('ignores ticks while stopped', () => {
    const state = tick(createCountdown(), 1000);
    expect(state.remainingMs).toBe(30000);
    expect(state.cycles).toBe(0);
  });
});

describe('pause', () => {
  it('stops the countdown and keeps the remaining time', () => {
    const paused = pause(tick(start(createCountdown()), 4000));
    expect(paused.running).toBe(false);
    expect(paused.remainingMs).toBe(26000);
    expect(tick(paused, 5000).remainingMs).toBe(26000);
  });
});

describe('reset', () => {
  it('restores 30 seconds, stops, and clears the cycle count', () => {
    const state = reset(tick(start(createCountdown()), 10000));
    expect(state).toEqual({
      durationMs: 30000,
      remainingMs: 30000,
      running: false,
      cycles: 0,
    });
  });
});

describe('cycle count', () => {
  it('completes a cycle when remaining time reaches zero', () => {
    const state = tick(start(createCountdown()), 30000);
    expect(state.cycles).toBe(1);
    expect(state.remainingMs).toBe(30000);
    expect(state.running).toBe(false);
  });

  it('counts one cycle for a tick that passes zero, and drops the excess', () => {
    const state = tick(start(createCountdown()), 31500);
    expect(state.cycles).toBe(1);
    expect(state.remainingMs).toBe(30000);
  });

  it('counts each completed cycle across starts', () => {
    let state = createCountdown();
    for (let i = 0; i < 3; i += 1) {
      state = tick(start(state), 30000);
    }
    expect(state.cycles).toBe(3);
  });

  it('keeps the count when a cycle is paused partway', () => {
    let state = tick(start(createCountdown()), 30000);
    state = pause(tick(start(state), 10000));
    expect(state.cycles).toBe(1);
    expect(state.remainingMs).toBe(20000);
  });
});

describe.each([60000, 90000])('a %d ms update time', (durationMs) => {
  it('starts stopped at the chosen length', () => {
    expect(createCountdown(durationMs)).toEqual({
      durationMs,
      remainingMs: durationMs,
      running: false,
      cycles: 0,
    });
  });

  it('does not finish a cycle before the chosen length', () => {
    const state = tick(start(createCountdown(durationMs)), durationMs - 1);
    expect(state.cycles).toBe(0);
    expect(state.remainingMs).toBe(1);
  });

  it('finishes a cycle at the chosen length and rearms to it', () => {
    const state = tick(start(createCountdown(durationMs)), durationMs);
    expect(state.cycles).toBe(1);
    expect(state.remainingMs).toBe(durationMs);
  });

  it('resets back to the chosen length', () => {
    const state = reset(tick(start(createCountdown(durationMs)), 5000));
    expect(state.remainingMs).toBe(durationMs);
  });
});

describe('setDuration', () => {
  it('stops a running countdown and resets it to the new length', () => {
    const running = tick(start(createCountdown()), 10000);
    expect(setDuration(running, 60000)).toEqual({
      durationMs: 60000,
      remainingMs: 60000,
      running: false,
      cycles: 0,
    });
  });

  it('keeps the cycle count', () => {
    let state = tick(start(createCountdown()), 30000);
    state = tick(start(state), 30000);
    state = setDuration(state, 90000);
    expect(state.cycles).toBe(2);
    expect(state.durationMs).toBe(90000);
    expect(state.remainingMs).toBe(90000);
  });
});
