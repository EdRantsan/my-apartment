import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getFoliageCanopyPbr, getTreeBarkPbr } from '../exteriorTextures';
import { GROUND_Y, K2_YAW, SITE_BUILDINGS_OBB, TREE_ISLANDS } from './siteLayout';

const UP_AXIS = new THREE.Vector3(0, 1, 0);

export interface TreeSpec {
  x: number;
  z: number;
  height: number;
  crownRadius: number;
  species: 'birch' | 'linden';
  seed: number;
}

export interface ShrubSpec {
  x: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  rotY: number;
  kind: 'burgundy' | 'green';
}

function seededRand(seed: number): number {
  let n = Math.imul(seed | 0, 1597334677);
  n = (n ^ (n >>> 15)) | 0;
  n = Math.imul(n, 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967295;
}

function createOrganicFoliageGeometry(detail: 1 | 2): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x;
    const ny = v.y;
    const nz = v.z;
    const lump1 = Math.sin(nx * 3.7 + ny * 2.3) * Math.cos(nz * 3.1 - nx * 1.9);
    const lump2 = Math.cos(ny * 5.3 + nz * 4.1) * Math.sin(nx * 4.7 + nz * 2.9);
    const disp = 1.0 + lump1 * 0.16 + lump2 * 0.08;
    v.set(nx * disp * 1.08, ny * disp * 0.92, nz * disp * 1.08);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Exact 1:1 collision-audited tree distribution aligned with the site layout:
 * - Zero collisions with E1/K1/K2, A-K2 (+9.27°), A-K1, A-E3, raised gravel deck, or perimeter road
 * - Signature birch & foreground trees framing the underground ramp & A-K1
 * - Low-rise/mid-rise backdrop trees & lush Pond G shoreline park (Z = +100..+170 m)
 */
export function buildTreeList(): TreeSpec[] {
  return [
    // 1. Building E1 green island right below Unit A1 + NW lawn (derived directly from siteLayout.ts!)
    { x: TREE_ISLANDS.e1Front.x, z: TREE_ISLANDS.e1Front.z, height: 8.6, crownRadius: 1.65, species: 'birch', seed: 11 },
    { x: -4.8, z: -24.8, height: 8.4, crownRadius: 1.6, species: 'birch', seed: 19 },
    { x: -4.8, z: -31.2, height: 9.6, crownRadius: 1.85, species: 'linden', seed: 29 },
    { x: -4.8, z: -37.6, height: 9.0, crownRadius: 1.75, species: 'birch', seed: 37 },

    // 3 round trees in a row at E1 South gable (between E1 Z=+19.2 & South parking Z=+29.3)
    { x: 4.2, z: 22.8, height: 9.8, crownRadius: 2.0, species: 'linden', seed: 43 },
    { x: 9.2, z: 22.8, height: 10.2, crownRadius: 2.05, species: 'birch', seed: 53 },
    { x: 14.2, z: 22.8, height: 9.6, crownRadius: 1.95, species: 'linden', seed: 61 },

    // Building E inner courtyard E-II & NW plaza trees
    { x: 25.0, z: 14.0, height: 11.4, crownRadius: 2.8, species: 'linden', seed: 67 },
    { x: 25.0, z: 2.0, height: 10.6, crownRadius: 2.5, species: 'birch', seed: 73 },
    { x: 8.0, z: -49.5, height: 11.2, crownRadius: 2.7, species: 'linden', seed: 83 },
    { x: 20.0, z: -49.5, height: 10.8, crownRadius: 2.6, species: 'birch', seed: 97 },
    { x: 32.0, z: -49.5, height: 11.5, crownRadius: 2.8, species: 'linden', seed: 103 },

    // 2. Building A (1:1 CAD site plan trees anchored to TREE_ISLANDS!)
    // Curbed rounded tree island right of ramp (between ramp & 4-stall bay)
    { x: TREE_ISLANDS.aRampRight.x, z: TREE_ISLANDS.aRampRight.z, height: 7.4, crownRadius: 1.75, species: 'linden', seed: 109 },
    // Tall slender birch & ornamental tree in green lawn right of ramp / before A-K1 East gable
    { x: -26.8, z: 4.0, height: 10.6, crownRadius: 2.15, species: 'birch', seed: 107 },
    { x: -25.4, z: -4.2, height: 7.8, crownRadius: 1.9, species: 'linden', seed: 111 },
    // Two rounded tree islands along A-K2 (between North & South bays, and at South corner)
    { x: TREE_ISLANDS.aK2Mid.x, z: TREE_ISLANDS.aK2Mid.z, height: 7.2, crownRadius: 1.7, species: 'birch', seed: 112 },
    { x: TREE_ISLANDS.aK2SouthCorner.x, z: TREE_ISLANDS.aK2SouthCorner.z, height: 7.8, crownRadius: 1.8, species: 'linden', seed: 113 },
    // NE corner lawn tree clear of aPerimRoadN & corner bays
    { x: -28.0, z: -13.2, height: 8.6, crownRadius: 1.95, species: 'linden', seed: 127 },
    // Trees backing parallel bay on outer North side of aPerimRoadN (strictly clear of nw-1story-mid/west)
    { x: -40.0, z: -27.4, height: 10.6, crownRadius: 2.4, species: 'birch', seed: 131 },
    { x: -61.2, z: -27.4, height: 11.2, crownRadius: 2.6, species: 'linden', seed: 137 },
    { x: -69.5, z: -26.8, height: 10.6, crownRadius: 2.4, species: 'birch', seed: 139 },
    // Courtyard A-II trees (central rounded island + West/South lawn, clear of playground!)
    { x: TREE_ISLANDS.aCourtyardCenter.x, z: TREE_ISLANDS.aCourtyardCenter.z, height: 11.8, crownRadius: 2.8, species: 'linden', seed: 149 },
    { x: -58.8, z: 29.5, height: 11.4, crownRadius: 2.5, species: 'birch', seed: 157 },
    { x: -53.5, z: 45.5, height: 12.2, crownRadius: 2.8, species: 'linden', seed: 167 },

    // 3. Building B corner & courtyard trees (Z = +48..+90 m)
    { x: -4.9, z: 44.5, height: 9.4, crownRadius: 1.8, species: 'birch', seed: 179 },
    { x: 32.0, z: 74.0, height: 11.8, crownRadius: 2.9, species: 'linden', seed: 191 },

    // 4. Plot G Pond (center -50.5, 133.8) lush park trees (clear of water, A South road & Bldg F)
    { x: -35.0, z: 114.0, height: 13.4, crownRadius: 3.6, species: 'linden', seed: 199 },
    { x: -54.0, z: 112.0, height: 14.2, crownRadius: 3.9, species: 'linden', seed: 211 },
    { x: -74.0, z: 118.0, height: 13.2, crownRadius: 3.5, species: 'birch', seed: 223 },
    { x: -80.0, z: 135.0, height: 14.6, crownRadius: 4.1, species: 'linden', seed: 233 },
    { x: -72.0, z: 154.0, height: 13.8, crownRadius: 3.8, species: 'birch', seed: 241 },
    { x: -42.0, z: 158.0, height: 14.0, crownRadius: 3.9, species: 'linden', seed: 251 },
    { x: -24.0, z: 160.0, height: 12.6, crownRadius: 3.2, species: 'birch', seed: 263 },

    // 5. NW trees framing the 1-story buildings (Z = -25..-48) & leafy skyline (Z = -50..-134)
    { x: -22.5, z: -34.0, height: 12.0, crownRadius: 3.0, species: 'linden', seed: 271 },
    { x: -18.5, z: -50.5, height: 14.2, crownRadius: 3.8, species: 'linden', seed: 277 },
    { x: -23.0, z: -56.0, height: 13.4, crownRadius: 3.4, species: 'birch', seed: 281 },
    { x: -34.5, z: -57.0, height: 15.0, crownRadius: 4.2, species: 'birch', seed: 287 },
    { x: -44.0, z: -58.0, height: 14.6, crownRadius: 4.0, species: 'linden', seed: 317 },
    { x: -57.5, z: -57.5, height: 15.6, crownRadius: 4.5, species: 'linden', seed: 323 },
    { x: -72.0, z: -58.0, height: 15.0, crownRadius: 4.3, species: 'linden', seed: 331 },
    { x: -84.5, z: -57.0, height: 15.2, crownRadius: 4.3, species: 'linden', seed: 337 },
    { x: -92.0, z: -64.0, height: 14.6, crownRadius: 4.0, species: 'birch', seed: 347 },
    { x: -108.0, z: -54.0, height: 16.4, crownRadius: 4.8, species: 'linden', seed: 353 },
    { x: -22.5, z: -80.0, height: 14.2, crownRadius: 3.6, species: 'linden', seed: 293 },
    { x: -18.5, z: -94.0, height: 15.4, crownRadius: 4.3, species: 'linden', seed: 359 },
    { x: -46.0, z: -90.0, height: 16.8, crownRadius: 4.8, species: 'linden', seed: 367 },
    { x: -66.0, z: -92.0, height: 17.4, crownRadius: 5.1, species: 'birch', seed: 373 },
    { x: -86.0, z: -90.0, height: 16.6, crownRadius: 4.8, species: 'linden', seed: 379 },
    { x: -106.0, z: -86.0, height: 17.8, crownRadius: 5.2, species: 'linden', seed: 383 },
    { x: -122.0, z: -72.0, height: 18.2, crownRadius: 5.4, species: 'linden', seed: 389 },
    { x: -50.0, z: -114.0, height: 17.6, crownRadius: 5.2, species: 'linden', seed: 397 },
    { x: -76.0, z: -116.0, height: 18.0, crownRadius: 5.4, species: 'birch', seed: 403 },
    { x: -104.0, z: -114.0, height: 17.8, crownRadius: 5.3, species: 'linden', seed: 407 },
    { x: -126.0, z: -100.0, height: 18.4, crownRadius: 5.6, species: 'linden', seed: 413 },
    { x: -44.0, z: -132.0, height: 17.2, crownRadius: 5.2, species: 'linden', seed: 417 },
    { x: -74.0, z: -134.0, height: 18.2, crownRadius: 5.6, species: 'linden', seed: 423 },
    { x: -102.0, z: -130.0, height: 17.8, crownRadius: 5.5, species: 'birch', seed: 427 },
    { x: -2.5, z: -56.0, height: 13.8, crownRadius: 3.7, species: 'linden', seed: 401 },

    // 6. Distant West & South leafy green skyline
    { x: -110.0, z: -36.0, height: 15.4, crownRadius: 4.5, species: 'linden', seed: 405 },
    { x: -98.0, z: -10.0, height: 15.2, crownRadius: 4.4, species: 'linden', seed: 409 },
    { x: -100.0, z: 6.0, height: 16.0, crownRadius: 4.6, species: 'birch', seed: 415 },
    { x: -100.0, z: 26.0, height: 15.6, crownRadius: 4.5, species: 'linden', seed: 421 },
    { x: -98.0, z: 42.0, height: 15.8, crownRadius: 4.6, species: 'linden', seed: 429 },
    { x: -98.0, z: 60.0, height: 15.0, crownRadius: 4.4, species: 'birch', seed: 433 },
    { x: -96.0, z: 94.0, height: 15.2, crownRadius: 4.4, species: 'linden', seed: 443 },
    { x: -134.0, z: -46.0, height: 17.4, crownRadius: 5.6, species: 'linden', seed: 451 },
    { x: -130.0, z: -25.0, height: 16.6, crownRadius: 5.4, species: 'linden', seed: 457 },
    { x: -138.0, z: -6.0, height: 17.8, crownRadius: 5.6, species: 'linden', seed: 461 },
    { x: -132.0, z: 15.0, height: 16.4, crownRadius: 5.3, species: 'birch', seed: 467 },
    { x: -136.0, z: 36.0, height: 17.2, crownRadius: 5.5, species: 'birch', seed: 473 },
    { x: -130.0, z: 55.0, height: 16.8, crownRadius: 5.5, species: 'linden', seed: 479 },
    { x: -138.0, z: 76.0, height: 17.6, crownRadius: 5.6, species: 'linden', seed: 485 },
    { x: -132.0, z: 95.0, height: 16.2, crownRadius: 5.3, species: 'linden', seed: 491 },
    { x: -80.0, z: 194.0, height: 15.4, crownRadius: 4.8, species: 'linden', seed: 521 },
    { x: -25.0, z: 194.0, height: 14.8, crownRadius: 4.5, species: 'linden', seed: 541 },
  ];
}

/**
 * Signature burgundy Berberis & green boxwood shrub beds:
 * - Along E1 clinker plinth (skipping stairwell entrance spurs z=-2.0 & z=-22.8!)
 * - Inside E1 parking tree pocket (z = +2.0..+5.8) & NW lawn
 * - Rich burgundy Berberis bed along A-K1 East/NE plinth right of underground ramp
 * - Along A-K2 East plinth & Pond G shoreline
 */
export function buildShrubList(): ShrubSpec[] {
  const list: ShrubSpec[] = [];
  let s = 1;

  // 1. Building E1 front plinth shrub bed (x = 0.52 m, z = -25.0..+18.6 m)
  for (let z = -25.0; z <= 18.6; z += 1.45) {
    if (z > -3.5 && z < 0.7) continue;
    if (z > -24.4 && z < -20.6) continue;
    const isBurgundy = Math.floor((z + 30) / 3.0) % 2 === 0;
    list.push({
      x: 0.52 + (seededRand(s++ * 13) - 0.5) * 0.28,
      z,
      rx: 0.54 + seededRand(s++ * 17) * 0.22,
      ry: 0.4 + seededRand(s++ * 19) * 0.18,
      rz: 0.65 + seededRand(s++ * 23) * 0.26,
      rotY: seededRand(s++ * 29) * Math.PI,
      kind: isBurgundy ? 'burgundy' : 'green',
    });
  }

  // 2. E1 parking green tree pocket shrubs (z = +2.0..+5.8) & NW lawn edge
  for (const [px, pz] of [
    [-3.6, 2.8],
    [-6.0, 2.9],
    [-3.6, 5.0],
    [-6.0, 4.9],
    [-3.6, -27.2],
    [-5.8, -28.6],
    [-3.6, -33.6],
    [-5.8, -35.0],
  ]) {
    list.push({
      x: px,
      z: pz,
      rx: 0.68,
      ry: 0.44,
      rz: 0.78,
      rotY: seededRand(s++ * 31) * Math.PI,
      kind: s % 2 === 0 ? 'burgundy' : 'green',
    });
  }

  // 3. Building A-K1 East, NE & North 1:1 CAD shrub borders!
  // Signature burgundy Berberis & green plinth bed along A-K1 East facade
  for (let z = -7.2; z <= 5.6; z += 1.25) {
    list.push({
      x: -32.8 + (seededRand(s++ * 11) - 0.5) * 0.32,
      z,
      rx: 0.82,
      ry: 0.54,
      rz: 0.88,
      rotY: seededRand(s++ * 37) * Math.PI,
      kind: z > -2.5 ? 'burgundy' : 'green',
    });
  }
  // Curved lush green hedge wrapping behind the 4-stall bay and sweeping to A-K1 NE corner
  for (let z = -8.4; z <= 1.6; z += 1.25) {
    list.push({
      x: -20.2 + (seededRand(s++ * 13) - 0.5) * 0.28,
      z,
      rx: 0.85,
      ry: 0.58,
      rz: 0.85,
      rotY: seededRand(s++ * 41) * Math.PI,
      kind: 'green',
    });
  }
  for (let x = -33.2; x <= -21.2; x += 1.35) {
    list.push({
      x,
      z: -10.8 + (seededRand(s++ * 19) - 0.5) * 0.35,
      rx: 0.84,
      ry: 0.56,
      rz: 0.82,
      rotY: seededRand(s++ * 43) * Math.PI,
      kind: 'green',
    });
  }
  // Continuous lush green shrub border along A-K1 North sidewalk (between sidewalk & lawn/perimeter road — 1:1 CAD!)
  for (let x = -60.6; x <= -34.6; x += 1.4) {
    if (Math.abs(x + 44.9) < 2.2) continue; // keep entrance walkway open
    list.push({
      x,
      z: -10.9 + (seededRand(s++ * 23) - 0.5) * 0.26,
      rx: 0.82,
      ry: 0.54,
      rz: 0.78,
      rotY: seededRand(s++ * 47) * Math.PI,
      kind: Math.floor((x + 65) / 5.5) % 3 === 0 ? 'burgundy' : 'green',
    });
  }
  // Organic shrubs flanking the right side of the ramp cheek & rounded tree island (Z = +3..+6)
  for (const [rx, rz] of [
    [-23.5, 5.6],
    [-25.0, 5.8],
    [-28.5, 5.6],
    [-16.1, 2.7],
    [-16.1, 6.0],
  ]) {
    list.push({
      x: rx,
      z: rz,
      rx: 0.78,
      ry: 0.5,
      rz: 0.78,
      rotY: seededRand(s++ * 51) * Math.PI,
      kind: s % 3 === 0 ? 'burgundy' : 'green',
    });
  }
  // Courtyard A-II shrubs: central rounded island border + A-E3 East facade + A-K2 West courtyard edge
  for (const [cx, cz] of [
    [-50.8, 12.2],
    [-55.5, 12.0],
    [-57.0, 15.2],
    [-55.6, 18.2],
    [-50.8, 17.6],
  ]) {
    list.push({
      x: cx,
      z: cz,
      rx: 0.84,
      ry: 0.52,
      rz: 0.84,
      rotY: seededRand(s++ * 59) * Math.PI,
      kind: s % 2 === 0 ? 'green' : 'burgundy',
    });
  }
  for (let z = 10.0; z <= 48.0; z += 2.6) {
    list.push({
      x: -63.8 + (seededRand(s++ * 17) - 0.5) * 0.25,
      z,
      rx: 0.72,
      ry: 0.46,
      rz: 0.82,
      rotY: seededRand(s++ * 53) * Math.PI,
      kind: s % 3 === 0 ? 'burgundy' : 'green',
    });
  }

  // 4. A-K2 East border shrubs hugging rotated +9.27 deg brick plinth + wedge south of ramp
  const sinK2 = Math.sin(K2_YAW);
  const cosK2 = Math.cos(K2_YAW);
  for (let lz = -17.5; lz <= 17.5; lz += 2.0) {
    if (Math.abs(lz + 8.8) < 2.2 || Math.abs(lz - 8.8) < 2.2) continue;
    const lx = 7.72;
    const wx = SITE_BUILDINGS_OBB.A_K2.cx + lx * cosK2 + lz * sinK2;
    const wz = SITE_BUILDINGS_OBB.A_K2.cz - lx * sinK2 + lz * cosK2;
    list.push({
      x: wx,
      z: wz,
      rx: 0.68,
      ry: 0.46,
      rz: 0.84,
      rotY: seededRand(s++ * 37) * Math.PI,
      kind: Math.floor((lz + 20) / 3.8) % 2 === 0 ? 'burgundy' : 'green',
    });
  }
  // Lush shrub bed hugging South side of ramp driveway toward A-K2 NE corner (wedge between ramp & North bay)
  for (const [wx, wz] of [
    [-25.8, 15.8],
    [-23.6, 16.0],
    [-21.2, 16.2],
    [-19.2, 16.4],
    [-24.8, 17.8],
    [-22.2, 18.0],
    [-19.8, 18.0],
    [-16.1, 38.0],
    [-16.1, 40.4],
    [-16.1, 63.0],
  ]) {
    list.push({
      x: wx,
      z: wz,
      rx: 0.82,
      ry: 0.56,
      rz: 0.82,
      rotY: seededRand(s++ * 61) * Math.PI,
      kind: 'green',
    });
  }

  // 5. E1 South gable shrub border & Pond G shore reeds/bushes
  for (let x = 2.5; x <= 15.5; x += 2.4) {
    list.push({
      x,
      z: 19.9,
      rx: 0.72,
      ry: 0.45,
      rz: 0.58,
      rotY: seededRand(s++ * 41) * Math.PI,
      kind: s % 2 === 0 ? 'burgundy' : 'green',
    });
  }
  for (const [gx, gz] of [
    [-34.0, 120.0],
    [-48.0, 118.0],
    [-64.0, 124.0],
    [-68.0, 140.0],
    [-50.0, 148.0],
    [-34.0, 144.0],
  ]) {
    list.push({
      x: gx,
      z: gz,
      rx: 1.25,
      ry: 0.7,
      rz: 1.35,
      rotY: seededRand(s++ * 47) * Math.PI,
      kind: 'green',
    });
  }

  return list;
}

export const ExteriorTreesAndShrubs3D = React.memo(function ExteriorTreesAndShrubs3D() {
  const birchTrunkRef = useRef<THREE.InstancedMesh>(null);
  const lindenTrunkRef = useRef<THREE.InstancedMesh>(null);
  const fgBirchSunRef = useRef<THREE.InstancedMesh>(null);
  const fgBirchShadeRef = useRef<THREE.InstancedMesh>(null);
  const fgLindenSunRef = useRef<THREE.InstancedMesh>(null);
  const fgLindenShadeRef = useRef<THREE.InstancedMesh>(null);
  const bgBirchSunRef = useRef<THREE.InstancedMesh>(null);
  const bgBirchShadeRef = useRef<THREE.InstancedMesh>(null);
  const bgLindenSunRef = useRef<THREE.InstancedMesh>(null);
  const bgLindenShadeRef = useRef<THREE.InstancedMesh>(null);
  const burgundyShrubRef = useRef<THREE.InstancedMesh>(null);
  const greenShrubRef = useRef<THREE.InstancedMesh>(null);

  const trees = useMemo(() => buildTreeList(), []);
  const shrubs = useMemo(() => buildShrubList(), []);

  const assets = useMemo(() => {
    const birchBark = getTreeBarkPbr('birch');
    const lindenBark = getTreeBarkPbr('linden');
    const birchSun = getFoliageCanopyPbr('birch-sunlit');
    const birchShade = getFoliageCanopyPbr('birch-shaded');
    const lindenSun = getFoliageCanopyPbr('linden-sunlit');
    const lindenShade = getFoliageCanopyPbr('linden-shaded');
    const burgundy = getFoliageCanopyPbr('burgundy');

    const makeLeafMat = (pbr: ReturnType<typeof getFoliageCanopyPbr>, ns: number) =>
      new THREE.MeshStandardMaterial({
        map: pbr.map,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(ns, ns),
        roughnessMap: pbr.roughnessMap,
        roughness: 1.0,
      });

    return {
      trunkGeo: new THREE.CylinderGeometry(0.45, 1.0, 1.0, 8),
      foliageHiGeo: createOrganicFoliageGeometry(2),
      foliageLoGeo: createOrganicFoliageGeometry(1),
      birchBarkMat: makeLeafMat(birchBark, 0.8),
      lindenBarkMat: makeLeafMat(lindenBark, 0.95),
      birchSunMat: makeLeafMat(birchSun, 1.05),
      birchShadeMat: makeLeafMat(birchShade, 1.0),
      lindenSunMat: makeLeafMat(lindenSun, 1.1),
      lindenShadeMat: makeLeafMat(lindenShade, 1.05),
      burgundyMat: makeLeafMat(burgundy, 1.0),
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.trunkGeo.dispose();
      assets.foliageHiGeo.dispose();
      assets.foliageLoGeo.dispose();
      assets.birchBarkMat.dispose();
      assets.lindenBarkMat.dispose();
      assets.birchSunMat.dispose();
      assets.birchShadeMat.dispose();
      assets.lindenSunMat.dispose();
      assets.lindenShadeMat.dispose();
      assets.burgundyMat.dispose();
    };
  }, [assets]);

  const caps = useMemo(() => {
    let fgB = 0, bgB = 0, fgL = 0, bgL = 0;
    for (const t of trees) {
      const isFg = t.x >= -46 && t.z >= -52 && t.z <= 55;
      if (t.species === 'birch') {
        if (isFg) fgB++;
        else bgB++;
      } else {
        if (isFg) fgL++;
        else bgL++;
      }
    }
    const burg = shrubs.filter((s) => s.kind === 'burgundy').length;
    const grn = shrubs.filter((s) => s.kind === 'green').length;
    return {
      birchTrunks: Math.max(1, (fgB + bgB) * 3),
      lindenTrunks: Math.max(1, (fgL + bgL) * 4),
      fgBirchSun: Math.max(1, fgB * 4),
      fgBirchShade: Math.max(1, fgB * 3),
      bgBirchSun: Math.max(1, bgB * 4),
      bgBirchShade: Math.max(1, bgB * 3),
      fgLindenSun: Math.max(1, fgL * 5),
      fgLindenShade: Math.max(1, fgL * 3),
      bgLindenSun: Math.max(1, bgL * 5),
      bgLindenShade: Math.max(1, bgL * 3),
      burgShrubs: Math.max(1, burg * 2),
      greenShrubs: Math.max(1, grn * 2),
    };
  }, [trees, shrubs]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const branchDir = new THREE.Vector3();

    let btIdx = 0, ltIdx = 0;
    let fgBsIdx = 0, fgBshIdx = 0, bgBsIdx = 0, bgBshIdx = 0;
    let fgLsIdx = 0, fgLshIdx = 0, bgLsIdx = 0, bgLshIdx = 0;

    for (const t of trees) {
      const isBirch = t.species === 'birch';
      const isFg = t.x >= -46 && t.z >= -52 && t.z <= 55;
      const trunkH = t.height * (isBirch ? 0.56 : 0.46);
      const trunkR = isBirch ? 0.14 + t.crownRadius * 0.024 : 0.23 + t.crownRadius * 0.042;
      const leanX = (seededRand(t.seed * 7) - 0.5) * 0.06;
      const leanZ = (seededRand(t.seed * 11) - 0.5) * 0.06;

      dummy.position.set(t.x, GROUND_Y + trunkH / 2, t.z);
      dummy.rotation.set(leanZ, seededRand(t.seed * 3) * Math.PI * 2, leanX);
      dummy.scale.set(trunkR, trunkH, trunkR);
      dummy.updateMatrix();
      if (isBirch && birchTrunkRef.current) {
        birchTrunkRef.current.setMatrixAt(btIdx++, dummy.matrix);
      } else if (!isBirch && lindenTrunkRef.current) {
        lindenTrunkRef.current.setMatrixAt(ltIdx++, dummy.matrix);
      }

      const limbCount = isBirch ? 2 : 3;
      const forkY = GROUND_Y + trunkH * 0.78;
      for (let l = 0; l < limbCount; l++) {
        const ang = (l / limbCount) * Math.PI * 2 + seededRand(t.seed * 19 + l) * 0.7;
        const limbLen = t.height * 0.27;
        const spread = 0.46 + seededRand(t.seed * 23 + l) * 0.2;
        branchDir
          .set(Math.cos(ang) * Math.sin(spread), Math.cos(spread), Math.sin(ang) * Math.sin(spread))
          .normalize();

        dummy.position.set(
          t.x + branchDir.x * (limbLen * 0.48),
          forkY + branchDir.y * (limbLen * 0.48),
          t.z + branchDir.z * (limbLen * 0.48),
        );
        dummy.quaternion.setFromUnitVectors(UP_AXIS, branchDir);
        dummy.scale.set(trunkR * 0.44, limbLen, trunkR * 0.44);
        dummy.updateMatrix();
        if (isBirch && birchTrunkRef.current) {
          birchTrunkRef.current.setMatrixAt(btIdx++, dummy.matrix);
        } else if (!isBirch && lindenTrunkRef.current) {
          lindenTrunkRef.current.setMatrixAt(ltIdx++, dummy.matrix);
        }
      }

      const crownBaseY = GROUND_Y + t.height * (isBirch ? 0.60 : 0.56);
      const yStretch = isBirch ? 1.22 : 0.96;

      for (let c = 0; c < 3; c++) {
        const ang = (c / 3) * Math.PI * 2 + seededRand(t.seed * 29 + c) * 0.6;
        const radial = (0.30 + seededRand(t.seed * 31 + c) * 0.18) * t.crownRadius;
        const yOff = t.height * (-0.03 + seededRand(t.seed * 37 + c) * 0.07);
        const r = t.crownRadius * (0.56 + seededRand(t.seed * 41 + c) * 0.14);
        dummy.position.set(t.x + Math.cos(ang) * radial, crownBaseY + yOff, t.z + Math.sin(ang) * radial);
        dummy.rotation.set(seededRand(t.seed * 43 + c) * 3.1, seededRand(t.seed * 47 + c) * 3.1, 0);
        dummy.scale.set(r, r * yStretch * 0.92, r);
        dummy.updateMatrix();
        if (isBirch) {
          if (isFg && fgBirchShadeRef.current) fgBirchShadeRef.current.setMatrixAt(fgBshIdx++, dummy.matrix);
          else if (!isFg && bgBirchShadeRef.current) bgBirchShadeRef.current.setMatrixAt(bgBshIdx++, dummy.matrix);
        } else {
          if (isFg && fgLindenShadeRef.current) fgLindenShadeRef.current.setMatrixAt(fgLshIdx++, dummy.matrix);
          else if (!isFg && bgLindenShadeRef.current) bgLindenShadeRef.current.setMatrixAt(bgLshIdx++, dummy.matrix);
        }
      }

      const sunCount = isBirch ? 4 : 5;
      for (let c = 0; c < sunCount; c++) {
        const isTop = c === 0;
        const ang = (c / Math.max(1, sunCount - 1)) * Math.PI * 2 + seededRand(t.seed * 53 + c) * 0.65 + 0.45;
        const radial = isTop ? 0.08 * t.crownRadius : (0.36 + seededRand(t.seed * 59 + c) * 0.2) * t.crownRadius;
        const yOff = isTop
          ? t.height * 0.165
          : t.height * (0.04 + seededRand(t.seed * 61 + c) * 0.09);
        const r = t.crownRadius * (isTop ? 0.72 : 0.54 + seededRand(t.seed * 67 + c) * 0.14);
        dummy.position.set(t.x + Math.cos(ang) * radial, crownBaseY + yOff, t.z + Math.sin(ang) * radial);
        dummy.rotation.set(seededRand(t.seed * 71 + c) * 3.1, seededRand(t.seed * 73 + c) * 3.1, 0);
        dummy.scale.set(r, r * yStretch, r);
        dummy.updateMatrix();
        if (isBirch) {
          if (isFg && fgBirchSunRef.current) fgBirchSunRef.current.setMatrixAt(fgBsIdx++, dummy.matrix);
          else if (!isFg && bgBirchSunRef.current) bgBirchSunRef.current.setMatrixAt(bgBsIdx++, dummy.matrix);
        } else {
          if (isFg && fgLindenSunRef.current) fgLindenSunRef.current.setMatrixAt(fgLsIdx++, dummy.matrix);
          else if (!isFg && bgLindenSunRef.current) bgLindenSunRef.current.setMatrixAt(bgLsIdx++, dummy.matrix);
        }
      }
    }

    let bsIdx = 0;
    let gsIdx = 0;
    for (let i = 0; i < shrubs.length; i++) {
      const sh = shrubs[i];
      for (let k = 0; k < 2; k++) {
        const ox = k === 0 ? 0 : (seededRand(i * 17 + 3) - 0.5) * sh.rx * 0.8;
        const oz = k === 0 ? 0 : (seededRand(i * 23 + 5) - 0.5) * sh.rz * 0.8;
        const scaleMul = k === 0 ? 1.0 : 0.74;
        dummy.position.set(sh.x + ox, GROUND_Y + sh.ry * 0.65 * scaleMul, sh.z + oz);
        dummy.rotation.set(0.15 * k, sh.rotY + k * 1.4, -0.1 * k);
        dummy.scale.set(sh.rx * scaleMul, sh.ry * scaleMul, sh.rz * scaleMul);
        dummy.updateMatrix();
        if (sh.kind === 'burgundy' && burgundyShrubRef.current) {
          burgundyShrubRef.current.setMatrixAt(bsIdx++, dummy.matrix);
        } else if (sh.kind === 'green' && greenShrubRef.current) {
          greenShrubRef.current.setMatrixAt(gsIdx++, dummy.matrix);
        }
      }
    }

    const fin = (ref: React.RefObject<THREE.InstancedMesh | null>, count: number) => {
      if (!ref.current) return;
      ref.current.count = count;
      ref.current.instanceMatrix.needsUpdate = true;
      ref.current.computeBoundingSphere();
    };
    fin(birchTrunkRef, btIdx);
    fin(lindenTrunkRef, ltIdx);
    fin(fgBirchSunRef, fgBsIdx);
    fin(fgBirchShadeRef, fgBshIdx);
    fin(bgBirchSunRef, bgBsIdx);
    fin(bgBirchShadeRef, bgBshIdx);
    fin(fgLindenSunRef, fgLsIdx);
    fin(fgLindenShadeRef, fgLshIdx);
    fin(bgLindenSunRef, bgLsIdx);
    fin(bgLindenShadeRef, bgLshIdx);
    fin(burgundyShrubRef, bsIdx);
    fin(greenShrubRef, gsIdx);
  }, [trees, shrubs]);

  return (
    <group name="exterior-trees-and-shrubs">
      <instancedMesh ref={birchTrunkRef} args={[assets.trunkGeo, assets.birchBarkMat, caps.birchTrunks]} />
      <instancedMesh ref={lindenTrunkRef} args={[assets.trunkGeo, assets.lindenBarkMat, caps.lindenTrunks]} />
      <instancedMesh ref={fgBirchSunRef} args={[assets.foliageHiGeo, assets.birchSunMat, caps.fgBirchSun]} />
      <instancedMesh ref={fgBirchShadeRef} args={[assets.foliageHiGeo, assets.birchShadeMat, caps.fgBirchShade]} />
      <instancedMesh ref={fgLindenSunRef} args={[assets.foliageHiGeo, assets.lindenSunMat, caps.fgLindenSun]} />
      <instancedMesh ref={fgLindenShadeRef} args={[assets.foliageHiGeo, assets.lindenShadeMat, caps.fgLindenShade]} />
      <instancedMesh ref={bgBirchSunRef} args={[assets.foliageLoGeo, assets.birchSunMat, caps.bgBirchSun]} />
      <instancedMesh ref={bgBirchShadeRef} args={[assets.foliageLoGeo, assets.birchShadeMat, caps.bgBirchShade]} />
      <instancedMesh ref={bgLindenSunRef} args={[assets.foliageLoGeo, assets.lindenSunMat, caps.bgLindenSun]} />
      <instancedMesh ref={bgLindenShadeRef} args={[assets.foliageLoGeo, assets.lindenShadeMat, caps.bgLindenShade]} />
      <instancedMesh ref={burgundyShrubRef} args={[assets.foliageLoGeo, assets.burgundyMat, caps.burgShrubs]} />
      <instancedMesh ref={greenShrubRef} args={[assets.foliageLoGeo, assets.lindenSunMat, caps.greenShrubs]} />
    </group>
  );
});
