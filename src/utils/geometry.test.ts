import { describe, expect, it } from 'vitest';
import { apartmentData } from '../data';
import {
  buildSnapIndex,
  computePolygonAreaM2,
  computePolygonBounds,
  computeRoomMetrics,
  constrainOrthogonal,
  distanceCm,
  findSmartGuides,
  findSnapTarget,
  formatCm,
  polygonToSvgPoints,
} from './geometry';

describe('geometry utilities', () => {
  it('computes Euclidean distance and formats centimeters cleanly', () => {
    expect(distanceCm({ x: 0, y: 0 }, { x: 300, y: 400 })).toBe(500);
    expect(formatCm(120)).toBe('120');
    expect(formatCm(120.04)).toBe('120');
    expect(formatCm(120.46)).toBe('120.5');
  });

  it('computes polygon area (m²) and bounding box accurately', () => {
    const rect = [
      { x: 100, y: 200 },
      { x: 500, y: 200 },
      { x: 500, y: 500 },
      { x: 100, y: 500 },
    ];
    // 400 cm x 300 cm = 12 m²
    expect(computePolygonAreaM2(rect)).toBeCloseTo(12.0, 5);
    expect(computePolygonBounds(rect)).toEqual({ x: 100, y: 200, width: 400, height: 300 });
    expect(polygonToSvgPoints(rect)).toBe('100.0,200.0 500.0,200.0 500.0,500.0 100.0,500.0');
  });

  it('computes room wall metrics subtracting openings and open boundaries', () => {
    const bathroom = apartmentData.rooms.find((r) => r.id === 'room-a1-4');
    expect(bathroom).toBeDefined();
    const metrics = computeRoomMetrics(bathroom!, apartmentData.openings);
    expect(metrics.perimeterM).toBeGreaterThan(7.5);
    expect(metrics.grossWallAreaM2).toBeGreaterThan(metrics.netWallAreaM2);
    expect(metrics.connectedOpenings.some((o) => o.id === 'door-bath')).toBe(true);
  });

  it('constrains ruler lines orthogonally along the dominant axis', () => {
    const anchor = { x: 200, y: 300 };
    expect(constrainOrthogonal(anchor, { x: 320, y: 315 })).toEqual({ x: 320, y: 300 });
    expect(constrainOrthogonal(anchor, { x: 212, y: 450 })).toEqual({ x: 200, y: 450 });
  });

  it('snaps to corners first, then midpoints, then edges, and generates smart guides', () => {
    const snapIndex = buildSnapIndex(apartmentData, true);
    expect(snapIndex.corners.length).toBeGreaterThan(20);
    expect(snapIndex.midpoints.length).toBeGreaterThan(10);
    expect(snapIndex.edges.length).toBeGreaterThan(40);

    const firstCorner = snapIndex.corners[0];
    const cornerHit = findSnapTarget(
      { x: firstCorner.x + 1.5, y: firstCorner.y - 1.2 },
      snapIndex,
      8,
      true,
    );
    expect(cornerHit?.kind).toBe('corner');
    expect(cornerHit?.point).toEqual(firstCorner);

    expect(findSnapTarget(firstCorner, snapIndex, 8, false)).toBeNull();

    const { guides, alignedPoint } = findSmartGuides(
      { x: firstCorner.x + 2, y: firstCorner.y + 85 },
      snapIndex,
      null,
      4,
    );
    expect(guides.some((g) => g.orientation === 'v' && g.coord === firstCorner.x)).toBe(true);
    expect(alignedPoint.x).toBe(firstCorner.x);
  });
});
