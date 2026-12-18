/**
 * Single source of truth for all 1:1 CAD site-plan coordinates of the residential quarter
 * exterior around 5th-floor Unit A1.
 *
 * Shared by ExteriorContext3D, ExteriorStreetAndParking3D, ExteriorTreesAndShrubs3D,
 * ExteriorNeighborhood3D (and its submodules), plus automated collision invariants in
 * siteLayout.test.ts.
 */

export const FLOOR_H = 2.95;
export const GROUND_Y = -FLOOR_H * 4; // -11.80 m (4 full stories below 5th-floor unit)
export const DECK_TOP_Y = GROUND_Y + 1.22; // -10.58 m (semi-basement roof slab clear of 1st-floor windows)

export const K2_BRICK_H = 3.3; // 6-story K2 ground-floor dark clinker height -> ~20.0 m total
export const K2_FLOOR_H = 3.15;
export const K2_YAW = 0.1618; // +9.27 deg angled wing alignment

// Building E1 exact facade bounds
export const E1_FACADE_X = 1.57;
export const E1_STEP_FACADE_X = 3.37; // 1.80 m NW head inward step
export const E1_EAST_X = 16.7;
export const E1_SOUTH_Z = 19.2;
export const E1_STEP_Z = -25.8;
export const E1_NORTH_Z = -35.6;

// Building A underground parking ramp geometry
export const RAMP_WALL_X0 = -28.35;
export const RAMP_WALL_X1 = -18.95;
export const RAMP_WALL_LEN = RAMP_WALL_X1 - RAMP_WALL_X0; // 9.40 m
export const RAMP_WALL_Y0 = 1.22; // top at portal above GROUND_Y
export const RAMP_WALL_Y1 = 0.22; // low curb top at street above GROUND_Y
export const RAMP_WALL_SLOPE = -Math.atan2(RAMP_WALL_Y0 - RAMP_WALL_Y1, RAMP_WALL_LEN);
export const RAMP_RUN = 9.05;
export const RAMP_RISE = 1.57;
export const RAMP_Z_NORTH = 8.6;
export const RAMP_Z_SOUTH = 14.1;
export const RAMP_Z_CENTER = (RAMP_Z_NORTH + RAMP_Z_SOUTH) / 2; // 11.35 m

// Parking stall pitches (1:1 CAD site plan)
export const STALL_PITCH = 2.6;
export const PARALLEL_PITCH = 5.8;

export interface Rect2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface OrientedRect2D {
  id: string;
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  /** Y-axis rotation in radians matching Three.js rotation={[0, yaw, 0]} */
  yaw: number;
}

/** Exact axis-aligned building footprints (1:1 site plan) */
export const SITE_BUILDINGS_AABB: Record<string, Rect2D> = {
  E1_MAIN: { id: 'E1_MAIN', minX: E1_FACADE_X, maxX: E1_EAST_X, minZ: E1_STEP_Z, maxZ: E1_SOUTH_Z },
  E1_HEAD: { id: 'E1_HEAD', minX: E1_STEP_FACADE_X, maxX: E1_EAST_X, minZ: E1_NORTH_Z, maxZ: E1_STEP_Z },
  E_K1: { id: 'E_K1', minX: 16.54, maxX: 41.11, minZ: -40.7, maxZ: -29.1 },
  A_K1: { id: 'A_K1', minX: -61.2, maxX: -34.2, minZ: -7.7, maxZ: 6.9 },
  A_E3: { id: 'A_E3', minX: -78.4, maxX: -65.0, minZ: 6.9, maxZ: 51.6 },
  B_K1: { id: 'B_K1', minX: 19.5, maxX: 47.7, minZ: 48.4, maxZ: 61.5 },
  B_E2: { id: 'B_E2', minX: 4.8, maxX: 19.5, minZ: 48.4, maxZ: 90.5 },
  BLDG_F: { id: 'BLDG_F', minX: -11.25, maxX: 2.25, minZ: 132.2, maxZ: 163.0 },
  NORTH_BLOCK_A: { id: 'NORTH_BLOCK_A', minX: -85.3, maxX: -32.1, minZ: -81.8, maxZ: -70.8 },
  NORTH_BLOCK_B: { id: 'NORTH_BLOCK_B', minX: -0.6, maxX: 11.0, minZ: -103.45, maxZ: -65.55 },
};

