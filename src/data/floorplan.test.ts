import { describe, expect, it } from 'vitest';
import { apartmentData } from './index';
import { computePolygonAreaM2 } from '../utils/geometry';

describe('apartmentData schema & geometric integrity', () => {
  it('has all 6 expected rooms with polygon areas matching computedAreaM2', () => {
    expect(apartmentData.rooms.length).toBe(6);

    for (const room of apartmentData.rooms) {
      expect(room.polygon.length).toBeGreaterThanOrEqual(4);
      const area = computePolygonAreaM2(room.polygon);
      expect(Math.abs(area - room.computedAreaM2)).toBeLessThan(0.15);
      expect(room.ceilingHeightCm).toBeGreaterThanOrEqual(220);
      expect(room.ceilingHeightCm).toBeLessThanOrEqual(300);
    }
  });

  it('has valid wall references and room links on all openings', () => {
    const wallIds = new Set(apartmentData.walls.map((w) => w.id));
    const roomIds = new Set(apartmentData.rooms.map((r) => r.id));

    for (const op of apartmentData.openings) {
      expect(wallIds.has(op.wallId)).toBe(true);
      expect(op.widthCm).toBeGreaterThan(40);
      expect(op.heightCm).toBeGreaterThan(100);
      for (const rId of op.connectsRooms) {
        if (rId !== 'exterior' && rId !== 'corridor') {
          expect(roomIds.has(rId)).toBe(true);
        }
      }
    }
  });

  it('has valid room references and positive dimensions on all fixtures and furniture', () => {
    const roomIds = new Set(apartmentData.rooms.map((r) => r.id));

    for (const fix of apartmentData.fixtures) {
      expect(roomIds.has(fix.roomId)).toBe(true);
      expect(fix.widthCm).toBeGreaterThan(0);
      expect(fix.depthCm).toBeGreaterThan(0);
      expect(fix.heightCm).toBeGreaterThan(0);
    }

    for (const item of apartmentData.furniture) {
      expect(roomIds.has(item.roomId)).toBe(true);
      expect(item.widthCm).toBeGreaterThan(0);
      expect(item.depthCm).toBeGreaterThan(0);
      expect(item.heightCm).toBeGreaterThan(0);
    }
  });

  it('has clean, anonymized public apartment metadata', () => {
    expect(apartmentData.meta.apartmentCode).toBe('A1');
    expect(apartmentData.meta.totalAreaM2).toBeGreaterThan(0);
    expect(apartmentData.meta.boundsCm.width).toBeGreaterThan(0);
    expect(apartmentData.meta.boundsCm.height).toBeGreaterThan(0);
  });
});
