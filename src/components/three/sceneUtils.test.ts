import { describe, expect, it } from 'vitest';
import { createWorldUvBoxGeometry } from './sceneUtils';

describe('createWorldUvBoxGeometry', () => {
  it('scales every BoxGeometry face UV to exact world meters (1 UV unit = 1 m)', () => {
    const geo = createWorldUvBoxGeometry(3.2, 2.6, 0.25);
    const uv = geo.getAttribute('uv');

    // +X / -X faces (verts 0..7): U spans depth (0.25), V spans height (2.6)
    let maxU0 = 0;
    let maxV0 = 0;
    for (let i = 0; i < 4; i++) {
      maxU0 = Math.max(maxU0, uv.getX(i));
      maxV0 = Math.max(maxV0, uv.getY(i));
    }
    expect(maxU0).toBeCloseTo(0.25, 4);
    expect(maxV0).toBeCloseTo(2.6, 4);

    // +Y / -Y faces (verts 8..15): U spans width (3.2), V spans depth (0.25)
    let maxU2 = 0;
    let maxV2 = 0;
    for (let i = 8; i < 12; i++) {
      maxU2 = Math.max(maxU2, uv.getX(i));
      maxV2 = Math.max(maxV2, uv.getY(i));
    }
    expect(maxU2).toBeCloseTo(3.2, 4);
    expect(maxV2).toBeCloseTo(0.25, 4);

    // +Z / -Z faces (verts 16..23): U spans width (3.2), V spans height (2.6)
    let maxU4 = 0;
    let maxV4 = 0;
    for (let i = 16; i < 20; i++) {
      maxU4 = Math.max(maxU4, uv.getX(i));
      maxV4 = Math.max(maxV4, uv.getY(i));
    }
    expect(maxU4).toBeCloseTo(3.2, 4);
    expect(maxV4).toBeCloseTo(2.6, 4);

    geo.dispose();
  });
});