/** Exact rotated (+9.27 deg) 6-story K2 building footprints */
export const SITE_BUILDINGS_OBB: Record<string, OrientedRect2D> = {
  E_K2: { id: 'E_K2', cx: 50.2, cz: 7.5, halfW: 7.25, halfD: 18.9, yaw: K2_YAW },
  A_K2: { id: 'A_K2', cx: -29.7, cz: 40.2, halfW: 7.25, halfD: 18.9, yaw: K2_YAW },
  B_K2: { id: 'B_K2', cx: 53.7, cz: 94.3, halfW: 7.25, halfD: 18.9, yaw: K2_YAW },
};

/** Building A underground ramp cutout, elevated gravel deck slabs, playground & Pond G */
export const SITE_ZONES = {
  A_RAMP_HOLE: { id: 'A_RAMP_HOLE', minX: -28.4, maxX: -19.0, minZ: RAMP_Z_NORTH, maxZ: RAMP_Z_SOUTH } as Rect2D,
  A_GRAVEL_DECK_FRONT: { id: 'A_GRAVEL_DECK_FRONT', minX: -34.2, maxX: -28.05, minZ: 6.92, maxZ: 14.12 } as Rect2D,
  A_GRAVEL_DECK_COURT: { id: 'A_GRAVEL_DECK_COURT', minX: -44.2, maxX: -34.2, minZ: 6.92, maxZ: 19.9 } as Rect2D,
  A_LEFT_TERRACE: { id: 'A_LEFT_TERRACE', minX: -34.2, maxX: -27.95, minZ: 14.12, maxZ: 19.85 } as Rect2D,
  A_COURTYARD_ISLAND: { id: 'A_COURTYARD_ISLAND', minX: -58.6, maxX: -49.2, minZ: 10.6, maxZ: 19.6 } as Rect2D,
  A_WASTE_SHELTER: { id: 'A_WASTE_SHELTER', minX: -37.2, maxX: -31.8, minZ: -27.5, maxZ: -24.1 } as Rect2D,
  A_PLAYGROUND: { id: 'A_PLAYGROUND', cx: -50.8, cz: 31.8, halfW: 5.2, halfD: 4.4, yaw: K2_YAW } as OrientedRect2D,
  POND_G: { id: 'POND_G', cx: -50.5, cz: 133.8, halfW: 25.0, halfD: 8.8, yaw: 0.42 } as OrientedRect2D,
};

/** Carriageway corridors (strictly edge-to-edge, zero road-on-road overlap) */
export const SITE_ROADS: Record<string, Rect2D> = {
  MAIN_STREET: { id: 'MAIN_STREET', minX: -13.5, maxX: -7.5, minZ: -175.0, maxZ: 132.0 },
  A_PERIM_N: { id: 'A_PERIM_N', minX: -86.5, maxX: -13.5, minZ: -22.5, maxZ: -16.5 },
  A_PERIM_W: { id: 'A_PERIM_W', minX: -86.5, maxX: -80.5, minZ: -16.5, maxZ: 69.5 },
  A_PERIM_S: { id: 'A_PERIM_S', minX: -86.5, maxX: -13.5, minZ: 69.5, maxZ: 75.5 },
  SOUTH_CROSS: { id: 'SOUTH_CROSS', minX: -7.5, maxX: 74.5, minZ: 34.5, maxZ: 40.5 },
  SOUTH_BOULEVARD: { id: 'SOUTH_BOULEVARD', minX: -170.0, maxX: 170.0, minZ: 176.0, maxZ: 184.0 },
};

