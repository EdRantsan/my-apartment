import { describe, expect, it } from 'vitest';
import { BOLLARDS, PARKED_CARS, STREET_LAMPS } from './ExteriorStreetAndParking3D';
import { buildShrubList, buildTreeList } from './ExteriorTreesAndShrubs3D';
import {
  orientedRectCorners,
  PARKING_BAYS,
  pointInOrientedRect,
  pointInRect,
  rectOverlapsOrientedRect,
  rectsOverlap,
  SITE_BUILDINGS_AABB,
  SITE_BUILDINGS_OBB,
  SITE_ROADS,
  SITE_ZONES,
  type OrientedRect2D,
} from './siteLayout';
import { SURROUNDING_HOUSES } from './SurroundingHouses3D';

const SURROUNDING_OBBS: OrientedRect2D[] = SURROUNDING_HOUSES.map((h) => ({
  id: h.id,
  cx: h.x,
  cz: h.z,
  halfW: h.widthX / 2,
  halfD: h.lengthZ / 2,
  yaw: h.yaw,
}));

describe('siteLayout exterior 1:1 collision invariants', () => {
  it('keeps elevated gravel deck & left terrace strictly clear of A-K1 and rotated A-K2 1st floors', () => {
    const decks = [
      SITE_ZONES.A_GRAVEL_DECK_FRONT,
      SITE_ZONES.A_GRAVEL_DECK_COURT,
      SITE_ZONES.A_LEFT_TERRACE,
    ];
    for (const deck of decks) {
      expect(rectsOverlap(deck, SITE_BUILDINGS_AABB.A_K1, 0.005), `${deck.id} vs A_K1`).toBe(false);
      expect(rectsOverlap(deck, SITE_BUILDINGS_AABB.A_E3, 0.005), `${deck.id} vs A_E3`).toBe(false);
      expect(
        rectOverlapsOrientedRect(deck, SITE_BUILDINGS_OBB.A_K2, 0.005),
        `${deck.id} vs rotated A_K2`,
      ).toBe(false);
    }
  });

  it('has zero road-on-road overlaps so pavers never z-fight at junctions', () => {
    const roads = Object.values(SITE_ROADS);
    for (let i = 0; i < roads.length; i++) {
      for (let j = i + 1; j < roads.length; j++) {
        expect(
          rectsOverlap(roads[i], roads[j], 0.01),
          `Road overlap: ${roads[i].id} vs ${roads[j].id}`,
        ).toBe(false);
      }
    }
  });

  it('keeps all parking bays clear of buildings and road lanes', () => {
    const bays = Object.values(PARKING_BAYS);
    const buildingsAabb = Object.values(SITE_BUILDINGS_AABB);
    const buildingsObb = Object.values(SITE_BUILDINGS_OBB);
    const roads = Object.values(SITE_ROADS);

    for (const bay of bays) {
      for (const b of buildingsAabb) {
        expect(rectsOverlap(bay, b, 0.01), `Bay ${bay.id} vs ${b.id}`).toBe(false);
      }
      for (const b of buildingsObb) {
        expect(rectOverlapsOrientedRect(bay, b, 0.01), `Bay ${bay.id} vs ${b.id}`).toBe(false);
      }
      for (const r of roads) {
        expect(rectsOverlap(bay, r, 0.01), `Bay ${bay.id} vs road ${r.id}`).toBe(false);
      }
    }
    for (const h of SURROUNDING_OBBS) {
      for (const r of roads) {
        expect(rectOverlapsOrientedRect(r, h, 0.01), `House ${h.id} vs road ${r.id}`).toBe(false);
      }
      for (const bay of bays) {
        expect(rectOverlapsOrientedRect(bay, h, 0.01), `House ${h.id} vs bay ${bay.id}`).toBe(false);
      }
    }
  });

  it('places every tree clear of buildings, roads, parking bays, ramp, gravel deck, playground & pond', () => {
    const trees = buildTreeList();
    const buildingsAabb = Object.values(SITE_BUILDINGS_AABB);
    const buildingsObb = [...Object.values(SITE_BUILDINGS_OBB), ...SURROUNDING_OBBS];
    const roads = Object.values(SITE_ROADS);
    const bays = Object.values(PARKING_BAYS);
    const hardZones = [
      SITE_ZONES.A_RAMP_HOLE,
      SITE_ZONES.A_GRAVEL_DECK_FRONT,
      SITE_ZONES.A_GRAVEL_DECK_COURT,
      SITE_ZONES.A_LEFT_TERRACE,
      SITE_ZONES.A_WASTE_SHELTER,
    ];

    const violations: string[] = [];
    for (const t of trees) {
      const label = `Tree(seed=${t.seed}, x=${t.x.toFixed(1)}, z=${t.z.toFixed(1)})`;
      for (const b of buildingsAabb) {
        if (pointInRect(t.x, t.z, b, 0.4)) violations.push(`${label} inside ${b.id}`);
      }
      for (const b of buildingsObb) {
        if (pointInOrientedRect(t.x, t.z, b, 0.4)) violations.push(`${label} inside ${b.id}`);
      }
      for (const r of roads) {
        if (pointInRect(t.x, t.z, r, 0.25)) violations.push(`${label} on road ${r.id}`);
      }
      for (const bay of bays) {
        if (pointInRect(t.x, t.z, bay, 0.15)) violations.push(`${label} in parking bay ${bay.id}`);
      }
      for (const z of hardZones) {
        if (pointInRect(t.x, t.z, z, 0.2)) violations.push(`${label} in zone ${z.id}`);
      }
      if (pointInOrientedRect(t.x, t.z, SITE_ZONES.A_PLAYGROUND, 0.3)) {
        violations.push(`${label} inside A_PLAYGROUND`);
      }
      if (pointInOrientedRect(t.x, t.z, SITE_ZONES.POND_G, 0.2)) {
        violations.push(`${label} inside POND_G water`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('places every shrub clear of building interiors, roads, parking bays & ramp pit', () => {
    const shrubs = buildShrubList();
    const buildingsAabb = Object.values(SITE_BUILDINGS_AABB);
    const buildingsObb = Object.values(SITE_BUILDINGS_OBB);
    const roads = Object.values(SITE_ROADS);
    const bays = Object.values(PARKING_BAYS);

    const violations: string[] = [];
    shrubs.forEach((s, idx) => {
      const label = `Shrub(#${idx}, x=${s.x.toFixed(2)}, z=${s.z.toFixed(2)})`;
      for (const b of buildingsAabb) {
        if (pointInRect(s.x, s.z, b, -0.05)) violations.push(`${label} inside ${b.id}`);
      }
      for (const b of buildingsObb) {
        if (pointInOrientedRect(s.x, s.z, b, -0.05)) violations.push(`${label} inside ${b.id}`);
      }
      for (const r of roads) {
        if (pointInRect(s.x, s.z, r, 0.05)) violations.push(`${label} on road ${r.id}`);
      }
      for (const bay of bays) {
        if (pointInRect(s.x, s.z, bay, 0.05)) violations.push(`${label} in parking bay ${bay.id}`);
      }
      if (pointInRect(s.x, s.z, SITE_ZONES.A_RAMP_HOLE, 0.05)) {
        violations.push(`${label} inside ramp hole`);
      }
    });
    expect(violations).toEqual([]);
  });

  it('places every parked car cleanly inside an assigned parking bay & clear of roads/buildings', () => {
    const bays = Object.values(PARKING_BAYS);
    const roads = Object.values(SITE_ROADS);
    const violations: string[] = [];

    PARKED_CARS.forEach((c, idx) => {
      const carObb: OrientedRect2D = {
        id: `car-${idx}`,
        cx: c.x,
        cz: c.z,
        halfW: c.width / 2,
        halfD: c.length / 2,
        yaw: c.yaw,
      };
      const corners = orientedRectCorners(carObb);
      const insideAnyBay = bays.some((bay) =>
        corners.every(([x, z]) => pointInRect(x, z, bay, 0.12)),
      );
      if (!insideAnyBay) {
        violations.push(`Car #${idx} (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) overhangs its parking bay`);
      }
      for (const r of roads) {
        if (rectOverlapsOrientedRect(r, carObb, 0.12)) {
          violations.push(`Car #${idx} intrudes into road ${r.id}`);
        }
      }
    });
    expect(violations).toEqual([]);
  });

  it('keeps all streetlamps and bollards clear of buildings, parking bays, and carriageways', () => {
    const buildingsAabb = Object.values(SITE_BUILDINGS_AABB);
    const buildingsObb = Object.values(SITE_BUILDINGS_OBB);
    const roads = Object.values(SITE_ROADS);
    const bays = Object.values(PARKING_BAYS);
    const fixtures = [
      ...STREET_LAMPS.map((l, i) => ({ id: `lamp-${i}`, x: l.x, z: l.z })),
      ...BOLLARDS.map((b, i) => ({ id: `bollard-${i}`, x: b.x, z: b.z })),
    ];

    const violations: string[] = [];
    for (const f of fixtures) {
      for (const b of buildingsAabb) {
        if (pointInRect(f.x, f.z, b, 0.05)) violations.push(`${f.id} inside ${b.id}`);
      }
      for (const b of buildingsObb) {
        if (pointInOrientedRect(f.x, f.z, b, 0.05)) violations.push(`${f.id} inside ${b.id}`);
      }
      for (const r of roads) {
        if (pointInRect(f.x, f.z, r, -0.05)) violations.push(`${f.id} inside road ${r.id}`);
      }
      for (const bay of bays) {
        if (pointInRect(f.x, f.z, bay, -0.05)) violations.push(`${f.id} inside parking bay ${bay.id}`);
      }
    }
    expect(violations).toEqual([]);
  });
});
