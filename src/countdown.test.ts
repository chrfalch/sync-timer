import {
  createCountdown,
  pause,
  reset,
  setDuration,
  start,
  tick,
} from './countdown';

describe('createCountdown', () => {
  it('starts stopped at 30 seconds and not finished', () => {
    expect(createCountdown()).toEqual({
      durationMs: 30000,
      remainingMs: 30000,
      running: false,
      finished: false,
    });
  });
});

describe('start and tick', () => {
  it('counts down by the elapsed time while running', () => {
    const state = tick(start(createCountdown()), 1000);
    expect(state.remainingMs).toBe(29000);
    expect(state.running).toBe(true);
    expect(state.finished).toBe(false);
  });

  it('ignores ticks while stopped', () => {
    const idle = createCountdown();
    expect(tick(idle, 1000)).toBe(idle);
  });
});

describe('pause', () => {
  it('stops the countdown and keeps the remaining time', () => {
    const paused = pause(tick(start(createCountdown()), 4000));
    expect(paused.running).toBe(false);
    expect(paused.remainingMs).toBe(26000);
    expect(tick(paused, 5000).remainingMs).toBe(26000);
  });

  it('keeps a finished countdown finished', () => {
    const finished = tick(start(createCountdown()), 30000);
    expect(pause(finished).finished).toBe(true);
  });
});

describe('reset', () => {
  it('restores 30 seconds, stops, and is not finished', () => {
    const state = reset(tick(start(createCountdown()), 10000));
    expect(state).toEqual({
      durationMs: 30000,
      remainingMs: 30000,
      running: false,
      finished: false,
    });
  });

  it('clears a finish', () => {
    const finished = tick(start(createCountdown()), 30000);
    expect(reset(finished).finished).toBe(false);
  });
});

describe('finishing', () => {
  it('finishes, stops and rearms when remaining time reaches zero', () => {
    const state = tick(start(createCountdown()), 30000);
    expect(state.finished).toBe(true);
    expect(state.remainingMs).toBe(30000);
    expect(state.running).toBe(false);
  });

  it('finishes once for a tick that passes zero, and drops the excess', () => {
    const state = tick(start(createCountdown()), 31500);
    expect(state.finished).toBe(true);
    expect(state.remainingMs).toBe(30000);
    expect(state.running).toBe(false);
  });

  it('clears the finish when started again', () => {
    const finished = tick(start(createCountdown()), 30000);
    const restarted = start(finished);
    expect(restarted.finished).toBe(false);
    expect(restarted.running).toBe(true);
  });
});

describe.each([60000, 90000])('a %d ms update time', (durationMs) => {
  it('starts stopped at the chosen length', () => {
    expect(createCountdown(durationMs)).toEqual({
      durationMs,
      remainingMs: durationMs,
      running: false,
      finished: false,
    });
  });

  it('does not finish before the chosen length', () => {
    const state = tick(start(createCountdown(durationMs)), durationMs - 1);
    expect(state.finished).toBe(false);
    expect(state.remainingMs).toBe(1);
  });

  it('finishes at the chosen length and rearms to it', () => {
    const state = tick(start(createCountdown(durationMs)), durationMs);
    expect(state.finished).toBe(true);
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
      finished: false,
    });
  });

  it('clears a finish', () => {
    const finished = tick(start(createCountdown()), 30000);
    expect(setDuration(finished, 90000).finished).toBe(false);
  });
});