/** Parking stall bay rectangles (1:1 CAD site plan) */
export const PARKING_BAYS: Record<string, Rect2D> = {
  E1_NW: { id: 'E1_NW', minX: -7.5, maxX: -2.3, minZ: -21.4, maxZ: 2.0 },
  E1_SE: { id: 'E1_SE', minX: -7.5, maxX: -2.3, minZ: 5.8, maxZ: 24.0 },
  A_RIGHT: { id: 'A_RIGHT', minX: -18.7, maxX: -13.5, minZ: -8.6, maxZ: 1.8 },
  A_CORNER: { id: 'A_CORNER', minX: -25.6, maxX: -17.8, minZ: -27.7, maxZ: -22.5 },
  A_PARALLEL: { id: 'A_PARALLEL', minX: -76.3, maxX: -41.5, minZ: -25.0, maxZ: -22.5 },
  A_K2_NORTH: { id: 'A_K2_NORTH', minX: -18.7, maxX: -13.5, minZ: 19.0, maxZ: 37.2 },
  A_K2_SOUTH: { id: 'A_K2_SOUTH', minX: -18.1, maxX: -13.5, minZ: 41.2, maxZ: 62.0 },
  E_SOUTH: { id: 'E_SOUTH', minX: -2.0, maxX: 24.2, minZ: 29.3, maxZ: 34.5 },
  B_WEST: { id: 'B_WEST', minX: -7.5, maxX: -2.3, minZ: 50.0, maxZ: 89.0 },
};

// Derived stall center functions — single source of truth shared across parking, stencils & cars
export const e1NwStallZ = (i: number) => PARKING_BAYS.E1_NW.minZ + (i + 0.5) * STALL_PITCH;
export const e1SeStallZ = (i: number) => PARKING_BAYS.E1_SE.minZ + (i + 0.5) * STALL_PITCH;
export const aRightStallZ = (i: number) => PARKING_BAYS.A_RIGHT.minZ + (i + 0.5) * STALL_PITCH;
export const aCornerStallX = (i: number) => PARKING_BAYS.A_CORNER.minX + (i + 0.5) * STALL_PITCH;
export const aParallelStallX = (i: number) => PARKING_BAYS.A_PARALLEL.minX + (i + 0.5) * PARALLEL_PITCH;
export const aK2NorthStallZ = (i: number) => PARKING_BAYS.A_K2_NORTH.minZ + (i + 0.5) * STALL_PITCH;
export const aK2SouthStallZ = (i: number) => PARKING_BAYS.A_K2_SOUTH.minZ + (i + 0.5) * STALL_PITCH;
export const southRowStallX = (i: number) => PARKING_BAYS.E_SOUTH.minX + (i + 0.5) * STALL_PITCH;
export const bWestStallZ = (i: number) => PARKING_BAYS.B_WEST.minZ + (i + 0.5) * STALL_PITCH;

