import { shouldRing } from './alarm';
import { createCountdown, pause, reset, setDuration, start, tick } from './countdown';

describe('shouldRing', () => {
  it('rings when a tick reaches zero', () => {
    const prev = start(createCountdown());
    expect(shouldRing(prev, tick(prev, 30000))).toBe(true);
  });

  it('does not ring partway through the countdown', () => {
    const prev = start(createCountdown());
    expect(shouldRing(prev, tick(prev, 10000))).toBe(false);
  });

  it('does not ring on start, pause, reset or a new update time', () => {
    const idle = createCountdown();
    const running = start(idle);
    expect(shouldRing(idle, running)).toBe(false);
    expect(shouldRing(running, pause(running))).toBe(false);
    expect(shouldRing(running, reset(running))).toBe(false);
    expect(shouldRing(running, setDuration(running, 60000))).toBe(false);
  });

  it('does not ring again when a finished countdown is paused', () => {
    const finished = tick(start(createCountdown()), 30000);
    expect(shouldRing(finished, pause(finished))).toBe(false);
  });

  it('rings again on the second finish after a new start', () => {
    const firstFinish = tick(start(createCountdown()), 30000);
    const restarted = start(firstFinish);
    expect(shouldRing(firstFinish, restarted)).toBe(false);
    expect(shouldRing(restarted, tick(restarted, 30000))).toBe(true);
  });
});
