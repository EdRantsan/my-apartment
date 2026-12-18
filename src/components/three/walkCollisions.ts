import type { FloorplanData, Point2D } from '../../types/floorplan';

export interface CollisionBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const WALK_PLAYER_RADIUS_M = 0.22;

const APARTMENT_BOUNDS_M = {
  minX: 0.30,
  maxX: 8.32,
  minZ: 0.38,
  maxZ: 9.90,
};

function polygonToAabbM(polygon: Point2D[]): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of polygon) {
    const x = p.x * 0.01;
    const z = p.y * 0.01;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
}

/**
 * Subtract 1D intervals `[a, b]` from `[start, end]`, returning remaining solid intervals.
 */
function subtractIntervals(
  start: number,
  end: number,
  cutouts: Array<[number, number]>,
): Array<[number, number]> {
  if (cutouts.length === 0) return [[start, end]];
  const sorted = [...cutouts].sort((a, b) => a[0] - b[0]);
  const result: Array<[number, number]> = [];
  let cursor = start;

  for (const [cStart, cEnd] of sorted) {
    if (cEnd <= cursor) continue;
    if (cStart >= end) break;
    if (cStart > cursor + 0.01) {
      result.push([cursor, Math.min(cStart, end)]);
    }
    cursor = Math.max(cursor, cEnd);
  }

  if (cursor < end - 0.01) {
    result.push([cursor, end]);
  }
  return result;
}

/**
 * Builds 2D axis-aligned collision boxes (in meters) from apartment walls, engineering shafts,
 * and balcony railings. Passable open doors (`door-interior`, `balcony-door` when `openDoors[id]`)
 * carve clear doorway passages out of their host wall; closed doors and windows remain solid.
 */
export function buildWalkCollisionBoxes(
  data: FloorplanData,
  openDoors: Record<string, boolean>,
): CollisionBox[] {
  const boxes: CollisionBox[] = [];

  for (const wall of data.walls) {
    const aabb = polygonToAabbM(wall.polygon);
    const widthX = aabb.maxX - aabb.minX;
    const depthZ = aabb.maxZ - aabb.minZ;
    const isHorizontal = widthX >= depthZ;

    // Collect passable doorway cutouts belonging to this wall
    const passableCutouts: Array<[number, number]> = [];
    for (const op of data.openings) {
      if (op.wallId !== wall.id) continue;
      // Windows never allow walking through; entry door opens onto empty stairwell void
      const isPassableType = op.type === 'door-interior' || op.type === 'balcony-door';
      if (!isPassableType) continue;
      if (!openDoors[op.id]) continue;

      const opBox = polygonToAabbM(op.cutoutPolygon);
      if (isHorizontal) {
        passableCutouts.push([opBox.minX, opBox.maxX]);
      } else {
        passableCutouts.push([opBox.minZ, opBox.maxZ]);
      }
    }

    if (isHorizontal) {
      const spans = subtractIntervals(aabb.minX, aabb.maxX, passableCutouts);
      spans.forEach(([s, e], idx) => {
        boxes.push({
          id: `${wall.id}#${idx}`,
          minX: s,
          maxX: e,
          minZ: aabb.minZ,
          maxZ: aabb.maxZ,
        });
      });
    } else {
      const spans = subtractIntervals(aabb.minZ, aabb.maxZ, passableCutouts);
      spans.forEach(([s, e], idx) => {
        boxes.push({
          id: `${wall.id}#${idx}`,
          minX: aabb.minX,
          maxX: aabb.maxX,
          minZ: s,
          maxZ: e,
        });
      });
    }
  }

  for (const shaft of data.shafts) {
    const aabb = polygonToAabbM(shaft.polygon);
    boxes.push({
      id: shaft.id,
      ...aabb,
    });
  }

  for (const item of data.furniture) {
    if (item.kind === 'laundry-cabinet') {
      boxes.push({
        id: item.id,
        minX: item.x * 0.01,
        maxX: (item.x + item.widthCm) * 0.01,
        minZ: item.y * 0.01,
        maxZ: (item.y + item.depthCm) * 0.01,
      });
    }
  }

  return boxes;
}

/**
 * Resolves a single circle-vs-AABB push-out step, producing smooth wall sliding.
 */
function pushCircleOutOfBoxes(
  x: number,
  z: number,
  boxes: CollisionBox[],
  radius: number,
): { x: number; z: number } {
  let px = x;
  let pz = z;
  const rSq = radius * radius;

  // 4 relaxation iterations cleanly handle corners where two walls meet
  for (let iter = 0; iter < 4; iter++) {
    let moved = false;
    for (const box of boxes) {
      const closestX = Math.max(box.minX, Math.min(px, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(pz, box.maxZ));
      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq >= rSq) continue;

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        px += (dx / dist) * push;
        pz += (dz / dist) * push;
      } else {
        // Center is inside the box -> push out toward the nearest face
        const leftPen = px - box.minX;
        const rightPen = box.maxX - px;
        const topPen = pz - box.minZ;
        const botPen = box.maxZ - pz;
        const minPen = Math.min(leftPen, rightPen, topPen, botPen);
        if (minPen === leftPen) px = box.minX - radius;
        else if (minPen === rightPen) px = box.maxX + radius;
        else if (minPen === topPen) pz = box.minZ - radius;
        else pz = box.maxZ + radius;
      }
      moved = true;
    }
    if (!moved) break;
  }

  return {
    x: Math.max(APARTMENT_BOUNDS_M.minX, Math.min(APARTMENT_BOUNDS_M.maxX, px)),
    z: Math.max(APARTMENT_BOUNDS_M.minZ, Math.min(APARTMENT_BOUNDS_M.maxZ, pz)),
  };
}

/**
 * Advances a first-person walker from `(prevX, prevZ)` to `(targetX, targetZ)` with
 * sub-stepping (prevents tunneling through thin 12 cm partitions) and smooth wall sliding.
 */
export function resolveWalkMovement(
  prevX: number,
  prevZ: number,
  targetX: number,
  targetZ: number,
  boxes: CollisionBox[],
  radius = WALK_PLAYER_RADIUS_M,
): { x: number; z: number } {
  const dx = targetX - prevX;
  const dz = targetZ - prevZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-6) {
    return pushCircleOutOfBoxes(prevX, prevZ, boxes, radius);
  }

  const maxStep = 0.06;
  const steps = Math.max(1, Math.ceil(dist / maxStep));
  let curX = prevX;
  let curZ = prevZ;

  for (let i = 1; i <= steps; i++) {
    const nextX = curX + dx / steps;
    const nextZ = curZ + dz / steps;
    const resolved = pushCircleOutOfBoxes(nextX, nextZ, boxes, radius);
    curX = resolved.x;
    curZ = resolved.z;
  }

  return { x: curX, z: curZ };
}