/** Derived green tree-island centers anchored directly to parking bays & ramp */
export const TREE_ISLANDS = {
  e1Front: {
    x: (PARKING_BAYS.E1_NW.minX + PARKING_BAYS.E1_NW.maxX) / 2,
    z: (PARKING_BAYS.E1_NW.maxZ + PARKING_BAYS.E1_SE.minZ) / 2, // +3.9 m
  },
  aRampRight: {
    x: (PARKING_BAYS.A_RIGHT.minX + PARKING_BAYS.A_RIGHT.maxX) / 2, // -16.1 m
    z: (PARKING_BAYS.A_RIGHT.maxZ + (RAMP_Z_NORTH - 1.8)) / 2, // +4.3 m
  },
  aK2Mid: {
    x: (PARKING_BAYS.A_K2_NORTH.minX + PARKING_BAYS.A_K2_NORTH.maxX) / 2, // -16.1 m
    z: (PARKING_BAYS.A_K2_NORTH.maxZ + PARKING_BAYS.A_K2_SOUTH.minZ) / 2, // +39.2 m
  },
  aK2SouthCorner: {
    x: (PARKING_BAYS.A_K2_SOUTH.minX + PARKING_BAYS.A_K2_SOUTH.maxX) / 2, // -15.8 m
    z: PARKING_BAYS.A_K2_SOUTH.maxZ + 2.4, // +64.4 m
  },
  aCourtyardCenter: {
    x: (SITE_ZONES.A_COURTYARD_ISLAND.minX + SITE_ZONES.A_COURTYARD_ISLAND.maxX) / 2, // -53.9 m
    z: (SITE_ZONES.A_COURTYARD_ISLAND.minZ + SITE_ZONES.A_COURTYARD_ISLAND.maxZ) / 2, // +15.1 m
  },
} as const;

// === EXACT 2D AABB / OBB COLLISION UTILITIES (USED BY TESTS & LAYOUT VALIDATORS) ===

export function pointInRect(x: number, z: number, rect: Rect2D, pad = 0): boolean {
  return (
    x >= rect.minX - pad &&
    x <= rect.maxX + pad &&
    z >= rect.minZ - pad &&
    z <= rect.maxZ + pad
  );
}

export function pointInOrientedRect(x: number, z: number, obb: OrientedRect2D, pad = 0): boolean {
  const dx = x - obb.cx;
  const dz = z - obb.cz;
  const cos = Math.cos(obb.yaw);
  const sin = Math.sin(obb.yaw);
  // Inverse of Three.js Y-rotation: forward is (lx*cos + lz*sin, -lx*sin + lz*cos)
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  return Math.abs(lx) <= obb.halfW + pad && Math.abs(lz) <= obb.halfD + pad;
}

export function rectsOverlap(a: Rect2D, b: Rect2D, eps = 0): boolean {
  return (
    a.minX < b.maxX - eps &&
    a.maxX > b.minX + eps &&
    a.minZ < b.maxZ - eps &&
    a.maxZ > b.minZ + eps
  );
}

export function orientedRectCorners(obb: OrientedRect2D): Array<[number, number]> {
  const cos = Math.cos(obb.yaw);
  const sin = Math.sin(obb.yaw);
  const signs: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  return signs.map(([sx, sz]) => {
    const lx = sx * obb.halfW;
    const lz = sz * obb.halfD;
    return [obb.cx + lx * cos + lz * sin, obb.cz - lx * sin + lz * cos];
  });
}

/** Exact 2D Separating Axis Theorem (SAT) overlap test between an AABB and an OBB */
export function rectOverlapsOrientedRect(rect: Rect2D, obb: OrientedRect2D, eps = 0): boolean {
  const aCorners: Array<[number, number]> = [
    [rect.minX, rect.minZ],
    [rect.maxX, rect.minZ],
    [rect.maxX, rect.maxZ],
    [rect.minX, rect.maxZ],
  ];
  const bCorners = orientedRectCorners(obb);
  const cos = Math.cos(obb.yaw);
  const sin = Math.sin(obb.yaw);
  const axes: Array<[number, number]> = [
    [1, 0],
    [0, 1],
    [cos, -sin],
    [sin, cos],
  ];

  for (const [ax, az] of axes) {
    let minA = Infinity, maxA = -Infinity;
    let minB = Infinity, maxB = -Infinity;
    for (const [x, z] of aCorners) {
      const p = x * ax + z * az;
      if (p < minA) minA = p;
      if (p > maxA) maxA = p;
    }
    for (const [x, z] of bCorners) {
      const p = x * ax + z * az;
      if (p < minB) minB = p;
      if (p > maxB) maxB = p;
    }
    if (maxA <= minB + eps || maxB <= minA + eps) {
      return false;
    }
  }
  return true;
}
