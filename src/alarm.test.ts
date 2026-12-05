import { shouldRing } from './alarm';
import { createCountdown, pause, reset, setDuration, start, tick } from './countdown';

describe('shouldRing', () => {
  it('rings when a cycle finishes', () => {
    const prev = start(createCountdown());
    expect(shouldRing(prev, tick(prev, 30000))).toBe(true);
  });

  it('does not ring partway through a cycle', () => {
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
});
