import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  getAsphaltPbr,
  getConcretePaverPbr,
  getConcreteCurbPbr,
  getDisabledStencilTexture,
  getEvStencilTexture,
  getFoliageCanopyPbr,
  getLawnGrassPbr,
  getRoadSignTexture,
} from '../exteriorTextures';
import {
  createCurbBoxGeo,
  createCurbRibbonGeo,
  createWorldBoxGeo,
  createXzPolygonSlabGeo,
  sampleFilletPolyline,
} from './exteriorGeoUtils';
import {
  aCornerStallX,
  aK2NorthStallZ,
  aK2SouthStallZ,
  aParallelStallX,
  aRightStallZ,
  bWestStallZ,
  e1NwStallZ,
  e1SeStallZ,
  GROUND_Y,
  PARALLEL_PITCH,
  RAMP_RISE,
  RAMP_RUN,
  southRowStallX,
  STALL_PITCH,
} from './siteLayout';

export interface ParkedCarSpec {
  x: number;
  z: number;
  yaw: number;
  length: number;
  width: number;
  height: number;
  paintHex: string;
}

/**
 * Mathematically centered European parked cars — zero line crossings, zero curb/wall overlaps.
 * Keeps EV/accessible bays and yellow-X emergency bays clearly visible.
 */
export const PARKED_CARS: ParkedCarSpec[] = [
  // E1 NW–Mid block (9 stalls)
  { x: -4.9, z: e1NwStallZ(0), yaw: Math.PI / 2, length: 4.45, width: 1.82, height: 1.46, paintHex: '#2C3847' },
  { x: -4.9, z: e1NwStallZ(2), yaw: -Math.PI / 2, length: 4.55, width: 1.86, height: 1.58, paintHex: '#CFD4DA' },
  { x: -4.9, z: e1NwStallZ(4), yaw: Math.PI / 2, length: 4.35, width: 1.80, height: 1.44, paintHex: '#4B5259' }, // EV bay
  { x: -4.9, z: e1NwStallZ(6), yaw: -Math.PI / 2, length: 4.48, width: 1.84, height: 1.50, paintHex: '#253D36' },
  // E1 SE block (7 stalls)
  { x: -4.9, z: e1SeStallZ(1), yaw: Math.PI / 2, length: 4.42, width: 1.80, height: 1.45, paintHex: '#DDD9D0' },
  { x: -4.9, z: e1SeStallZ(4), yaw: -Math.PI / 2, length: 4.58, width: 1.86, height: 1.60, paintHex: '#6E747C' },
  // Building A right of ramp (2 standard stalls occupied; 2 EV stalls open)
  { x: -16.1, z: aRightStallZ(2), yaw: -Math.PI / 2, length: 4.46, width: 1.82, height: 1.48, paintHex: '#3B4552' },
  { x: -16.1, z: aRightStallZ(3), yaw: Math.PI / 2, length: 4.52, width: 1.84, height: 1.52, paintHex: '#8D939B' },
  // Building A outer NE corner (center stall occupied)
  { x: aCornerStallX(1), z: -25.1, yaw: 0, length: 4.45, width: 1.82, height: 1.48, paintHex: '#C6CBD1' },
  // Building A outer NW perimeter parallel bay (6 stalls, 3 parked cars)
  { x: aParallelStallX(1), z: -23.75, yaw: Math.PI / 2, length: 4.48, width: 1.82, height: 1.48, paintHex: '#2E343B' },
  { x: aParallelStallX(3), z: -23.75, yaw: -Math.PI / 2, length: 4.54, width: 1.84, height: 1.54, paintHex: '#D1D5DA' },
  { x: aParallelStallX(5), z: -23.75, yaw: Math.PI / 2, length: 4.40, width: 1.80, height: 1.45, paintHex: '#4E3834' },
  // Building A — A-K2 North block (7 stalls)
  { x: -16.1, z: aK2NorthStallZ(1), yaw: Math.PI / 2, length: 4.50, width: 1.84, height: 1.54, paintHex: '#37424F' },
  { x: -16.1, z: aK2NorthStallZ(3), yaw: -Math.PI / 2, length: 4.42, width: 1.80, height: 1.46, paintHex: '#C6CBD1' },
  { x: -16.1, z: aK2NorthStallZ(5), yaw: Math.PI / 2, length: 4.54, width: 1.85, height: 1.56, paintHex: '#4E3834' },
  // Building A — A-K2 South block (8 stalls; EV & accessible stalls open, centered at X = -15.8)
  { x: -15.8, z: aK2SouthStallZ(1), yaw: -Math.PI / 2, length: 4.44, width: 1.82, height: 1.48, paintHex: '#2B3640' },
  { x: -15.8, z: aK2SouthStallZ(3), yaw: Math.PI / 2, length: 4.52, width: 1.84, height: 1.52, paintHex: '#D5D8DC' },
  { x: -15.8, z: aK2SouthStallZ(7), yaw: -Math.PI / 2, length: 4.46, width: 1.82, height: 1.48, paintHex: '#5F666E' },
  // Building E South row
  { x: southRowStallX(1), z: 31.9, yaw: 0, length: 4.48, width: 1.82, height: 1.48, paintHex: '#3A4652' },
  { x: southRowStallX(4), z: 31.9, yaw: Math.PI, length: 4.55, width: 1.85, height: 1.56, paintHex: '#D5D8DC' },
  // Building B West stalls along main street
  { x: -4.9, z: bWestStallZ(2), yaw: Math.PI / 2, length: 4.45, width: 1.82, height: 1.48, paintHex: '#283642' },
  { x: -4.9, z: bWestStallZ(6), yaw: -Math.PI / 2, length: 4.52, width: 1.84, height: 1.54, paintHex: '#B8BEC4' },
];

