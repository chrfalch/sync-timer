import { BASE_HEIGHT, BASE_WIDTH, fitScale, MAX_SCALE, MIN_SCALE } from './layout';

describe('fitScale', () => {
  it('is 1 when the frame matches the base design size', () => {
    expect(fitScale(BASE_WIDTH, BASE_HEIGHT)).toBe(1);
  });

  it('follows the tighter of width and height', () => {
    expect(fitScale(BASE_WIDTH * 2, BASE_HEIGHT)).toBe(1);
    expect(fitScale(BASE_WIDTH, BASE_HEIGHT * 2)).toBe(1);
    expect(fitScale(BASE_WIDTH * 1.5, BASE_HEIGHT * 2)).toBe(1.5);
  });

  it('shrinks in a small frame', () => {
    expect(fitScale(BASE_WIDTH * 0.75, BASE_HEIGHT * 0.75)).toBe(0.75);
  });

  it('stays inside its limits', () => {
    expect(fitScale(10, 10)).toBe(MIN_SCALE);
    expect(fitScale(100000, 100000)).toBe(MAX_SCALE);
  });

  it('returns 1 before the frame is measured', () => {
    expect(fitScale(0, 0)).toBe(1);
  });
});
