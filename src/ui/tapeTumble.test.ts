import { describe, expect, it } from 'vitest';
import { tipPose } from './tapeTumble';

/** Lowest point of the box, which has to stay on the floor while it tips. */
function lowest(deg: number, w: number, h: number): number {
  const { y } = tipPose(deg, w, h);
  const a = (deg * Math.PI) / 180;
  return y + (Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * h) / 2;
}

describe('tipPose', () => {
  it('starts where the cassette sits', () => {
    expect(tipPose(0, 100, 64)).toEqual({ x: 0, y: 0, deg: 0 });
  });

  it('stands on its end after a quarter turn', () => {
    const pose = tipPose(90, 100, 64);
    expect(pose.x).toBeCloseTo(82);
    expect(pose.y).toBeCloseTo(-18);
  });

  it('never sinks through or leaves the floor', () => {
    for (let deg = 0; deg <= 180; deg += 5) expect(lowest(deg, 100, 64)).toBeCloseTo(32);
  });
});