function createOrganicBushGeo(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const lump = Math.sin(v.x * 3.8 + v.y * 2.4) * Math.cos(v.z * 3.1 - v.x * 2.2);
    const disp = 1.0 + lump * 0.14;
    v.set(v.x * disp * 1.06, v.y * disp * 0.92, v.z * disp * 1.06);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export const STREET_LAMPS: Array<{ x: number; z: number; armDirX: number; h: number }> = [
  // Main street East curb edge (E1 & B side)
  { x: -7.35, z: -38.0, armDirX: -1, h: 6.4 },
  { x: -7.35, z: -22.0, armDirX: -1, h: 6.4 },
  { x: -7.35, z: 3.9, armDirX: -1, h: 6.4 },
  { x: -7.35, z: 26.5, armDirX: -1, h: 6.4 },
  { x: -7.35, z: 46.0, armDirX: -1, h: 6.4 },
  { x: -7.35, z: 91.5, armDirX: -1, h: 6.4 },
  // Main street West curb edge (Building A & NW side, strictly on curb islands clear of stalls & bushes)
  { x: -13.65, z: -72.0, armDirX: 1, h: 6.8 },
  { x: -13.65, z: -34.0, armDirX: 1, h: 6.8 },
  { x: -13.65, z: -10.8, armDirX: 1, h: 6.4 },
  { x: -13.95, z: 17.6, armDirX: 1, h: 6.4 },
  { x: -13.65, z: 39.2, armDirX: 1, h: 6.4 },
  { x: -13.65, z: 65.0, armDirX: 1, h: 6.4 },
];

export const BOLLARDS: Array<{ x: number; z: number }> = [
  { x: -0.35, z: -31.0 },
  { x: -0.35, z: -18.5 },
  { x: -0.35, z: -10.5 },
  { x: -0.35, z: -4.2 },
  { x: -0.35, z: 4.0 },
  { x: -0.35, z: 12.0 },
  { x: -0.35, z: 19.0 },
  { x: -22.2, z: 21.5 },
  { x: -23.0, z: 31.0 },
  { x: -21.2, z: 44.0 },
];

export interface ExteriorStreetAndParkingProps {
  isDusk: boolean;
}

export const ExteriorStreetAndParking3D = React.memo(function ExteriorStreetAndParking3D({
  isDusk,
}: ExteriorStreetAndParkingProps) {
  const stallLineRef = useRef<THREE.InstancedMesh>(null);
  const wheelStopRef = useRef<THREE.InstancedMesh>(null);
  const dashLineRef = useRef<THREE.InstancedMesh>(null);
  const lampPoleRef = useRef<THREE.InstancedMesh>(null);
  const lampArmRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadRef = useRef<THREE.InstancedMesh>(null);
  const lampOpticRef = useRef<THREE.InstancedMesh>(null);
  const bollardBodyRef = useRef<THREE.InstancedMesh>(null);
  const bollardGlowRef = useRef<THREE.InstancedMesh>(null);
  const grateRef = useRef<THREE.InstancedMesh>(null);
  const manholeRef = useRef<THREE.InstancedMesh>(null);
  const wasteHedgeRef = useRef<THREE.InstancedMesh>(null);

  const carTrimRef = useRef<THREE.InstancedMesh>(null);
  const carGlassRef = useRef<THREE.InstancedMesh>(null);
  const carHeadlightRef = useRef<THREE.InstancedMesh>(null);
  const carTaillightRef = useRef<THREE.InstancedMesh>(null);
  const carPlateRef = useRef<THREE.InstancedMesh>(null);
  const carTireRef = useRef<THREE.InstancedMesh>(null);
  const carRimRef = useRef<THREE.InstancedMesh>(null);

  const assets = useMemo(() => {
    const lawn = getLawnGrassPbr(1, 1);
    const sidewalk = getConcretePaverPbr('sidewalk', 1, 1);
    const roadPaver = getConcretePaverPbr('road', 1, 1);
    const parking = getConcretePaverPbr('parking', 1, 1);
    const curb = getConcreteCurbPbr(1, 1);
    const asphalt = getAsphaltPbr(1, 1);
    const hedgeFoliage = getFoliageCanopyPbr('linden-shaded');
    const evStencil = getEvStencilTexture();
    const disabledStencil = getDisabledStencilTexture();
    const evSignTex = getRoadSignTexture('parking-ev');

    const makePbr = (pbr: ReturnType<typeof getConcretePaverPbr>, ns = 0.75) =>
      new THREE.MeshStandardMaterial({
        map: pbr.map,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(ns, ns),
        roughnessMap: pbr.roughnessMap,
        roughness: 1.0,
      });

    // Lawn terrain with real cutout pit for Building A's descending underground ramp (X=-28.4..-19.0, Z=+8.6..+14.1)
    const makeCutoutLawnGeo = () => {
      const s = new THREE.Shape();
      // Shape XY maps under rotation.x = -PI/2 -> (worldX = x, worldZ = -y)
      s.moveTo(-240, -245);
      s.lineTo(180, -245);
      s.lineTo(180, 175);
      s.lineTo(-240, 175);
      s.closePath();

      const hole = new THREE.Path();
      hole.moveTo(-28.4, -14.1);
      hole.lineTo(-28.4, -8.6);
      hole.lineTo(-19.0, -8.6);
      hole.lineTo(-19.0, -14.1);
      hole.closePath();
      s.holes.push(hole);

      const geo = new THREE.ShapeGeometry(s, 1);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getX(i) + 240) / 12.0, (pos.getY(i) + 245) / 12.0);
      }
      uv.needsUpdate = true;
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    // Organic Pond G (Z = +100..+168 m)
    const makePondGeo = (scale = 1.0) => {
      const s = new THREE.Shape();
      s.moveTo(-26.0 * scale, -2.5 * scale);
      s.bezierCurveTo(-23.0 * scale, 8.5 * scale, -8.0 * scale, 10.5 * scale, 6.5 * scale, 7.5 * scale);
      s.bezierCurveTo(20.0 * scale, 5.0 * scale, 28.0 * scale, 0.5 * scale, 25.0 * scale, -5.5 * scale);
      s.bezierCurveTo(21.5 * scale, -10.5 * scale, 7.0 * scale, -8.5 * scale, -7.0 * scale, -7.5 * scale);
      s.bezierCurveTo(-18.0 * scale, -6.5 * scale, -28.0 * scale, -8.0 * scale, -26.0 * scale, -2.5 * scale);
      const geo = new THREE.ShapeGeometry(s, 28);
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    const rampRun = RAMP_RUN;
    const rampRise = RAMP_RISE;
    const rampLen = Math.hypot(rampRun, rampRise);

    // === 1:1 CAD ROUNDED ROAD FLARES, PARKING BAYS & CURVED CONCRETE CURB RIBBONS ===
    // Helper generating an exact tangent circular arc [T1..T2] around corner (bx, bz) with ZERO
    // edge-length clamping so road pavers match every curved curb ribbon to 0.000 m (no green slivers!).
    const sampleCornerArc = (
      dir1X: number,
      dir1Z: number,
      bx: number,
      bz: number,
      dir2X: number,
      dir2Z: number,
      r: number,
      segs = 10,
    ): Array<[number, number]> => {
      const stub = r * 2.5;
      const pts = sampleFilletPolyline(
        [
          { x: bx + dir1X * stub, z: bz + dir1Z * stub },
          { x: bx, z: bz, r },
          { x: bx + dir2X * stub, z: bz + dir2Z * stub },
        ],
        false,
        segs,
      );
      return pts.slice(1, -1);
    };

    // 1. SW corner of main street x aPerimRoadN (exact R = 3.2 m) flowing smoothly into the 4-stall bay
    const perimSwFlarePoly: Array<[number, number]> = [
      [-13.5, -16.5],
      ...sampleCornerArc(-1, 0, -13.5, -16.5, 0, 1, 3.2, 10),
    ];

    // Continuous smooth curb: aPerimRoadN South (-80.5..-13.5) -> R=3.2 turn -> main street edge (-13.5, -13.2..-8.6)
    // -> 4-stall rounded bay -> tree island curve -> R=2.1 flare to North ramp retaining wall (-18.95, 8.6)
    const aRightCurbRibbonPts = sampleFilletPolyline(
      [
        { x: -80.5, z: -16.5 },
        { x: -13.5, z: -16.5, r: 3.2 },
        { x: -13.5, z: -8.6, r: 0.9 },
        { x: -18.7, z: -8.6, r: 1.1 },
        { x: -18.7, z: 1.8, r: 1.1 },
        { x: -13.5, z: 1.8, r: 0.9 },
        { x: -13.5, z: 8.6, r: 2.1 },
        { x: -18.95, z: 8.6 },
      ],
      false,
      8,
    );
    // 4-stall dark parking pad matching curb fillets (r=0.9 entry/exit, r=1.1 rear) to 0.000 m
    const aRightParkPoly = sampleFilletPolyline(
      [
        { x: -13.5, z: -11.0 },
        { x: -13.5, z: -8.6, r: 0.9 },
        { x: -18.7, z: -8.6, r: 1.1 },
        { x: -18.7, z: 1.8, r: 1.1 },
        { x: -13.5, z: 1.8, r: 0.9 },
        { x: -13.5, z: 4.2 },
      ],
      false,
      8,
    ).slice(1, -1);

    // 2. Smooth bell-mouth paved driveway approach from main street (X=-13.5) into underground ramp (exact R = 2.1 m!)
    const aRampDrivewayPoly: Array<[number, number]> = [
      ...sampleCornerArc(0, -1, -13.5, 8.6, -1, 0, 2.1, 8),
      [-19.02, 8.6],
      [-19.02, 14.1],
      ...sampleCornerArc(-1, 0, -13.5, 14.1, 0, 1, 2.1, 8),
    ];

    // 3. NW outer corner of main street x aPerimRoadN (exact R = 3.2 m) + 3 corner stalls + 6-stall parallel bay
    const perimNwFlarePoly: Array<[number, number]> = [
      [-13.5, -22.5],
      ...sampleCornerArc(0, -1, -13.5, -22.5, -1, 0, 3.2, 10),
    ];

    const aCornerParkPoly = sampleFilletPolyline(
      [
        { x: -15.8, z: -22.5 },
        { x: -17.8, z: -22.5, r: 0.7 },
        { x: -17.8, z: -27.7, r: 1.0 },
        { x: -25.6, z: -27.7, r: 1.0 },
        { x: -25.6, z: -22.5, r: 0.7 },
        { x: -27.6, z: -22.5 },
      ],
      false,
      6,
    ).slice(1, -1);
    const aParallelParkPoly = sampleFilletPolyline(
      [
        { x: -39.0, z: -22.5 },
        { x: -41.5, z: -22.5, r: 1.0 },
        { x: -42.7, z: -25.0, r: 1.1 },
        { x: -75.1, z: -25.0, r: 1.1 },
        { x: -76.3, z: -22.5, r: 1.0 },
        { x: -78.8, z: -22.5 },
      ],
      false,
      6,
    ).slice(1, -1);
    // Continuous outer North curb along main street (-45..-22.5) -> R=3.2 turn -> 3 corner stalls -> waste bay -> parallel bay -> West edge
    const perimNorthCurbPts = sampleFilletPolyline(
      [
        { x: -13.5, z: -45.0 },
        { x: -13.5, z: -22.5, r: 3.2 },
        { x: -17.8, z: -22.5, r: 0.7 },
        { x: -17.8, z: -27.7, r: 1.0 },
        { x: -25.6, z: -27.7, r: 1.0 },
        { x: -25.6, z: -22.5, r: 0.7 },
        { x: -41.5, z: -22.5, r: 1.0 },
        { x: -42.7, z: -25.0, r: 1.1 },
        { x: -75.1, z: -25.0, r: 1.1 },
        { x: -76.3, z: -22.5, r: 1.0 },
        { x: -86.5, z: -22.5, r: 0.2 },
        { x: -86.5, z: 75.5, r: 0.2 },
        { x: -13.5, z: 75.5, r: 3.2 },
        { x: -13.5, z: 82.0 },
      ],
      false,
      8,
    );

    // 4. Left of ramp along A-K2: smooth ramp South curve -> 7 stalls -> rounded tree island -> 8 stalls -> corner island -> aPerimRoadS
    const aK2NorthParkPoly = sampleFilletPolyline(
      [
        { x: -13.5, z: 16.6 },
        { x: -13.5, z: 19.0, r: 0.9 },
        { x: -18.7, z: 19.0, r: 1.1 },
        { x: -18.7, z: 37.2, r: 1.1 },
        { x: -13.5, z: 37.2, r: 0.9 },
        { x: -13.5, z: 39.6 },
      ],
      false,
      8,
    ).slice(1, -1);
    const aK2SouthParkPoly = sampleFilletPolyline(
      [
        { x: -13.5, z: 38.8 },
        { x: -13.5, z: 41.2, r: 0.9 },
        { x: -18.1, z: 41.2, r: 1.1 },
        { x: -18.1, z: 62.0, r: 1.1 },
        { x: -13.5, z: 62.0, r: 0.9 },
        { x: -13.5, z: 64.4 },
      ],
      false,
      8,
    ).slice(1, -1);
    const aK2FullCurbPts = sampleFilletPolyline(
      [
        { x: -18.95, z: 14.1 },
        { x: -13.5, z: 14.1, r: 2.1 },
        { x: -13.5, z: 19.0, r: 0.9 },
        { x: -18.7, z: 19.0, r: 1.1 },
        { x: -18.7, z: 37.2, r: 1.1 },
        { x: -13.5, z: 37.2, r: 0.9 },
        { x: -13.5, z: 41.2, r: 0.9 },
        { x: -18.1, z: 41.2, r: 1.1 },
        { x: -18.1, z: 62.0, r: 1.1 },
        { x: -13.5, z: 62.0, r: 0.9 },
        { x: -13.5, z: 69.5, r: 3.2 },
        { x: -80.5, z: 69.5, r: 2.8 },
        { x: -80.5, z: -16.5 },
      ],
      false,
      8,
    );
    const perimSouthFlarePoly: Array<[number, number]> = [
      [-13.5, 69.5],
      ...sampleCornerArc(0, -1, -13.5, 69.5, -1, 0, 3.2, 10),
    ];
    const perimSouthOuterFlarePoly: Array<[number, number]> = [
      [-13.5, 75.5],
      ...sampleCornerArc(-1, 0, -13.5, 75.5, 0, 1, 3.2, 10),
    ];

    // 5. South cross-road between E & B (Z = +37.5, X = -7.5..+74.5) with exact R = 2.8 m fillets & open parking entrance
    const southCrossNorthFlarePoly: Array<[number, number]> = [
      [-7.5, 34.5],
      ...sampleCornerArc(0, -1, -7.5, 34.5, 1, 0, 2.8, 8),
    ];
    const southCrossSouthFlarePoly: Array<[number, number]> = [
      [-7.5, 40.5],
      ...sampleCornerArc(1, 0, -7.5, 40.5, 0, 1, 2.8, 8),
    ];

    const southCrossNorthWestCurbPts = sampleFilletPolyline(
      [
        { x: -7.5, z: 24.0 },
        { x: -7.5, z: 34.5, r: 2.8 },
        { x: -2.0, z: 34.5 },
      ],
      false,
      8,
    );
    const southCrossNorthEastCurbPts = sampleFilletPolyline(
      [
        { x: 24.2, z: 34.5 },
        { x: 74.5, z: 34.5 },
      ],
      false,
      4,
    );
    const southCrossSouthCurbPts = sampleFilletPolyline(
      [
        { x: -7.5, z: 50.0 },
        { x: -7.5, z: 40.5, r: 2.8 },
        { x: 74.5, z: 40.5 },
      ],
      false,
      8,
    );

    const geos = {
      unitBox: new THREE.BoxGeometry(1, 1, 1),
      unitCyl: new THREE.CylinderGeometry(0.5, 0.65, 1, 10),
      wheelCyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
      wasteBushGeo: createOrganicBushGeo(),
      lawnTerrain: makeCutoutLawnGeo(),
      // E1 apron & sidewalk (z = -25.8..+19.2)
      e1Apron: createWorldBoxGeo(1.9, 0.05, 45.0, 2.0, 2.0),
      e1Sidewalk: createWorldBoxGeo(2.0, 0.085, 62.0, 1.6, 1.6),
      e1EntranceSpur: createWorldBoxGeo(1.95, 0.084, 2.2, 1.6, 1.6),
      // E1 parking blocks (9 stalls NW-Mid = 23.4 m; 7 stalls SE = 18.2 m)
      e1ParkNw: createWorldBoxGeo(5.2, 0.032, 23.4, 1.6, 1.6),
      e1ParkSe: createWorldBoxGeo(5.2, 0.032, 18.2, 1.6, 1.6),
      // Main street (light road pavers inside quarter Z=-45..+132, asphalt beyond Z=-45)
      mainStreetPaved: createWorldBoxGeo(6.0, 0.024, 177.0, 1.6, 1.6),
      northStreetAsphalt: createWorldBoxGeo(6.4, 0.022, 130.0, 6.4, 6.4),
      northStreetSidewalk: createWorldBoxGeo(1.8, 0.085, 120.0, 1.6, 1.6),
      // Building A underground ramp & smooth curved bell-mouth driveway
      aRampSlope: createWorldBoxGeo(rampLen, 0.16, 5.4, 1.6, 1.6),
      aGarageFloor: createWorldBoxGeo(6.0, 0.16, 5.4, 1.6, 1.6),
      aRampDriveway: createXzPolygonSlabGeo(aRampDrivewayPoly, 0.026, 1.6, 1.6),
      // Building A 1:1 CAD parking bays (with smooth rounded corners!)
      aRightPark: createXzPolygonSlabGeo(aRightParkPoly, 0.032, 1.6, 1.6),
      aCornerPark: createXzPolygonSlabGeo(aCornerParkPoly, 0.032, 1.6, 1.6),
      aParallelPark: createXzPolygonSlabGeo(aParallelParkPoly, 0.032, 1.6, 1.6),
      aK2ParkNorth: createXzPolygonSlabGeo(aK2NorthParkPoly, 0.032, 1.6, 1.6),
      aK2ParkSouth: createXzPolygonSlabGeo(aK2SouthParkPoly, 0.032, 1.6, 1.6),
      // Building A sidewalks (hugging A-K1 North wall & A-K2 East wall — ZERO hanging slabs!)
      aK1NorthFacadeWalk: createWorldBoxGeo(27.0, 0.08, 1.9, 1.6, 1.6),
      aK1NorthWalkCurb: createCurbBoxGeo(27.0, 0.1, 0.12, 2.0),
      aK2Sidewalk: createWorldBoxGeo(1.6, 0.085, 35.0, 1.6, 1.6),
      aEntranceSpur: createWorldBoxGeo(3.6, 0.084, 2.4, 1.6, 1.6),
      aWasteSpur: createWorldBoxGeo(4.8, 0.032, 2.0, 1.6, 1.6),
      // Building A Perimeter Road (edge-to-edge ZERO overlap with main street!) + smooth R=3.2 m corner flares
      aPerimRoadN: createWorldBoxGeo(73.0, 0.024, 6.0, 1.6, 1.6),
      aPerimRoadW: createWorldBoxGeo(6.0, 0.024, 86.0, 1.6, 1.6),
      aPerimRoadS: createWorldBoxGeo(73.0, 0.024, 6.0, 1.6, 1.6),
      perimSwFlare: createXzPolygonSlabGeo(perimSwFlarePoly, 0.024, 1.6, 1.6),
      perimNwFlare: createXzPolygonSlabGeo(perimNwFlarePoly, 0.024, 1.6, 1.6),
      perimSouthFlare: createXzPolygonSlabGeo(perimSouthFlarePoly, 0.024, 1.6, 1.6),
      perimSouthOuterFlare: createXzPolygonSlabGeo(perimSouthOuterFlarePoly, 0.024, 1.6, 1.6),
      // Curved continuous concrete curb ribbons around ALL of Building A & intersections!
      aRightCurbRibbon: createCurbRibbonGeo(aRightCurbRibbonPts, 0.14, 0.12, false, 2.0),
      perimNorthCurbRibbon: createCurbRibbonGeo(perimNorthCurbPts, 0.14, 0.12, false, 2.0),
      aK2FullCurbRibbon: createCurbRibbonGeo(aK2FullCurbPts, 0.14, 0.12, false, 2.0),
      // South parking row & cross-road between E & B (Z = +37.5, edge-to-edge X = -7.5..+74.5 + smooth flares)
      southParkRow: createWorldBoxGeo(26.2, 0.032, 5.2, 1.6, 1.6),
      southCrossRoad: createWorldBoxGeo(82.0, 0.024, 6.0, 1.6, 1.6),
      southCrossNorthFlare: createXzPolygonSlabGeo(southCrossNorthFlarePoly, 0.024, 1.6, 1.6),
      southCrossSouthFlare: createXzPolygonSlabGeo(southCrossSouthFlarePoly, 0.024, 1.6, 1.6),
      southCrossNWCurb: createCurbRibbonGeo(southCrossNorthWestCurbPts, 0.14, 0.12, false, 2.0),
      southCrossNECurb: createCurbRibbonGeo(southCrossNorthEastCurbPts, 0.14, 0.12, false, 2.0),
      southCrossSCurb: createCurbRibbonGeo(southCrossSouthCurbPts, 0.14, 0.12, false, 2.0),
      // Building B West parking & sidewalk along main street
      bWestPark: createWorldBoxGeo(5.2, 0.032, 39.0, 1.6, 1.6),
      bWestSidewalk: createWorldBoxGeo(2.0, 0.085, 44.0, 1.6, 1.6),
      // NW pedestrian plaza along E-K1
      nwPlaza: createWorldBoxGeo(44.0, 0.06, 5.0, 1.6, 1.6),
      // South quarter border boulevard (Z = +180.0 m)
      southBoulevardRoad: createWorldBoxGeo(340.0, 0.022, 8.0, 8.0, 8.0),
      southBoulevardSidewalk: createWorldBoxGeo(340.0, 0.08, 2.0, 1.6, 1.6),
      // Pond G
      pondWater: makePondGeo(1.0),
      pondBank: makePondGeo(1.13),
      // Jointed 1 m concrete curbs for E1, NW asphalt road, B, south boulevard
      curbE1EastA: createCurbBoxGeo(0.12, 0.12, 11.0, 2.0),
      curbE1EastB: createCurbBoxGeo(0.12, 0.12, 19.6, 2.0),
      curbE1EastC: createCurbBoxGeo(0.12, 0.12, 20.6, 2.0),
      curbE1WestNw: createCurbBoxGeo(0.14, 0.12, 23.4, 2.0),
      curbE1WestSe: createCurbBoxGeo(0.14, 0.12, 18.2, 2.0),
      curbPocketSide: createCurbBoxGeo(5.2, 0.12, 0.14, 2.0),
      curbPocketRoad38: createCurbBoxGeo(0.14, 0.12, 3.8, 2.0),
      curbRoadNw: createCurbBoxGeo(0.16, 0.14, 130.0, 2.0),
      curbBWest: createCurbBoxGeo(0.14, 0.12, 44.0, 2.0),
      curbSouthBoulevard: createCurbBoxGeo(340.0, 0.14, 0.16, 2.0),
    };

    const mats = {
      lawnMat: makePbr(lawn, 0.85),
      sidewalkMat: makePbr(sidewalk, 0.72),
      roadPaverMat: makePbr(roadPaver, 0.75),
      parkingMat: makePbr(parking, 0.78),
      curbMat: makePbr(curb, 0.8),
      asphaltMat: makePbr(asphalt, 0.65),
      hedgeLeafMat: makePbr(hedgeFoliage, 1.05),
      apronMat: new THREE.MeshStandardMaterial({ color: '#ACA89E', roughness: 0.9 }),
      paintWhiteMat: new THREE.MeshStandardMaterial({ color: '#DCDAD2', roughness: 0.86 }),
      paintYellowMat: new THREE.MeshStandardMaterial({ color: '#E2B729', roughness: 0.78 }),
      evStencilMat: new THREE.MeshStandardMaterial({
        map: evStencil,
        alphaTest: 0.45,
        roughness: 0.86,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      disabledStencilMat: new THREE.MeshStandardMaterial({
        map: disabledStencil,
        alphaTest: 0.45,
        roughness: 0.86,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      evSignMat: new THREE.MeshStandardMaterial({ map: evSignTex, roughness: 0.35, metalness: 0.18 }),
      anthraciteMetalMat: new THREE.MeshStandardMaterial({
        color: '#282C32',
        roughness: 0.38,
        metalness: 0.65,
      }),
      galvanizedMat: new THREE.MeshStandardMaterial({
        color: '#A9B1B9',
        roughness: 0.32,
        metalness: 0.78,
      }),
      castIronMat: new THREE.MeshStandardMaterial({
        color: '#323539',
        roughness: 0.68,
        metalness: 0.55,
      }),
      oakBenchMat: new THREE.MeshStandardMaterial({ color: '#A87E52', roughness: 0.72 }),
      pondBankMat: new THREE.MeshStandardMaterial({ color: '#8C8473', roughness: 0.94 }),
      pondWaterMat: new THREE.MeshStandardMaterial({
        color: '#254C5C',
        roughness: 0.08,
        metalness: 0.58,
      }),
      evLedMat: new THREE.MeshStandardMaterial({
        color: '#22D3EE',
        emissive: '#10B981',
        emissiveIntensity: 1.4,
        roughness: 0.2,
      }),
      lampOpticMat: new THREE.MeshStandardMaterial({
        color: '#E2E6EC',
        emissive: '#FFCC78',
        emissiveIntensity: 0.08,
        roughness: 0.22,
      }),
      carGlassMat: new THREE.MeshStandardMaterial({
        color: '#1C2733',
        roughness: 0.08,
        metalness: 0.65,
      }),
      carTireMat: new THREE.MeshStandardMaterial({ color: '#1F2124', roughness: 0.86 }),
      carRimMat: new THREE.MeshStandardMaterial({ color: '#C2C8CE', roughness: 0.28, metalness: 0.78 }),
      carTrimMat: new THREE.MeshStandardMaterial({ color: '#24272B', roughness: 0.62 }),
      headlightMat: new THREE.MeshStandardMaterial({
        color: '#F6F7FA',
        emissive: '#FFF7E0',
        emissiveIntensity: 0.15,
        roughness: 0.12,
      }),
      taillightMat: new THREE.MeshStandardMaterial({
        color: '#A81E24',
        emissive: '#991B1B',
        emissiveIntensity: 0.2,
        roughness: 0.22,
      }),
      plateMat: new THREE.MeshStandardMaterial({ color: '#F1F2F4', roughness: 0.55 }),
    };

    const carPaintMats = PARKED_CARS.map(
      (c) =>
        new THREE.MeshStandardMaterial({
          color: c.paintHex,
          roughness: 0.24,
          metalness: 0.42,
        }),
    );

    return { geos, mats, carPaintMats, rampAngle: Math.atan2(rampRise, rampRun) };
  }, []);

  useEffect(() => {
    const m = assets.mats.lampOpticMat;
    m.color.set(isDusk ? '#FFF3D1' : '#E2E6EC');
    m.emissiveIntensity = isDusk ? 2.4 : 0.08;
    assets.mats.headlightMat.emissiveIntensity = isDusk ? 0.5 : 0.15;
    assets.mats.taillightMat.emissiveIntensity = isDusk ? 0.65 : 0.2;
  }, [isDusk, assets.mats]);

  useEffect(() => {
    return () => {
      Object.values(assets.geos).forEach((g) => g.dispose());
      Object.values(assets.mats).forEach((m) => m.dispose());
      assets.carPaintMats.forEach((m) => m.dispose());
    };
  }, [assets]);

  const stallMarks = useMemo(() => {
    const lines: Array<{ x: number; z: number; alongZ: boolean; len?: number }> = [];
    const stops: Array<{ x: number; z: number; alongZ: boolean }> = [];

    // 1. E1 NW–Mid block (9 stalls: -21.4..+2.0)
    for (let i = 0; i <= 9; i++) {
      const z = -21.4 + i * STALL_PITCH;
      lines.push({ x: -4.9, z, alongZ: false });
      if (i < 9) stops.push({ x: -2.95, z: z + STALL_PITCH * 0.5, alongZ: false });
    }
    // 2. E1 SE block (7 stalls: +5.8..+24.0)
    for (let i = 0; i <= 7; i++) {
      const z = 5.8 + i * STALL_PITCH;
      lines.push({ x: -4.9, z, alongZ: false });
      if (i < 7) stops.push({ x: -2.95, z: z + STALL_PITCH * 0.5, alongZ: false });
    }
    // 3. Building A right of ramp (4 stalls in z = -8.6..+1.8)
    for (let i = 1; i < 4; i++) {
      const z = -8.6 + i * STALL_PITCH;
      lines.push({ x: -16.1, z, alongZ: false });
    }
    for (let i = 0; i < 4; i++) {
      stops.push({ x: -18.0, z: -8.6 + (i + 0.5) * STALL_PITCH, alongZ: false });
    }
    // 4. Building A outer NE corner (3 stalls in x = -25.6..-17.8, z = -27.7..-22.5)
    for (let i = 1; i < 3; i++) {
      lines.push({ x: -25.6 + i * STALL_PITCH, z: -25.1, alongZ: true });
    }
    for (let i = 0; i < 3; i++) {
      stops.push({ x: -25.6 + (i + 0.5) * STALL_PITCH, z: -27.0, alongZ: true });
    }
    // 5. Building A outer NW perimeter parallel bay (6 stalls in x = -76.3..-41.5, z = -25.0..-22.5)
    for (let i = 1; i < 6; i++) {
      lines.push({ x: -76.3 + i * PARALLEL_PITCH, z: -23.75, alongZ: true, len: 2.35 });
    }
    // 6. Building A — A-K2 North block (7 stalls in z = +19.0..+37.2)
    for (let i = 1; i < 7; i++) {
      lines.push({ x: -16.1, z: 19.0 + i * STALL_PITCH, alongZ: false });
    }
    for (let i = 0; i < 7; i++) {
      stops.push({ x: -18.0, z: 19.0 + (i + 0.5) * STALL_PITCH, alongZ: false });
    }
    // 7. Building A — A-K2 South block (8 stalls in z = +41.2..+62.0, X = -18.1..-13.5)
    for (let i = 1; i < 8; i++) {
      lines.push({ x: -15.8, z: 41.2 + i * STALL_PITCH, alongZ: false, len: 4.35 });
    }
    for (let i = 0; i < 8; i++) {
      stops.push({ x: -17.45, z: 41.2 + (i + 0.5) * STALL_PITCH, alongZ: false });
    }
    // 8. Building E South row (10 stalls: x = -2.0..+24.0, z = 31.9)
    for (let i = 0; i <= 10; i++) {
      const x = -2.0 + i * STALL_PITCH;
      lines.push({ x, z: 31.9, alongZ: true });
      if (i < 10) stops.push({ x: x + STALL_PITCH * 0.5, z: 29.95, alongZ: true });
    }
    // 9. Building B West row (15 stalls: z = +50.0..+89.0)
    for (let i = 0; i <= 15; i++) {
      const z = 50.0 + i * STALL_PITCH;
      lines.push({ x: -4.9, z, alongZ: false });
      if (i < 15) stops.push({ x: -2.95, z: z + STALL_PITCH * 0.5, alongZ: false });
    }

    return { lines, stops };
  }, []);

  // Organic leafy hedge clusters wrapping the Building A waste-sorting enclosure (7) across aPerimRoadN
  const wasteHedgeClusters = useMemo(() => {
    const arr: Array<{ x: number; z: number; rx: number; ry: number; rz: number; rotY: number }> = [];
    const cx = -34.5;
    const cz = -25.8;
    // Back (North) row along z = -27.45
    for (let i = 0; i < 8; i++) {
      arr.push({ x: cx - 2.6 + i * 0.74, z: cz - 1.65, rx: 0.56, ry: 0.56 + (i % 2) * 0.06, rz: 0.52, rotY: i * 1.1 });
    }
    // Left (West) & Right (East) wings
    for (let i = 0; i < 4; i++) {
      arr.push({ x: cx - 2.75, z: cz - 1.15 + i * 0.72, rx: 0.52, ry: 0.54 + (i % 2) * 0.05, rz: 0.54, rotY: i * 0.9 });
      arr.push({ x: cx + 2.75, z: cz - 1.15 + i * 0.72, rx: 0.52, ry: 0.54 + (i % 2) * 0.05, rz: 0.54, rotY: i * 1.3 });
    }
    return arr;
  }, []);

  const streetLamps = STREET_LAMPS;
  const bollards = BOLLARDS;

  const roadDashes = useMemo(() => {
    const arr: Array<{ x: number; z: number; alongX: boolean }> = [];
    for (let z = -170; z <= -48; z += 6.0) {
      arr.push({ x: -10.5, z, alongX: false });
    }
    for (let x = -170; x <= 170; x += 7.0) {
      arr.push({ x, z: 180.0, alongX: true });
    }
    return arr;
  }, []);

  const grates = useMemo(
    () => [
      { x: -7.75, z: -32 },
      { x: -7.75, z: -8 },
      { x: -7.75, z: 16 },
      { x: -7.75, z: 54 },
      { x: -13.25, z: -12 },
      { x: -13.25, z: 10 },
      { x: -13.25, z: 36 },
      { x: -13.25, z: 66 },
    ],
    [],
  );

  const manholes = useMemo(
    () => [
      { x: -10.5, z: -36 },
      { x: -10.5, z: -10 },
      { x: -10.5, z: 14 },
      { x: -10.5, z: 37.5 },
      { x: -10.5, z: 66 },
      { x: 10.0, z: 37.5 },
    ],
    [],
  );

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();

    if (stallLineRef.current && wheelStopRef.current) {
      stallMarks.lines.forEach((l, idx) => {
        const lineLen = l.len ?? 4.95;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(l.x, GROUND_Y + 0.034, l.z);
        dummy.scale.set(l.alongZ ? 0.11 : lineLen, 0.004, l.alongZ ? lineLen : 0.11);
        dummy.updateMatrix();
        stallLineRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      stallMarks.stops.forEach((s, idx) => {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(s.x, GROUND_Y + 0.088, s.z);
        dummy.scale.set(s.alongZ ? 1.72 : 0.18, 0.11, s.alongZ ? 0.18 : 1.72);
        dummy.updateMatrix();
        wheelStopRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      stallLineRef.current.instanceMatrix.needsUpdate = true;
      stallLineRef.current.computeBoundingSphere();
      wheelStopRef.current.instanceMatrix.needsUpdate = true;
      wheelStopRef.current.computeBoundingSphere();
    }

    if (wasteHedgeRef.current) {
      wasteHedgeClusters.forEach((hc, idx) => {
        dummy.position.set(hc.x, GROUND_Y + hc.ry * 0.85, hc.z);
        dummy.rotation.set(0.06 * ((idx % 3) - 1), hc.rotY, 0.05 * (((idx + 1) % 3) - 1));
        dummy.scale.set(hc.rx, hc.ry, hc.rz);
        dummy.updateMatrix();
        wasteHedgeRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      wasteHedgeRef.current.instanceMatrix.needsUpdate = true;
      wasteHedgeRef.current.computeBoundingSphere();
    }

    if (dashLineRef.current) {
      roadDashes.forEach((d, idx) => {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(d.x, GROUND_Y + 0.025, d.z);
        dummy.scale.set(d.alongX ? 2.8 : 0.12, 0.004, d.alongX ? 0.12 : 2.8);
        dummy.updateMatrix();
        dashLineRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      dashLineRef.current.instanceMatrix.needsUpdate = true;
      dashLineRef.current.computeBoundingSphere();
    }

    if (grateRef.current) {
      grates.forEach((g, idx) => {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(g.x, GROUND_Y + 0.026, g.z);
        dummy.scale.set(0.34, 0.006, 0.56);
        dummy.updateMatrix();
        grateRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      grateRef.current.instanceMatrix.needsUpdate = true;
      grateRef.current.computeBoundingSphere();
    }

    if (manholeRef.current) {
      manholes.forEach((m, idx) => {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(m.x, GROUND_Y + 0.028, m.z);
        dummy.scale.set(0.72, 0.006, 0.72);
        dummy.updateMatrix();
        manholeRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      manholeRef.current.instanceMatrix.needsUpdate = true;
      manholeRef.current.computeBoundingSphere();
    }

    if (lampPoleRef.current && lampArmRef.current && lampHeadRef.current && lampOpticRef.current) {
      streetLamps.forEach((l, idx) => {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(l.x, GROUND_Y + l.h / 2, l.z);
        dummy.scale.set(0.13, l.h, 0.13);
        dummy.updateMatrix();
        lampPoleRef.current!.setMatrixAt(idx, dummy.matrix);

        const armLen = 1.05;
        dummy.position.set(l.x + l.armDirX * (armLen / 2), GROUND_Y + l.h - 0.12, l.z);
        dummy.scale.set(armLen, 0.075, 0.075);
        dummy.updateMatrix();
        lampArmRef.current!.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(l.x + l.armDirX * (armLen + 0.12), GROUND_Y + l.h - 0.11, l.z);
        dummy.scale.set(0.52, 0.075, 0.24);
        dummy.updateMatrix();
        lampHeadRef.current!.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(l.x + l.armDirX * (armLen + 0.12), GROUND_Y + l.h - 0.152, l.z);
        dummy.scale.set(0.42, 0.018, 0.18);
        dummy.updateMatrix();
        lampOpticRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      [lampPoleRef, lampArmRef, lampHeadRef, lampOpticRef].forEach((ref) => {
        ref.current!.instanceMatrix.needsUpdate = true;
        ref.current!.computeBoundingSphere();
      });
    }

    if (bollardBodyRef.current && bollardGlowRef.current) {
      bollards.forEach((b, idx) => {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(b.x, GROUND_Y + 0.44, b.z);
        dummy.scale.set(0.13, 0.88, 0.13);
        dummy.updateMatrix();
        bollardBodyRef.current!.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(b.x, GROUND_Y + 0.78, b.z);
        dummy.scale.set(0.136, 0.11, 0.136);
        dummy.updateMatrix();
        bollardGlowRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      bollardBodyRef.current.instanceMatrix.needsUpdate = true;
      bollardGlowRef.current.instanceMatrix.needsUpdate = true;
      bollardBodyRef.current.computeBoundingSphere();
      bollardGlowRef.current.computeBoundingSphere();
    }

    if (
      carTrimRef.current &&
      carGlassRef.current &&
      carHeadlightRef.current &&
      carTaillightRef.current &&
      carPlateRef.current &&
      carTireRef.current &&
      carRimRef.current
    ) {
      const carMat4 = new THREE.Matrix4();
      const localObj = new THREE.Object3D();
      const worldMat4 = new THREE.Matrix4();

      let trimIdx = 0;
      let glassIdx = 0;
      let hlIdx = 0;
      let tlIdx = 0;
      let plIdx = 0;
      let wheelIdx = 0;

      const emit = (
        ref: THREE.InstancedMesh,
        idx: number,
        lx: number,
        ly: number,
        lz: number,
        sx: number,
        sy: number,
        sz: number,
        rx = 0,
        ry = 0,
        rz = 0,
      ) => {
        localObj.position.set(lx, ly, lz);
        localObj.rotation.set(rx, ry, rz);
        localObj.scale.set(sx, sy, sz);
        localObj.updateMatrix();
        worldMat4.multiplyMatrices(carMat4, localObj.matrix);
        ref.setMatrixAt(idx, worldMat4);
      };

      for (const c of PARKED_CARS) {
        dummy.position.set(c.x, GROUND_Y + 0.032, c.z);
        dummy.rotation.set(0, c.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        carMat4.copy(dummy.matrix);

        const { length: L, width: W, height: H } = c;
        const wheelR = 0.32;
        const wheelW = 0.22;
        const wheelBase = L * 0.3;
        const trackHalf = W * 0.46;
        const lowerH = H * 0.44;
        const cabinH = H * 0.38;
        const cabinL = L * 0.54;

        emit(carTrimRef.current, trimIdx++, 0, wheelR * 0.72, 0, W * 0.94, 0.16, L * 0.96);
        emit(carTrimRef.current, trimIdx++, 0, wheelR * 0.95 + lowerH * 0.42, L / 2 + 0.01, W * 0.48, lowerH * 0.34, 0.03);

        emit(carGlassRef.current, glassIdx++, 0, wheelR * 0.95 + lowerH + cabinH * 0.46, -L * 0.04, W * 0.855, cabinH * 0.74, cabinL * 0.86);
        emit(carGlassRef.current, glassIdx++, 0, wheelR * 0.95 + lowerH + cabinH * 0.44, cabinL * 0.5 - L * 0.04 + 0.12, W * 0.80, cabinH * 0.98, 0.05, -0.64, 0, 0);
        emit(carGlassRef.current, glassIdx++, 0, wheelR * 0.95 + lowerH + cabinH * 0.44, -cabinL * 0.5 - L * 0.04 - 0.1, W * 0.79, cabinH * 0.94, 0.05, 0.56, 0, 0);

        for (const side of [-1, 1]) {
          emit(carHeadlightRef.current, hlIdx++, side * (W * 0.35), wheelR * 0.95 + lowerH * 0.62, L / 2 + 0.012, W * 0.2, 0.11, 0.03);
          emit(carTaillightRef.current, tlIdx++, side * (W * 0.34), wheelR * 0.95 + lowerH * 0.68, -L / 2 - 0.012, W * 0.24, 0.11, 0.03);
        }

        emit(carPlateRef.current, plIdx++, 0, wheelR * 0.95 + lowerH * 0.24, L / 2 + 0.02, 0.52, 0.11, 0.015);
        emit(carPlateRef.current, plIdx++, 0, wheelR * 0.95 + lowerH * 0.36, -L / 2 - 0.016, 0.52, 0.11, 0.015);

        for (const [wx, wz] of [
          [-trackHalf, wheelBase],
          [trackHalf, wheelBase],
          [-trackHalf, -wheelBase],
          [trackHalf, -wheelBase],
        ]) {
          emit(carTireRef.current, wheelIdx, wx, wheelR, wz, wheelR * 2, wheelW, wheelR * 2, 0, 0, Math.PI / 2);
          emit(carRimRef.current, wheelIdx, wx, wheelR, wz, wheelR * 1.28, wheelW + 0.014, wheelR * 1.28, 0, 0, Math.PI / 2);
          wheelIdx++;
        }
      }

      [carTrimRef, carGlassRef, carHeadlightRef, carTaillightRef, carPlateRef, carTireRef, carRimRef].forEach((ref) => {
        ref.current!.instanceMatrix.needsUpdate = true;
        ref.current!.computeBoundingSphere();
      });
    }
  }, [stallMarks, wasteHedgeClusters, roadDashes, grates, manholes, streetLamps, bollards]);

  return (
    <group name="exterior-street-and-parking">
      {/* 1. Vast Textured Lawn Terrain (420x420 m) with Cutout Hole for Underground Ramp Pit */}
      <mesh
        position={[0, GROUND_Y, 0]}
        geometry={assets.geos.lawnTerrain}
        material={assets.mats.lawnMat}
        receiveShadow
      />

      {/* 2. Building E1 Apron & Sidewalk (Z = -25.8..+19.2 m) */}
      <mesh
        position={[0.62, GROUND_Y + 0.025, -3.3]}
        geometry={assets.geos.e1Apron}
        material={assets.mats.apronMat}
        receiveShadow
      />
      <mesh
        position={[-1.3, GROUND_Y + 0.0425, -3.0]}
        geometry={assets.geos.e1Sidewalk}
        material={assets.mats.sidewalkMat}
        receiveShadow
      />
      {[-2.0, -22.8].map((sz, idx) => (
        <mesh
          key={`spur-${idx}`}
          position={[0.62, GROUND_Y + 0.042, sz]}
          geometry={assets.geos.e1EntranceSpur}
          material={assets.mats.sidewalkMat}
          receiveShadow
        />
      ))}

      {/* Jointed 1 m Concrete Curbs along E1 Sidewalk */}
      <mesh position={[-0.24, GROUND_Y + 0.06, -28.5]} geometry={assets.geos.curbE1EastA} material={assets.mats.curbMat} />
      <mesh position={[-0.24, GROUND_Y + 0.06, -12.4]} geometry={assets.geos.curbE1EastB} material={assets.mats.curbMat} />
      <mesh position={[-0.24, GROUND_Y + 0.06, 9.6]} geometry={assets.geos.curbE1EastC} material={assets.mats.curbMat} />
      <mesh position={[-2.36, GROUND_Y + 0.06, -9.7]} geometry={assets.geos.curbE1WestNw} material={assets.mats.curbMat} />
      <mesh position={[-2.36, GROUND_Y + 0.06, 14.9]} geometry={assets.geos.curbE1WestSe} material={assets.mats.curbMat} />

      {/* 3. Building E1 Parking (NW & SE bays) */}
      <mesh
        position={[-4.9, GROUND_Y + 0.016, -9.7]}
        geometry={assets.geos.e1ParkNw}
        material={assets.mats.parkingMat}
        receiveShadow
      />
      <mesh
        position={[-4.9, GROUND_Y + 0.016, 14.9]}
        geometry={assets.geos.e1ParkSe}
        material={assets.mats.parkingMat}
        receiveShadow
      />
      {/* Curbed green tree island breaking E1 parking row (z = +2.0..+5.8 m) + end curbs */}
      <mesh position={[-4.9, GROUND_Y + 0.06, -21.4]} geometry={assets.geos.curbPocketSide} material={assets.mats.curbMat} />
      <mesh position={[-4.9, GROUND_Y + 0.06, 2.0]} geometry={assets.geos.curbPocketSide} material={assets.mats.curbMat} />
      <mesh position={[-4.9, GROUND_Y + 0.06, 5.8]} geometry={assets.geos.curbPocketSide} material={assets.mats.curbMat} />
      <mesh position={[-4.9, GROUND_Y + 0.06, 24.0]} geometry={assets.geos.curbPocketSide} material={assets.mats.curbMat} />
      <mesh position={[-7.43, GROUND_Y + 0.06, 3.9]} geometry={assets.geos.curbPocketRoad38} material={assets.mats.curbMat} />

      {/* Yellow-Crossed Emergency Vehicle Stall (bay 7, right by Stairwell I!) */}
      <group position={[-4.9, GROUND_Y + 0.036, e1NwStallZ(7)]}>
        <mesh position={[0, 0, -1.22]} material={assets.mats.paintYellowMat}>
          <boxGeometry args={[4.8, 0.004, 0.14]} />
        </mesh>
        <mesh position={[0, 0, 1.22]} material={assets.mats.paintYellowMat}>
          <boxGeometry args={[4.8, 0.004, 0.14]} />
        </mesh>
        <mesh position={[-2.35, 0, 0]} material={assets.mats.paintYellowMat}>
          <boxGeometry args={[0.14, 0.004, 2.5]} />
        </mesh>
        <mesh position={[2.35, 0, 0]} material={assets.mats.paintYellowMat}>
          <boxGeometry args={[0.14, 0.004, 2.5]} />
        </mesh>
        <mesh rotation={[0, 0.47, 0]} material={assets.mats.paintYellowMat}>
          <boxGeometry args={[5.15, 0.004, 0.14]} />
        </mesh>
        <mesh rotation={[0, -0.47, 0]} material={assets.mats.paintYellowMat}>
          <boxGeometry args={[5.15, 0.004, 0.14]} />
        </mesh>
      </group>

      {/* Disabled Accessible Parking Stall (bay 8, z = +0.7 m) */}
      <mesh
        position={[-4.9, GROUND_Y + 0.036, e1NwStallZ(8)]}
        rotation={[-Math.PI / 2, 0, -Math.PI / 2]}
        material={assets.mats.disabledStencilMat}
      >
        <planeGeometry args={[1.35, 1.35]} />
      </mesh>

      {/* Two EV Charging Stations */}
      {[e1NwStallZ(4), e1NwStallZ(5)].map((evZ, idx) => (
        <group key={`ev-${idx}`} position={[-2.18, GROUND_Y + 0.085, evZ]}>
          <mesh position={[0, 0.06, 0]} material={assets.mats.curbMat}>
            <boxGeometry args={[0.4, 0.12, 0.4]} />
          </mesh>
          <mesh position={[0, 0.78, 0]} material={assets.mats.anthraciteMetalMat}>
            <boxGeometry args={[0.3, 1.32, 0.24]} />
          </mesh>
          <mesh position={[0, 1.46, 0]} rotation={[0, 0, -0.18]} material={assets.mats.anthraciteMetalMat}>
            <boxGeometry args={[0.33, 0.06, 0.26]} />
          </mesh>
          <mesh position={[-0.155, 1.18, 0]} material={assets.mats.evLedMat}>
            <boxGeometry args={[0.018, 0.28, 0.16]} />
          </mesh>
          <mesh position={[0, 0.86, 0.14]} material={assets.mats.galvanizedMat}>
            <boxGeometry args={[0.08, 0.22, 0.06]} />
          </mesh>
          <mesh
            position={[-2.72, -0.05, 0]}
            rotation={[-Math.PI / 2, 0, -Math.PI / 2]}
            material={assets.mats.evStencilMat}
          >
            <planeGeometry args={[1.15, 1.15]} />
          </mesh>
        </group>
      ))}
      <group position={[-2.15, GROUND_Y + 0.085, (e1NwStallZ(4) + e1NwStallZ(5)) / 2]}>
        <mesh position={[0, 1.25, 0]} material={assets.mats.galvanizedMat}>
          <cylinderGeometry args={[0.032, 0.032, 2.5, 8]} />
        </mesh>
        <mesh position={[-0.03, 2.32, 0]} rotation={[0, -Math.PI / 2, 0]} material={assets.mats.evSignMat}>
          <planeGeometry args={[0.52, 0.52]} />
        </mesh>
        <mesh position={[0.02, 2.32, 0]} material={assets.mats.galvanizedMat}>
          <boxGeometry args={[0.02, 0.52, 0.52]} />
        </mesh>
      </group>

      {/* 4. MAIN STREET ROADWAY (Light Road Pavers Inside Quarter Z=-45..+132, Asphalt NW) */}
      <mesh
        position={[-10.5, GROUND_Y + 0.012, 43.5]}
        geometry={assets.geos.mainStreetPaved}
        material={assets.mats.roadPaverMat}
        receiveShadow
      />
      <mesh
        position={[-10.5, GROUND_Y + 0.011, -110.0]}
        geometry={assets.geos.northStreetAsphalt}
        material={assets.mats.asphaltMat}
      />
      <mesh position={[-7.22, GROUND_Y + 0.07, -110.0]} geometry={assets.geos.curbRoadNw} material={assets.mats.curbMat} />
      <mesh position={[-13.78, GROUND_Y + 0.07, -110.0]} geometry={assets.geos.curbRoadNw} material={assets.mats.curbMat} />
      <mesh
        position={[-14.75, GROUND_Y + 0.0425, -106.0]}
        geometry={assets.geos.northStreetSidewalk}
        material={assets.mats.sidewalkMat}
      />

      {/* 5. BUILDING A — PARKING BAYS, SMOOTH ROUNDED RADII, RAMP & SIDEWALKS */}
      {/* Sloped paver ramp into underground parking (X = -28.05..-19.00, Y = -1.55..+0.02, Z = +8.65..+14.05) */}
      <mesh
        position={[-23.525, GROUND_Y - 0.846, 11.35]}
        rotation={[0, 0, assets.rampAngle]}
        geometry={assets.geos.aRampSlope}
        material={assets.mats.parkingMat}
        receiveShadow
      />
      <mesh
        position={[-31.0, GROUND_Y - 1.63, 11.35]}
        geometry={assets.geos.aGarageFloor}
        material={assets.mats.parkingMat}
      />
      {/* Smooth curved bell-mouth driveway connecting main street (X=-13.5) to descending ramp */}
      <mesh
        position={[0, GROUND_Y, 0]}
        geometry={assets.geos.aRampDriveway}
        material={assets.mats.roadPaverMat}
        receiveShadow
      />

      {/* Right of Ramp: 4 Rounded Stalls (Z = -8.6..+1.8, two EV bays with white road paint) */}
      <mesh
        position={[0, GROUND_Y, 0]}
        geometry={assets.geos.aRightPark}
        material={assets.mats.parkingMat}
        receiveShadow
      />
      {/* White road-paint EV stencils & charging bollards for both EV stalls */}
      {[aRightStallZ(0), aRightStallZ(1)].map((evZ, idx) => (
        <React.Fragment key={`a-ev-r-${idx}`}>
          <mesh
            position={[-16.1, GROUND_Y + 0.036, evZ]}
            rotation={[-Math.PI / 2, 0, Math.PI / 2]}
            material={assets.mats.evStencilMat}
          >
            <planeGeometry args={[1.28, 1.28]} />
          </mesh>
          <group position={[-19.1, GROUND_Y + 0.02, evZ]}>
            <mesh position={[0, 0.06, 0]} material={assets.mats.curbMat}>
              <boxGeometry args={[0.38, 0.12, 0.38]} />
            </mesh>
            <mesh position={[0, 0.72, 0]} material={assets.mats.anthraciteMetalMat}>
              <boxGeometry args={[0.28, 1.24, 0.22]} />
            </mesh>
            <mesh position={[0.145, 1.12, 0]} material={assets.mats.evLedMat}>
              <boxGeometry args={[0.018, 0.24, 0.14]} />
            </mesh>
          </group>
        </React.Fragment>
      ))}

      {/* Left of Ramp along A-K2: 7 North Stalls (rightmost accessible), Tree Island, 8 South Stalls */}
      <mesh
        position={[0, GROUND_Y, 0]}
        geometry={assets.geos.aK2ParkNorth}
        material={assets.mats.parkingMat}
        receiveShadow
      />
      {/* White road-paint wheelchair stencil on rightmost stall next to ramp */}
      <mesh
        position={[-16.1, GROUND_Y + 0.036, aK2NorthStallZ(0)]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
        material={assets.mats.disabledStencilMat}
      >
        <planeGeometry args={[1.38, 1.38]} />
      </mesh>
      <mesh
        position={[0, GROUND_Y, 0]}
        geometry={assets.geos.aK2ParkSouth}
        material={assets.mats.parkingMat}
        receiveShadow
      />
      {/* Accessible & EV stencils near south end of A-K2 */}
      <mesh
        position={[-15.8, GROUND_Y + 0.036, aK2SouthStallZ(5)]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
        material={assets.mats.disabledStencilMat}
      >
        <planeGeometry args={[1.3, 1.3]} />
      </mesh>
      <mesh
        position={[-15.8, GROUND_Y + 0.036, aK2SouthStallZ(6)]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
        material={assets.mats.evStencilMat}
      >
        <planeGeometry args={[1.15, 1.15]} />
      </mesh>

      {/* Sidewalk hugging rotated A-K2 East street facade (clear of parking bays) */}
      <group position={[-21.7, GROUND_Y + 0.0425, 38.9]} rotation={[0, 0.1618, 0]}>
        <mesh geometry={assets.geos.aK2Sidewalk} material={assets.mats.sidewalkMat} receiveShadow />
        {[-8.8, 8.8].map((sz, si) => (
          <mesh
            key={`a-spur-${si}`}
            position={[-2.2, 0, sz]}
            geometry={assets.geos.aEntranceSpur}
            material={assets.mats.sidewalkMat}
          />
        ))}
      </group>

      {/* 6. BUILDING A PERIMETER ROAD (1:1 CAD — ZERO protruding curbs, ZERO road z-fighting!) */}
      <mesh position={[-50.0, GROUND_Y + 0.012, -19.5]} geometry={assets.geos.aPerimRoadN} material={assets.mats.roadPaverMat} receiveShadow />
      <mesh position={[-83.5, GROUND_Y + 0.012, 26.5]} geometry={assets.geos.aPerimRoadW} material={assets.mats.roadPaverMat} />
      <mesh position={[-50.0, GROUND_Y + 0.012, 72.5]} geometry={assets.geos.aPerimRoadS} material={assets.mats.roadPaverMat} />
      {/* Smooth R = 3.2 m curved paver T-junction flares joining main street */}
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.perimSwFlare} material={assets.mats.roadPaverMat} receiveShadow />
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.perimNwFlare} material={assets.mats.roadPaverMat} receiveShadow />
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.perimSouthFlare} material={assets.mats.roadPaverMat} />
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.perimSouthOuterFlare} material={assets.mats.roadPaverMat} />

      {/* Outer North Side of Perimeter Road: 3 Corner Stalls & 6 Parallel Stalls */}
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.aCornerPark} material={assets.mats.parkingMat} receiveShadow />
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.aParallelPark} material={assets.mats.parkingMat} receiveShadow />
      <mesh position={[-34.5, GROUND_Y + 0.016, -23.5]} geometry={assets.geos.aWasteSpur} material={assets.mats.sidewalkMat} />

      {/* Clean Pedestrian Sidewalk Hugging A-K1 North Facade (ZERO parking between A-K1 & road per CAD!) */}
      <mesh position={[-47.7, GROUND_Y + 0.04, -8.85]} geometry={assets.geos.aK1NorthFacadeWalk} material={assets.mats.sidewalkMat} receiveShadow />
      <mesh position={[-47.7, GROUND_Y + 0.05, -9.84]} geometry={assets.geos.aK1NorthWalkCurb} material={assets.mats.curbMat} />

      {/* Continuous Smooth Curved Concrete Curb Ribbons (True R = 1.1..3.2 m Radii Around Building A!) */}
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.aRightCurbRibbon} material={assets.mats.curbMat} />
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.perimNorthCurbRibbon} material={assets.mats.curbMat} />
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.aK2FullCurbRibbon} material={assets.mats.curbMat} />

      {/* 7. SOUTH PARKING ROW & 6.0 m CROSS-ROAD BETWEEN E & B (Z = +37.5 m, Smooth Fillets & Open Parking Entry) */}
      <mesh position={[11.1, GROUND_Y + 0.016, 31.9]} geometry={assets.geos.southParkRow} material={assets.mats.parkingMat} />
      <mesh
        position={[southRowStallX(6), GROUND_Y + 0.036, 31.9]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={assets.mats.disabledStencilMat}
      >
        <planeGeometry args={[1.3, 1.3]} />
      </mesh>
      <group position={[southRowStallX(7), GROUND_Y + 0.036, 31.9]}>
        <mesh rotation={[0, 1.1, 0]} material={assets.mats.paintYellowMat}>
          <boxGeometry args={[5.15, 0.004, 0.14]} />
        </mesh>
        <mesh rotation={[0, -1.1, 0]} material={assets.mats.paintYellowMat}>
          <boxGeometry args={[5.15, 0.004, 0.14]} />
        </mesh>
      </group>
      <mesh position={[33.5, GROUND_Y + 0.012, 37.5]} geometry={assets.geos.southCrossRoad} material={assets.mats.roadPaverMat} />
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.southCrossNorthFlare} material={assets.mats.roadPaverMat} />
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.southCrossSouthFlare} material={assets.mats.roadPaverMat} />
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.southCrossNWCurb} material={assets.mats.curbMat} />
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.southCrossNECurb} material={assets.mats.curbMat} />
      <mesh position={[0, GROUND_Y, 0]} geometry={assets.geos.southCrossSCurb} material={assets.mats.curbMat} />

      {/* Building B West Parking & Sidewalk along main street (B-E2 West wall = X +4.8) */}
      <mesh position={[-4.9, GROUND_Y + 0.016, 69.5]} geometry={assets.geos.bWestPark} material={assets.mats.parkingMat} />
      <mesh position={[3.8, GROUND_Y + 0.0425, 69.5]} geometry={assets.geos.bWestSidewalk} material={assets.mats.sidewalkMat} />
      <mesh position={[2.74, GROUND_Y + 0.06, 69.5]} geometry={assets.geos.curbBWest} material={assets.mats.curbMat} />

      {/* 8. NW Pedestrian Plaza along E-K1 */}
      <mesh position={[23.0, GROUND_Y + 0.03, -43.5]} geometry={assets.geos.nwPlaza} material={assets.mats.sidewalkMat} />

      {/* 9. SOUTH QUARTER BORDER BOULEVARD (Z = +180.0 m) */}
      <mesh position={[0, GROUND_Y + 0.011, 180.0]} geometry={assets.geos.southBoulevardRoad} material={assets.mats.asphaltMat} />
      <mesh position={[0, GROUND_Y + 0.07, 175.92]} geometry={assets.geos.curbSouthBoulevard} material={assets.mats.curbMat} />
      <mesh position={[0, GROUND_Y + 0.07, 184.08]} geometry={assets.geos.curbSouthBoulevard} material={assets.mats.curbMat} />
      <mesh position={[0, GROUND_Y + 0.04, 174.85]} geometry={assets.geos.southBoulevardSidewalk} material={assets.mats.sidewalkMat} />
      <mesh position={[0, GROUND_Y + 0.04, 185.15]} geometry={assets.geos.southBoulevardSidewalk} material={assets.mats.sidewalkMat} />

      {/* 10. PLOT G — LANDSCAPED POND (center [-50.5, +133.8]) */}
      <group name="plot-g-pond" position={[-50.5, GROUND_Y, 133.8]} rotation={[0, 0.42, 0]}>
        <mesh position={[0, 0.022, 0]} geometry={assets.geos.pondBank} material={assets.mats.pondBankMat} />
        <mesh position={[0, 0.048, 0]} geometry={assets.geos.pondWater} material={assets.mats.pondWaterMat} />
        <mesh position={[3.0, 0.16, 8.2]} material={assets.mats.oakBenchMat}>
          <boxGeometry args={[18.0, 0.16, 2.8]} />
        </mesh>
        {[-7.5, -2.5, 2.5, 7.5].map((px, pi) => (
          <mesh key={`pier-${pi}`} position={[px + 3.0, 0.08, 7.0]} material={assets.mats.anthraciteMetalMat}>
            <cylinderGeometry args={[0.1, 0.1, 0.3, 8]} />
          </mesh>
        ))}
      </group>

      {/* 11. Bike Racks (E1 & A-K1 stairwells), Oak Benches & Building A Hedged Waste Shelter (7) */}
      {[
        { x: 0.25, z: -0.35, ry: 0 },
        { x: 0.25, z: -21.15, ry: 0 },
        { x: -42.5, z: -8.1, ry: Math.PI / 2 },
      ].map((br, bi) => (
        <group key={`bikes-${bi}`} position={[br.x, GROUND_Y + 0.085, br.z]} rotation={[0, br.ry, 0]}>
          {[-0.5, 0, 0.5].map((rz) => (
            <group key={rz} position={[0, 0, rz]}>
              <mesh position={[0, 0.38, -0.22]} material={assets.mats.anthraciteMetalMat}>
                <boxGeometry args={[0.045, 0.76, 0.045]} />
              </mesh>
              <mesh position={[0, 0.38, 0.22]} material={assets.mats.anthraciteMetalMat}>
                <boxGeometry args={[0.045, 0.76, 0.045]} />
              </mesh>
              <mesh position={[0, 0.75, 0]} material={assets.mats.anthraciteMetalMat}>
                <boxGeometry args={[0.045, 0.045, 0.49]} />
              </mesh>
            </group>
          ))}
          <mesh position={[0.12, 0.42, 1.1]} material={assets.mats.anthraciteMetalMat}>
            <cylinderGeometry args={[0.21, 0.19, 0.84, 12]} />
          </mesh>
        </group>
      ))}

      {/* Two modern oak-slat benches by E1 South gable lawn */}
      {[1.5, 6.8].map((bx, idx) => (
        <group key={`bench-${idx}`} position={[bx, GROUND_Y + 0.02, 20.6]}>
          {[-0.72, 0.72].map((lx) => (
            <mesh key={lx} position={[lx, 0.24, 0]} material={assets.mats.anthraciteMetalMat}>
              <boxGeometry args={[0.06, 0.46, 0.52]} />
            </mesh>
          ))}
          <mesh position={[0, 0.47, 0.04]} material={assets.mats.oakBenchMat}>
            <boxGeometry args={[1.76, 0.055, 0.46]} />
          </mesh>
          <mesh position={[0, 0.74, -0.21]} rotation={[-0.16, 0, 0]} material={assets.mats.oakBenchMat}>
            <boxGeometry args={[1.76, 0.28, 0.045]} />
          </mesh>
        </group>
      ))}

      {/* Building A Slatted Waste-Sorting Enclosure wrapped in Organic Leafy Hedge across aPerimRoadN */}
      <group position={[-34.5, GROUND_Y + 0.02, -25.8]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 0.04, 0]} material={assets.mats.curbMat}>
          <boxGeometry args={[2.3, 0.08, 4.6]} />
        </mesh>
        {[
          [-1.05, -2.15],
          [1.05, -2.15],
          [-1.05, 2.15],
          [1.05, 2.15],
        ].map(([px, pz], pi) => (
          <mesh key={pi} position={[px, 1.15, pz]} material={assets.mats.anthraciteMetalMat}>
            <boxGeometry args={[0.09, 2.2, 0.09]} />
          </mesh>
        ))}
        <mesh position={[0, 2.28, 0]} rotation={[0, 0, 0.08]} material={assets.mats.anthraciteMetalMat}>
          <boxGeometry args={[2.5, 0.1, 4.85]} />
        </mesh>
        <mesh position={[-1.05, 1.05, 0]} material={assets.mats.oakBenchMat}>
          <boxGeometry args={[0.05, 1.75, 4.25]} />
        </mesh>
        <mesh position={[0, 1.05, -2.15]} material={assets.mats.oakBenchMat}>
          <boxGeometry args={[2.05, 1.75, 0.05]} />
        </mesh>
        <mesh position={[0, 1.05, 2.15]} material={assets.mats.oakBenchMat}>
          <boxGeometry args={[2.05, 1.75, 0.05]} />
        </mesh>
      </group>
      <instancedMesh
        ref={wasteHedgeRef}
        args={[assets.geos.wasteBushGeo, assets.mats.hedgeLeafMat, wasteHedgeClusters.length]}
      />

      {/* 12. Instanced Road Markings, Grates, Manholes, Streetlamps, Bollards & Car Parts */}
      <instancedMesh ref={stallLineRef} args={[assets.geos.unitBox, assets.mats.paintWhiteMat, stallMarks.lines.length]} />
      <instancedMesh ref={wheelStopRef} args={[assets.geos.unitBox, assets.mats.curbMat, stallMarks.stops.length]} />
      <instancedMesh ref={dashLineRef} args={[assets.geos.unitBox, assets.mats.paintWhiteMat, roadDashes.length]} />
      <instancedMesh ref={grateRef} args={[assets.geos.unitBox, assets.mats.castIronMat, grates.length]} />
      <instancedMesh ref={manholeRef} args={[assets.geos.wheelCyl, assets.mats.castIronMat, manholes.length]} />
      <instancedMesh ref={lampPoleRef} args={[assets.geos.unitCyl, assets.mats.anthraciteMetalMat, streetLamps.length]} />
      <instancedMesh ref={lampArmRef} args={[assets.geos.unitBox, assets.mats.anthraciteMetalMat, streetLamps.length]} />
      <instancedMesh ref={lampHeadRef} args={[assets.geos.unitBox, assets.mats.anthraciteMetalMat, streetLamps.length]} />
      <instancedMesh ref={lampOpticRef} args={[assets.geos.unitBox, assets.mats.lampOpticMat, streetLamps.length]} />
      <instancedMesh ref={bollardBodyRef} args={[assets.geos.unitCyl, assets.mats.anthraciteMetalMat, bollards.length]} />
      <instancedMesh ref={bollardGlowRef} args={[assets.geos.unitCyl, assets.mats.lampOpticMat, bollards.length]} />

      <instancedMesh ref={carTrimRef} args={[assets.geos.unitBox, assets.mats.carTrimMat, PARKED_CARS.length * 2]} />
      <instancedMesh ref={carGlassRef} args={[assets.geos.unitBox, assets.mats.carGlassMat, PARKED_CARS.length * 3]} />
      <instancedMesh ref={carHeadlightRef} args={[assets.geos.unitBox, assets.mats.headlightMat, PARKED_CARS.length * 2]} />
      <instancedMesh ref={carTaillightRef} args={[assets.geos.unitBox, assets.mats.taillightMat, PARKED_CARS.length * 2]} />
      <instancedMesh ref={carPlateRef} args={[assets.geos.unitBox, assets.mats.plateMat, PARKED_CARS.length * 2]} />
      <instancedMesh ref={carTireRef} args={[assets.geos.wheelCyl, assets.mats.carTireMat, PARKED_CARS.length * 4]} />
      <instancedMesh ref={carRimRef} args={[assets.geos.wheelCyl, assets.mats.carRimMat, PARKED_CARS.length * 4]} />

      {PARKED_CARS.map((c, idx) => {
        const wheelR = 0.32;
        const lowerH = c.height * 0.44;
        const cabinH = c.height * 0.38;
        const cabinL = c.length * 0.54;
        return (
          <group key={`car-body-${idx}`} position={[c.x, GROUND_Y + 0.032, c.z]} rotation={[0, c.yaw, 0]}>
            <mesh position={[0, wheelR * 0.95 + lowerH * 0.5, 0]} material={assets.carPaintMats[idx]}>
              <boxGeometry args={[c.width, lowerH, c.length]} />
            </mesh>
            <mesh position={[0, wheelR * 0.95 + lowerH + cabinH * 0.45, -c.length * 0.04]} material={assets.carPaintMats[idx]}>
              <boxGeometry args={[c.width * 0.84, cabinH, cabinL]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
});
