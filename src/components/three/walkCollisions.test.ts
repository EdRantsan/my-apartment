import { describe, expect, it } from 'vitest';
import { apartmentData } from '../../data';
import {
  buildWalkCollisionBoxes,
  resolveWalkMovement,
  WALK_PLAYER_RADIUS_M,
} from './walkCollisions';

describe('Walk Mode 2.0 collision physics', () => {
  it('blocks walking through solid interior partition wall and slides smoothly along it', () => {
    const boxes = buildWalkCollisionBoxes(apartmentData, {
      'door-bed3': true,
      'door-bed5': true,
      'door-bath': true,
      'door-balcony': false,
      'door-entry': false,
    });

    // Partition between living room (z > 3.15) and bedroom A1-3 (z < 3.026) at x = 3.2 m (solid wall, far from door)
    const result = resolveWalkMovement(3.2, 3.6, 3.8, 2.2, boxes);
    // Must stay on the living room side (z >= 3.15 + radius) while sliding along +X
    expect(result.z).toBeGreaterThanOrEqual(3.15 + WALK_PLAYER_RADIUS_M - 0.01);
    expect(result.x).toBeGreaterThan(3.5);
  });

  it('allows walking cleanly through an open bedroom door and blocks when closed', () => {
    // door-bed3 spans x = 4.64..5.54, wall z = 3.026..3.15
    const closedBoxes = buildWalkCollisionBoxes(apartmentData, { 'door-bed3': false });
    const blocked = resolveWalkMovement(5.09, 3.6, 5.09, 2.4, closedBoxes);
    expect(blocked.z).toBeGreaterThanOrEqual(3.15 + WALK_PLAYER_RADIUS_M - 0.01);

    const openBoxes = buildWalkCollisionBoxes(apartmentData, { 'door-bed3': true });
    const passed = resolveWalkMovement(5.09, 3.6, 5.09, 2.4, openBoxes);
    expect(passed.z).toBeLessThan(2.5);
  });

  it('allows stepping onto balcony when balcony door is open, but stops at outer balcony railing', () => {
    // door-balcony spans z = 3.591..4.540 in facade wall x = 1.57..2.00; balcony outer railing is x = 0.119..0.199
    const openBoxes = buildWalkCollisionBoxes(apartmentData, { 'door-balcony': true });

    // Walk from living room through open balcony door onto balcony
    const onBalcony = resolveWalkMovement(2.4, 4.06, 0.95, 4.06, openBoxes);
    expect(onBalcony.x).toBeLessThan(1.1);

    // Attempt to walk off the 5th-floor balcony west railing (inner edge x = 0.119 m + radius 0.22 m = 0.339 m)
    const clampedAtRailing = resolveWalkMovement(0.95, 4.06, -1.5, 4.06, openBoxes);
    expect(clampedAtRailing.x).toBeGreaterThanOrEqual(0.119 + WALK_PLAYER_RADIUS_M - 0.01);
  });

  it('allows passing through the narrow 80 cm bathroom doorway when open', () => {
    // door-bath spans x = 6.37..7.17, wall z = 7.817..7.941
    const openBoxes = buildWalkCollisionBoxes(apartmentData, { 'door-bath': true });
    const insideBath = resolveWalkMovement(6.77, 7.35, 6.77, 8.35, openBoxes);
    expect(insideBath.z).toBeGreaterThan(8.25);
  });

  it('blocks walking into the built-in bathroom laundry & Vallox cabinet (70x70 cm)', () => {
    const openBoxes = buildWalkCollisionBoxes(apartmentData, { 'door-bath': true });
    // Cabinet occupies x = 5.545..6.245, z = 9.227..9.927
    const blocked = resolveWalkMovement(5.9, 8.95, 5.9, 9.55, openBoxes);
    expect(blocked.z).toBeLessThanOrEqual(9.227 - WALK_PLAYER_RADIUS_M + 0.01);
  });
});
