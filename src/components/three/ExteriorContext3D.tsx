import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  getClinkerBrickPbr,
  getPrecastConcretePbr,
  getRoadSignTexture,
} from './exteriorTextures';
import { createWorldBoxGeo } from './exterior/exteriorGeoUtils';
import { ExteriorStreetAndParking3D } from './exterior/ExteriorStreetAndParking3D';
import { ExteriorTreesAndShrubs3D } from './exterior/ExteriorTreesAndShrubs3D';
import { ExteriorNeighborhood3D } from './exterior/ExteriorNeighborhood3D';
import {
  E1_EAST_X,
  E1_FACADE_X as FACADE_X,
  E1_NORTH_Z,
  E1_SOUTH_Z,
  E1_STEP_FACADE_X as STEP_FACADE_X,
  E1_STEP_Z,
  FLOOR_H,
  GROUND_Y,
  K2_YAW,
} from './exterior/siteLayout';

interface BalconyInstanceSpec {
  facadeX: number;
  zCenter: number;
  floorY: number;
  widthZ: number;
  hasNorthFin: boolean;
  hasCanopy: boolean;
}

interface FacadeWindowSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  isGroundFloor: boolean;
  facingSouth: boolean;
  litAtDusk: boolean;
}

export interface ExteriorContext3DProps {
  /** Boolean dusk trigger (sunHour >= 18.2) — avoids re-rendering exterior on daytime slider drags */
  isDusk?: boolean;
}

/**
 * 1:1 Architectural & Urban Exterior for 5th-Floor Unit A1:
 * - Building E complete 3-section geometry: E1 (5 st. with NW step-in & 2 stairwell porches),
 *   K1 (5 st. perpendicular return), and K2 (6 st. angled courtyard wing visible past South gable)
 * - Single-row parking + 6.0 m main street + Building A (4/5/6 st.) directly opposite +
 *   Building B (5/6 st.) South-East + Pond G & Building F South-West + low-rise houses NW.
 */
export const ExteriorContext3D = React.memo(function ExteriorContext3D({
  isDusk = false,
}: ExteriorContext3DProps) {
  const slabInstRef = useRef<THREE.InstancedMesh>(null);
  const soffitInstRef = useRef<THREE.InstancedMesh>(null);
  const finInstRef = useRef<THREE.InstancedMesh>(null);
  const orangeRailInstRef = useRef<THREE.InstancedMesh>(null);
  const railBarInstRef = useRef<THREE.InstancedMesh>(null);
  const picketInstRef = useRef<THREE.InstancedMesh>(null);
  const sconceInstRef = useRef<THREE.InstancedMesh>(null);

  const winFrameInstRef = useRef<THREE.InstancedMesh>(null);
  const winMullionInstRef = useRef<THREE.InstancedMesh>(null);
  const winSillInstRef = useRef<THREE.InstancedMesh>(null);
  const winGlassInstRef = useRef<THREE.InstancedMesh>(null);
  const winLitGlassInstRef = useRef<THREE.InstancedMesh>(null);
  const groundTrimInstRef = useRef<THREE.InstancedMesh>(null);
  const ventGrilleInstRef = useRef<THREE.InstancedMesh>(null);

  const mainLenZ = E1_SOUTH_Z - E1_STEP_Z; // 45.0 m
  const mainCenterZ = (E1_SOUTH_Z + E1_STEP_Z) / 2; // -3.3 m
  const headLenZ = E1_STEP_Z - E1_NORTH_Z; // 9.8 m
  const headCenterZ = (E1_STEP_Z + E1_NORTH_Z) / 2; // -30.7 m
  const mainDepthX = E1_EAST_X - FACADE_X; // 15.13 m
  const headDepthX = E1_EAST_X - STEP_FACADE_X; // 13.33 m

  const assets = useMemo(() => {
    const whitePrecast = getPrecastConcretePbr('white', 1, 1);
    const warmBeigePrecast = getPrecastConcretePbr('warmBeige', 1, 1);
    const graphitePrecast = getPrecastConcretePbr('graphite', 1, 1);
    const clinkerBrick = getClinkerBrickPbr(1, 1);
    const housePlaqueTex = getRoadSignTexture('building-1');

    const makePbrMat = (pbr: ReturnType<typeof getPrecastConcretePbr>, ns = 0.8) =>
      new THREE.MeshStandardMaterial({
        map: pbr.map,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(ns, ns),
        roughnessMap: pbr.roughnessMap,
        roughness: 1.0,
      });

    const geos = {
      unitBox: new THREE.BoxGeometry(1, 1, 1),
      // E1 main body (z = -25.8..+19.2 m, West facade at x = 1.57)
      plinthMainWest: createWorldBoxGeo(0.52, FLOOR_H, mainLenZ, 2.0, 1.8),
      plinthSouthReturn: createWorldBoxGeo(mainDepthX - 0.52, FLOOR_H, 0.52, 2.0, 1.8),
      belowMainUnit: createWorldBoxGeo(0.5, 8.64, 10.2, 6.4, 5.9),
      baySouth9_0: createWorldBoxGeo(0.5, 12.3, 9.0, 6.4, 5.9),
      bayNorth12_0: createWorldBoxGeo(0.5, 12.3, 12.0, 6.4, 5.9),
      bayNorth13_8: createWorldBoxGeo(0.5, 12.3, 13.8, 6.4, 5.9),
      southEndWall: createWorldBoxGeo(mainDepthX - 0.5, 12.3, 0.5, 6.4, 5.9),
      // E1 NW stepped-IN head (z = -35.6..-25.8 m, West facade stepped IN to x = 3.37 m)
      plinthHead: createWorldBoxGeo(headDepthX, FLOOR_H, headLenZ, 2.0, 1.8),
      headUpperTaupe: createWorldBoxGeo(headDepthX, 12.3, 4.9, 6.4, 5.9),
      headUpperWhite: createWorldBoxGeo(headDepthX, 12.3, 4.9, 6.4, 5.9),
      // K1 wing (5 stories, connects East from E1 NW head: x = 16.54..41.11, z = -40.7..-29.1)
      k1Plinth: createWorldBoxGeo(24.6, FLOOR_H, 11.6, 2.0, 1.8),
      k1Upper: createWorldBoxGeo(24.6, 12.3, 11.6, 6.4, 5.9),
      // K2 wing (6 stories, 20.0 m total height: 3.30 m brick + 15.75 m upper + 0.75 m parapet)
      k2EndBrick: createWorldBoxGeo(14.2, 3.3, 7.5, 2.0, 1.8),
      k2EndUpper: createWorldBoxGeo(14.2, 15.75, 7.5, 6.4, 5.9),
      k2StairBrick: createWorldBoxGeo(12.8, 3.3, 5.2, 2.0, 1.8),
      k2StairUpper: createWorldBoxGeo(12.8, 15.75, 5.2, 6.4, 5.9),
      k2MidBrick: createWorldBoxGeo(14.5, 3.3, 12.4, 2.0, 1.8),
      k2MidWhite: createWorldBoxGeo(14.54, 9.45, 12.4, 6.4, 5.9),
      k2MidTaupe: createWorldBoxGeo(14.54, 6.3, 12.4, 6.4, 5.9),
    };

    const mats = {
      whitePrecastMat: makePbrMat(whitePrecast, 0.78),
      warmBeigeMat: makePbrMat(warmBeigePrecast, 0.78),
      graphitePrecastMat: makePbrMat(graphitePrecast, 0.82),
      plinthBrickMat: makePbrMat(clinkerBrick, 0.92),
      housePlaqueMat: new THREE.MeshStandardMaterial({
        map: housePlaqueTex,
        roughness: 0.35,
        metalness: 0.18,
      }),
      parapetWhiteMat: new THREE.MeshStandardMaterial({ color: '#EAE7DF', roughness: 0.84 }),
      roofMembraneMat: new THREE.MeshStandardMaterial({ color: '#63666A', roughness: 0.94 }),
      graphiteMat: new THREE.MeshStandardMaterial({
        color: '#3D4148',
        roughness: 0.66,
        metalness: 0.14,
      }),
      anthraciteMat: new THREE.MeshStandardMaterial({
        color: '#292E34',
        roughness: 0.36,
        metalness: 0.64,
      }),
      sillMetalMat: new THREE.MeshStandardMaterial({
        color: '#464C54',
        roughness: 0.34,
        metalness: 0.68,
      }),
      orangeRailMat: new THREE.MeshStandardMaterial({
        color: '#E89B2D',
        roughness: 0.42,
        metalness: 0.16,
      }),
      concreteSlabMat: new THREE.MeshStandardMaterial({ color: '#C3BEB5', roughness: 0.86 }),
      canopySoffitMat: new THREE.MeshStandardMaterial({ color: '#61656B', roughness: 0.84 }),
      whiteTrimMat: new THREE.MeshStandardMaterial({ color: '#F1EFE9', roughness: 0.76 }),
      ventMat: new THREE.MeshStandardMaterial({ color: '#8A8D91', roughness: 0.52, metalness: 0.45 }),
      oakFurnitureMat: new THREE.MeshStandardMaterial({ color: '#B3895E', roughness: 0.72 }),
      potMat: new THREE.MeshStandardMaterial({ color: '#9E6146', roughness: 0.84 }),
      plantMat: new THREE.MeshStandardMaterial({ color: '#456B36', roughness: 0.82 }),
      winGlassMat: new THREE.MeshStandardMaterial({
        color: '#4E697E',
        roughness: 0.11,
        metalness: 0.62,
      }),
      litWinGlassMat: new THREE.MeshStandardMaterial({
        color: '#4E697E',
        emissive: '#FFB95C',
        emissiveIntensity: 0.0,
        roughness: 0.11,
        metalness: 0.62,
      }),
      entranceLedMat: new THREE.MeshStandardMaterial({
        color: '#FFF5E0',
        emissive: '#FFCC78',
        emissiveIntensity: 0.2,
        roughness: 0.2,
      }),
    };

    return { geos, mats };
  }, [mainLenZ, headLenZ, mainDepthX, headDepthX]);

  useEffect(() => {
    const m = assets.mats.litWinGlassMat;
    m.color.set(isDusk ? '#FFE2AE' : '#4E697E');
    m.emissiveIntensity = isDusk ? 1.3 : 0.0;
    m.roughness = isDusk ? 0.36 : 0.11;
    m.metalness = isDusk ? 0.08 : 0.62;
    assets.mats.entranceLedMat.emissiveIntensity = isDusk ? 2.2 : 0.2;
  }, [isDusk, assets.mats]);

  useEffect(() => {
    return () => {
      Object.values(assets.geos).forEach((g) => g.dispose());
      Object.values(assets.mats).forEach((m) => m.dispose());
    };
  }, [assets]);

  // E1 balcony stacks matching 5-story facade + inward NW head
  const balconies = useMemo<BalconyInstanceSpec[]>(() => {
    const list: BalconyInstanceSpec[] = [];
    // Floors 2–4 directly below Unit A1
    for (let f = 1; f <= 3; f++) {
      list.push({
        facadeX: FACADE_X,
        zCenter: 4.79,
        floorY: -f * FLOOR_H,
        widthZ: 3.56,
        hasNorthFin: true,
        hasCanopy: false,
      });
    }
    // Main E1 facade stacks inside z = -25.8..+19.2 m (South neighbor + units North of Stairwell I)
    const mainNeighborZs = [14.0, -5.6, -10.8, -15.6, -19.6];
    for (const nz of mainNeighborZs) {
      for (let f = 0; f <= 3; f++) {
        list.push({
          facadeX: FACADE_X,
          zCenter: nz,
          floorY: -f * FLOOR_H,
          widthZ: 3.4,
          hasNorthFin: true,
          hasCanopy: f === 0,
        });
      }
    }
    // Stepped-IN NW head balcony stacks (facadeX = 3.37 m, z = -35.6..-25.8 m)
    for (const hz of [-28.8, -33.0]) {
      for (let f = 0; f <= 3; f++) {
        list.push({
          facadeX: STEP_FACADE_X,
          zCenter: hz,
          floorY: -f * FLOOR_H,
          widthZ: 3.1,
          hasNorthFin: true,
          hasCanopy: f === 0,
        });
      }
    }
    return list;
  }, []);

  const facadeWindows = useMemo<FacadeWindowSpec[]>(() => {
    const list: FacadeWindowSpec[] = [];
    const westCols: Array<{ fx: number; z: number; w: number; h: number; sill: number }> = [
      // Unit A1 stack (floors 1–4 only)
      { fx: FACADE_X, z: 1.56, w: 1.65, h: 1.52, sill: 0.85 },
      { fx: FACADE_X, z: 4.06, w: 0.96, h: 2.35, sill: 0.02 },
      { fx: FACADE_X, z: 5.34, w: 1.62, h: 1.78, sill: 0.6 },
      { fx: FACADE_X, z: 8.36, w: 1.65, h: 1.52, sill: 0.85 },
      // South neighbor bay (fits inside +19.2 m)
      { fx: FACADE_X, z: 11.2, w: 1.65, h: 1.52, sill: 0.85 },
      { fx: FACADE_X, z: 14.0, w: 2.48, h: 2.12, sill: 0.24 },
      { fx: FACADE_X, z: 17.2, w: 1.65, h: 1.52, sill: 0.85 },
      // Stairwell I (z = -2.0 -> stairwell windows on floors 2–5, entry door on floor 1)
      { fx: FACADE_X, z: -2.0, w: 1.25, h: 1.65, sill: 0.78 },
      // North-mid apartments
      { fx: FACADE_X, z: -5.6, w: 2.4, h: 2.12, sill: 0.24 },
      { fx: FACADE_X, z: -8.2, w: 1.55, h: 1.52, sill: 0.85 },
      { fx: FACADE_X, z: -10.8, w: 2.4, h: 2.12, sill: 0.24 },
      { fx: FACADE_X, z: -15.6, w: 2.4, h: 2.12, sill: 0.24 },
      { fx: FACADE_X, z: -17.8, w: 1.45, h: 1.52, sill: 0.85 },
      { fx: FACADE_X, z: -19.6, w: 2.3, h: 2.12, sill: 0.24 },
      // Stairwell II (z = -22.8 -> stairwell windows on floors 2–5, entry door on floor 1)
      { fx: FACADE_X, z: -22.8, w: 1.25, h: 1.65, sill: 0.78 },
      // Stepped-IN NW head (facadeX = 3.37 m, z = -35.6..-25.8 m)
      { fx: STEP_FACADE_X, z: -28.8, w: 2.2, h: 2.12, sill: 0.24 },
      { fx: STEP_FACADE_X, z: -31.0, w: 1.45, h: 1.52, sill: 0.85 },
      { fx: STEP_FACADE_X, z: -33.0, w: 2.2, h: 2.12, sill: 0.24 },
    ];
    westCols.forEach((c, ci) => {
      for (let f = 0; f <= 4; f++) {
        // Leave 5th-floor Unit A1 openings to interior wall model
        if (f === 0 && c.z > 0.2 && c.z < 10.2) continue;
        // Skip 1st-floor stairwell door positions (porches modeled separately)
        if (f === 4 && (Math.abs(c.z + 2.0) < 1.2 || Math.abs(c.z + 22.8) < 1.2)) continue;
        const fy = -f * FLOOR_H;
        const isGround = f === 4;
        const winH = isGround ? Math.min(c.h, 1.95) : c.h;
        const sill = isGround ? 0.52 : c.sill;
        list.push({
          x: c.fx - 0.015,
          y: fy + sill + winH / 2,
          z: c.z,
          w: c.w,
          h: winH,
          isGroundFloor: isGround,
          facingSouth: false,
          litAtDusk: (ci * 5 + f * 3) % 7 === 0,
        });
      }
    });

    // South gable windows (z = E1_SOUTH_Z = +20.0 m)
    const southXs = [4.6, 9.4, 14.0];
    southXs.forEach((sx, si) => {
      for (let f = 0; f <= 4; f++) {
        const fy = -f * FLOOR_H;
        const isGround = f === 4;
        const winH = 1.52;
        const sill = isGround ? 0.65 : 0.85;
        list.push({
          x: sx,
          y: fy + sill + winH / 2,
          z: E1_SOUTH_Z + 0.015,
          w: 1.7,
          h: winH,
          isGroundFloor: isGround,
          facingSouth: true,
          litAtDusk: (si + f) % 4 === 1,
        });
      }
    });

    return list;
  }, []);

  const picketSpecs = useMemo(() => {
    const out: Array<{ x: number; y: number; z: number; alongX: boolean }> = [];
    for (const b of balconies) {
      const outerX = b.facadeX - 1.49;
      const zMin = b.zCenter - b.widthZ / 2 + 0.1;
      const zMax = b.zCenter + b.widthZ / 2 - 0.1;
      const countWest = 26;
      for (let i = 0; i < countWest; i++) {
        const z = zMin + ((zMax - zMin) * i) / (countWest - 1);
        out.push({ x: outerX, y: b.floorY + 0.49, z, alongX: false });
      }
      const countSide = 11;
      for (let i = 0; i < countSide; i++) {
        const x = outerX + 0.1 + ((1.32) * i) / (countSide - 1);
        out.push({ x, y: b.floorY + 0.49, z: b.zCenter + b.widthZ / 2 - 0.04, alongX: true });
      }
    }
    return out;
  }, [balconies]);

  const ventPositions = useMemo(() => {
    const arr: Array<{ x: number; y: number; z: number }> = [];
    const mainZs = [-21.0, -13.4, -8.2, -3.4, 2.8, 12.6, 16.0];
    for (const z of mainZs) {
      for (let f = 0; f <= 3; f++) {
        if (f === 0 && z > 0.2 && z < 10.2) continue;
        arr.push({ x: FACADE_X - 0.015, y: -f * FLOOR_H + 2.28, z });
      }
    }
    for (const z of [-27.4, -31.8]) {
      for (let f = 0; f <= 3; f++) {
        arr.push({ x: STEP_FACADE_X - 0.015, y: -f * FLOOR_H + 2.28, z });
      }
    }
    return arr;
  }, []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const fin = (ref: React.RefObject<THREE.InstancedMesh | null>, c: number) => {
      if (!ref.current) return;
      ref.current.count = c;
      ref.current.instanceMatrix.needsUpdate = true;
      ref.current.computeBoundingSphere();
    };

    if (
      slabInstRef.current &&
      soffitInstRef.current &&
      finInstRef.current &&
      orangeRailInstRef.current &&
      railBarInstRef.current &&
      sconceInstRef.current
    ) {
      let sIdx = 0, sofIdx = 0, fIdx = 0, oIdx = 0, rIdx = 0, scIdx = 0;

      for (const b of balconies) {
        const cx = b.facadeX - 0.765;
        const outerX = b.facadeX - 1.49;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(cx, b.floorY - 0.132, b.zCenter);
        dummy.scale.set(1.53, 0.16, b.widthZ);
        dummy.updateMatrix();
        slabInstRef.current.setMatrixAt(sIdx++, dummy.matrix);

        dummy.position.set(cx, b.floorY - 0.214, b.zCenter);
        dummy.scale.set(1.52, 0.008, b.widthZ - 0.01);
        dummy.updateMatrix();
        soffitInstRef.current.setMatrixAt(sofIdx++, dummy.matrix);

        if (b.hasCanopy) {
          dummy.position.set(cx, b.floorY + 2.83, b.zCenter);
          dummy.scale.set(1.53, 0.16, b.widthZ);
          dummy.updateMatrix();
          slabInstRef.current.setMatrixAt(sIdx++, dummy.matrix);

          dummy.position.set(cx, b.floorY + 2.748, b.zCenter);
          dummy.scale.set(1.52, 0.008, b.widthZ - 0.01);
          dummy.updateMatrix();
          soffitInstRef.current.setMatrixAt(sofIdx++, dummy.matrix);
        }

        if (b.hasNorthFin) {
          dummy.position.set(b.facadeX - 0.435, b.floorY + 1.35, b.zCenter - b.widthZ / 2 + 0.08);
          dummy.scale.set(0.87, 2.8, 0.115);
          dummy.updateMatrix();
          finInstRef.current.setMatrixAt(fIdx++, dummy.matrix);
        }

        dummy.position.set(b.facadeX - 0.06, b.floorY + 2.02, b.zCenter + b.widthZ / 2 - 0.36);
        dummy.scale.set(0.11, 0.22, 0.11);
        dummy.updateMatrix();
        sconceInstRef.current.setMatrixAt(scIdx++, dummy.matrix);

        for (const ry of [b.floorY - 0.025, b.floorY + 1.006]) {
          dummy.position.set(outerX, ry, b.zCenter);
          dummy.scale.set(0.044, 0.03, b.widthZ);
          dummy.updateMatrix();
          railBarInstRef.current.setMatrixAt(rIdx++, dummy.matrix);

          dummy.position.set(cx + 0.025, ry, b.zCenter + b.widthZ / 2 - 0.037);
          dummy.scale.set(1.48, 0.03, 0.044);
          dummy.updateMatrix();
          railBarInstRef.current.setMatrixAt(rIdx++, dummy.matrix);
        }

        dummy.position.set(outerX, b.floorY + 1.038, b.zCenter);
        dummy.scale.set(0.074, 0.034, b.widthZ);
        dummy.updateMatrix();
        orangeRailInstRef.current.setMatrixAt(oIdx++, dummy.matrix);

        dummy.position.set(cx + 0.025, b.floorY + 1.038, b.zCenter + b.widthZ / 2 - 0.037);
        dummy.scale.set(1.48, 0.034, 0.074);
        dummy.updateMatrix();
        orangeRailInstRef.current.setMatrixAt(oIdx++, dummy.matrix);

        dummy.position.set(outerX + 0.32, b.floorY + 1.038, b.zCenter - b.widthZ / 2 + 0.037);
        dummy.scale.set(0.64, 0.034, 0.074);
        dummy.updateMatrix();
        orangeRailInstRef.current.setMatrixAt(oIdx++, dummy.matrix);
      }

      fin(slabInstRef, sIdx);
      fin(soffitInstRef, sofIdx);
      fin(finInstRef, fIdx);
      fin(orangeRailInstRef, oIdx);
      fin(railBarInstRef, rIdx);
      fin(sconceInstRef, scIdx);
    }

    if (picketInstRef.current) {
      picketSpecs.forEach((p, idx) => {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(p.x, p.y, p.z);
        dummy.scale.set(p.alongX ? 0.018 : 0.04, 1.03, p.alongX ? 0.04 : 0.018);
        dummy.updateMatrix();
        picketInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      fin(picketInstRef, picketSpecs.length);
    }

    if (
      winFrameInstRef.current &&
      winMullionInstRef.current &&
      winSillInstRef.current &&
      winGlassInstRef.current &&
      winLitGlassInstRef.current &&
      groundTrimInstRef.current
    ) {
      let gIdx = 0, lIdx = 0, gtIdx = 0;

      facadeWindows.forEach((w, idx) => {
        dummy.rotation.set(0, 0, 0);
        if (!w.facingSouth) {
          dummy.position.set(w.x, w.y, w.z);
          dummy.scale.set(0.08, w.h, w.w);
          dummy.updateMatrix();
          winFrameInstRef.current!.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(w.x - 0.046, w.y, w.z);
          dummy.scale.set(0.028, w.h - 0.08, 0.055);
          dummy.updateMatrix();
          winMullionInstRef.current!.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(w.x - 0.065, w.y - w.h / 2 - 0.02, w.z);
          dummy.scale.set(0.14, 0.04, w.w + 0.08);
          dummy.updateMatrix();
          winSillInstRef.current!.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(w.x - 0.036, w.y, w.z);
          dummy.scale.set(0.024, w.h - 0.14, w.w - 0.14);
          dummy.updateMatrix();
          if (w.litAtDusk) {
            winLitGlassInstRef.current!.setMatrixAt(lIdx++, dummy.matrix);
          } else {
            winGlassInstRef.current!.setMatrixAt(gIdx++, dummy.matrix);
          }

          if (w.isGroundFloor) {
            dummy.position.set(w.x + 0.011, w.y, w.z);
            dummy.scale.set(0.045, w.h + 0.22, w.w + 0.24);
            dummy.updateMatrix();
            groundTrimInstRef.current!.setMatrixAt(gtIdx++, dummy.matrix);
          }
        } else {
          dummy.position.set(w.x, w.y, w.z);
          dummy.scale.set(w.w, w.h, 0.08);
          dummy.updateMatrix();
          winFrameInstRef.current!.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(w.x, w.y, w.z + 0.046);
          dummy.scale.set(0.055, w.h - 0.08, 0.028);
          dummy.updateMatrix();
          winMullionInstRef.current!.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(w.x, w.y - w.h / 2 - 0.02, w.z + 0.065);
          dummy.scale.set(w.w + 0.08, 0.04, 0.14);
          dummy.updateMatrix();
          winSillInstRef.current!.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(w.x, w.y, w.z + 0.036);
          dummy.scale.set(w.w - 0.14, w.h - 0.14, 0.024);
          dummy.updateMatrix();
          if (w.litAtDusk) {
            winLitGlassInstRef.current!.setMatrixAt(lIdx++, dummy.matrix);
          } else {
            winGlassInstRef.current!.setMatrixAt(gIdx++, dummy.matrix);
          }

          if (w.isGroundFloor) {
            dummy.position.set(w.x, w.y, E1_SOUTH_Z + 0.004);
            dummy.scale.set(w.w + 0.24, w.h + 0.22, 0.045);
            dummy.updateMatrix();
            groundTrimInstRef.current!.setMatrixAt(gtIdx++, dummy.matrix);
          }
        }
      });

      fin(winFrameInstRef, facadeWindows.length);
      fin(winMullionInstRef, facadeWindows.length);
      fin(winSillInstRef, facadeWindows.length);
      fin(winGlassInstRef, gIdx);
      fin(winLitGlassInstRef, lIdx);
      fin(groundTrimInstRef, gtIdx);
    }

    if (ventGrilleInstRef.current) {
      ventPositions.forEach((v, idx) => {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(v.x, v.y, v.z);
        dummy.scale.set(0.03, 0.2, 0.2);
        dummy.updateMatrix();
        ventGrilleInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      fin(ventGrilleInstRef, ventPositions.length);
    }
  }, [balconies, picketSpecs, facadeWindows, ventPositions]);

  // Tasteful lived-in balcony sets on 3 neighboring balconies
  const livedInBalconies = useMemo(
    () => [
      { y: -FLOOR_H * 2, z: 4.79 },
      { y: 0, z: 14.0 },
      { y: -FLOOR_H, z: -5.6 },
    ],
    [],
  );

  // Two E1 ground-floor stairwell entrances (I at z=-2.0, II at z=-22.8)
  const entrancePorches = useMemo(
    () => [
      { z: -2.0, hasPlaque: true },
      { z: -22.8, hasPlaque: false },
    ],
    [],
  );

  return (
    <group name="exterior-5th-floor-facade">
      {/* ==================================================================== */}
      {/* 1. BUILDING E — E1 + NW STEP-IN + K1 + 6-ST. K2                      */}
      {/* ==================================================================== */}

      {/* E1 Main Body Ground-Floor Clinker Brick Plinth (z = -25.8..+19.2 m) */}
      <mesh
        position={[FACADE_X + 0.26, GROUND_Y + FLOOR_H / 2, mainCenterZ]}
        geometry={assets.geos.plinthMainWest}
        material={assets.mats.plinthBrickMat}
        receiveShadow
      />
      <mesh
        position={[FACADE_X + 0.52 + (mainDepthX - 0.52) / 2, GROUND_Y + FLOOR_H / 2, E1_SOUTH_Z - 0.26]}
        geometry={assets.geos.plinthSouthReturn}
        material={assets.mats.plinthBrickMat}
      />

      {/* Floors 2..4 directly below Unit A1 — Off-White Precast */}
      <mesh
        position={[FACADE_X + 0.25, -4.53, 5.1]}
        geometry={assets.geos.belowMainUnit}
        material={assets.mats.whitePrecastMat}
        receiveShadow
      />

      {/* South Neighbor Bay (z = 10.2..19.2 m) — Warm Taupe Accent Precast */}
      <mesh
        position={[FACADE_X + 0.25, -2.7, 14.7]}
        geometry={assets.geos.baySouth9_0}
        material={assets.mats.warmBeigeMat}
        receiveShadow
      />

      {/* Closed 3D South End Gable Wall (z = +19.2 m) — Off-White Precast */}
      <mesh
        position={[FACADE_X + 0.5 + (mainDepthX - 0.5) / 2, -2.7, E1_SOUTH_Z - 0.25]}
        geometry={assets.geos.southEndWall}
        material={assets.mats.whitePrecastMat}
      />

      {/* Main North Bays (z = -25.8..0.0 m) — Warm Taupe + Off-White */}
      <mesh
        position={[FACADE_X + 0.25, -2.7, -6.0]}
        geometry={assets.geos.bayNorth12_0}
        material={assets.mats.warmBeigeMat}
        receiveShadow
      />
      <mesh
        position={[FACADE_X + 0.25, -2.7, -18.9]}
        geometry={assets.geos.bayNorth13_8}
        material={assets.mats.whitePrecastMat}
        receiveShadow
      />

      {/* E1 NW Stepped-IN Head (z = -35.6..-25.8 m, steps IN 1.80 m to x = 3.37 m) */}
      <mesh
        position={[STEP_FACADE_X + headDepthX / 2, GROUND_Y + FLOOR_H / 2, headCenterZ]}
        geometry={assets.geos.plinthHead}
        material={assets.mats.plinthBrickMat}
        receiveShadow
      />
      <mesh
        position={[STEP_FACADE_X + headDepthX / 2, -2.7, -28.25]}
        geometry={assets.geos.headUpperTaupe}
        material={assets.mats.warmBeigeMat}
      />
      <mesh
        position={[STEP_FACADE_X + headDepthX / 2, -2.7, -33.15]}
        geometry={assets.geos.headUpperWhite}
        material={assets.mats.whitePrecastMat}
      />
      {/* NW Head Roof Parapet & Coping */}
      <mesh position={[STEP_FACADE_X + headDepthX / 2, 3.19, headCenterZ]} material={assets.mats.parapetWhiteMat}>
        <boxGeometry args={[headDepthX, 0.56, headLenZ]} />
      </mesh>
      <mesh position={[STEP_FACADE_X + headDepthX / 2, 3.49, headCenterZ]} material={assets.mats.anthraciteMat}>
        <boxGeometry args={[headDepthX + 0.12, 0.065, headLenZ + 0.12]} />
      </mesh>
      <mesh position={[STEP_FACADE_X + headDepthX / 2, 3.04, headCenterZ]} material={assets.mats.roofMembraneMat}>
        <boxGeometry args={[headDepthX - 0.6, 0.1, headLenZ - 0.6]} />
      </mesh>

      {/* K1 Wing (5 stories, perpendicular NW wing returning East: x = 16.54..41.11, z = -40.7..-29.1) */}
      <group name="building-e-k1-wing">
        <mesh
          position={[28.82, GROUND_Y + FLOOR_H / 2, -34.9]}
          geometry={assets.geos.k1Plinth}
          material={assets.mats.plinthBrickMat}
        />
        <mesh
          position={[28.82, -2.7, -34.9]}
          geometry={assets.geos.k1Upper}
          material={assets.mats.warmBeigeMat}
        />
        <mesh position={[28.82, 3.19, -34.9]} material={assets.mats.parapetWhiteMat}>
          <boxGeometry args={[24.6, 0.56, 11.6]} />
        </mesh>
        <mesh position={[28.82, 3.49, -34.9]} material={assets.mats.anthraciteMat}>
          <boxGeometry args={[24.75, 0.065, 11.75]} />
        </mesh>
      </group>

      {/* K2 Wing (6 stories, 20.0 m height, center [50.2, 0, +7.5], yaw = +9.27 deg) */}
      <group name="building-e-k2-6story" position={[50.2, 0, 7.5]} rotation={[0, K2_YAW, 0]}>
        {/* North & South protruding bays (warmBeige) + 2 recessed stairwell bays (graphite) */}
        {[-15.15, 15.15].map((bz, bi) => (
          <React.Fragment key={`ek2-end-${bi}`}>
            <mesh position={[0, GROUND_Y + 1.65, bz]} geometry={assets.geos.k2EndBrick} material={assets.mats.plinthBrickMat} />
            <mesh position={[0, -0.625, bz]} geometry={assets.geos.k2EndUpper} material={assets.mats.warmBeigeMat} />
          </React.Fragment>
        ))}
        {[-8.8, 8.8].map((bz, bi) => (
          <React.Fragment key={`ek2-st-${bi}`}>
            <mesh position={[-0.7, GROUND_Y + 1.65, bz]} geometry={assets.geos.k2StairBrick} material={assets.mats.plinthBrickMat} />
            <mesh position={[-0.7, -0.625, bz]} geometry={assets.geos.k2StairUpper} material={assets.mats.graphitePrecastMat} />
          </React.Fragment>
        ))}
        <mesh position={[0, GROUND_Y + 1.65, 0]} geometry={assets.geos.k2MidBrick} material={assets.mats.plinthBrickMat} />
        <mesh position={[0, -3.775, 0]} geometry={assets.geos.k2MidWhite} material={assets.mats.whitePrecastMat} />
        <mesh position={[0, 4.1, 0]} geometry={assets.geos.k2MidTaupe} material={assets.mats.warmBeigeMat} />
        {/* 6th-story roof parapet & dark metal coping (y = +8.04 m -> 20.0 m total height!) */}
        <mesh position={[0, 7.625, 0]} material={assets.mats.parapetWhiteMat}>
          <boxGeometry args={[14.2, 0.75, 37.8]} />
        </mesh>
        <mesh position={[0, 8.04, 0]} material={assets.mats.anthraciteMat}>
          <boxGeometry args={[14.36, 0.08, 37.96]} />
        </mesh>
        {/* South-facing gable balconies (59.5 m², floors 2–6) & windows */}
        {[1, 2, 3, 4, 5].map((fl) => {
          const fy = GROUND_Y + 3.3 + (fl - 1) * 3.15;
          return (
            <group key={`ek2-sb-${fl}`} position={[0.4, fy, 19.65]}>
              <mesh position={[0, -0.1, 0]} material={assets.mats.concreteSlabMat}>
                <boxGeometry args={[5.0, 0.16, 1.5]} />
              </mesh>
              <mesh position={[0, 0.5, 0.72]} material={assets.mats.anthraciteMat}>
                <boxGeometry args={[5.0, 1.0, 0.05]} />
              </mesh>
              <mesh position={[0, 1.03, 0.72]} material={assets.mats.orangeRailMat}>
                <boxGeometry args={[5.04, 0.04, 0.08]} />
              </mesh>
            </group>
          );
        })}
        {[-4.0, 0.4, 4.2].map((wx, wi) =>
          [0, 1, 2, 3, 4, 5].map((fl) => (
            <mesh
              key={`k2w-${wi}-${fl}`}
              position={[wx, GROUND_Y + (fl === 0 ? 1.65 : 3.3 + (fl - 1) * 3.15 + 1.55), 18.94]}
              material={(wi + fl) % 4 === 1 ? assets.mats.litWinGlassMat : assets.mats.winGlassMat}
            >
              <boxGeometry args={[1.65, 1.55, 0.06]} />
            </mesh>
          )),
        )}
      </group>

      {/* Two Ground-Floor Stairwell Entrance Porches (Entrance I z = -2.0 m, Entrance II z = -22.8 m) */}
      {entrancePorches.map((ep, idx) => (
        <group key={`porch-${idx}`} position={[FACADE_X, GROUND_Y, ep.z]}>
          <mesh position={[-0.02, 1.24, 0]} material={assets.mats.anthraciteMat}>
            <boxGeometry args={[0.12, 2.48, 2.15]} />
          </mesh>
          <mesh position={[-0.055, 1.24, 0]} material={assets.mats.litWinGlassMat}>
            <boxGeometry args={[0.04, 2.26, 1.88]} />
          </mesh>
          <mesh position={[-0.08, 1.24, -0.35]} material={assets.mats.anthraciteMat}>
            <boxGeometry args={[0.03, 2.28, 0.06]} />
          </mesh>
          <mesh position={[-0.68, 2.58, 0]} material={assets.mats.anthraciteMat}>
            <boxGeometry args={[1.36, 0.12, 2.75]} />
          </mesh>
          <mesh position={[-0.68, 2.51, 0]} material={assets.mats.entranceLedMat}>
            <boxGeometry args={[0.18, 0.02, 2.1]} />
          </mesh>
          {ep.hasPlaque && (
            <mesh position={[-0.04, 2.18, 1.48]} rotation={[0, -Math.PI / 2, 0]} material={assets.mats.housePlaqueMat}>
              <planeGeometry args={[0.44, 0.44]} />
            </mesh>
          )}
          <mesh position={[-0.03, 1.38, 1.28]} material={assets.mats.ventMat}>
            <boxGeometry args={[0.05, 0.28, 0.14]} />
          </mesh>
        </group>
      ))}

      {/* E1 Main Body Roof Parapet & Dark Anthracite Coping */}
      <mesh position={[FACADE_X + 0.25, 3.19, mainCenterZ]} material={assets.mats.parapetWhiteMat}>
        <boxGeometry args={[0.5, 0.56, mainLenZ]} />
      </mesh>
      <mesh position={[FACADE_X + 0.23, 3.49, mainCenterZ]} material={assets.mats.anthraciteMat}>
        <boxGeometry args={[0.58, 0.065, mainLenZ + 0.1]} />
      </mesh>
      <mesh
        position={[FACADE_X + 0.5 + (mainDepthX - 0.5) / 2, 3.19, E1_SOUTH_Z - 0.25]}
        material={assets.mats.parapetWhiteMat}
      >
        <boxGeometry args={[mainDepthX - 0.5, 0.56, 0.5]} />
      </mesh>
      <mesh
        position={[FACADE_X + 0.52 + (mainDepthX - 0.52) / 2, 3.49, E1_SOUTH_Z - 0.25]}
        material={assets.mats.anthraciteMat}
      >
        <boxGeometry args={[mainDepthX - 0.42, 0.065, 0.58]} />
      </mesh>
      <mesh position={[FACADE_X + mainDepthX / 2, 3.04, mainCenterZ]} material={assets.mats.roofMembraneMat}>
        <boxGeometry args={[mainDepthX - 0.5, 0.1, mainLenZ - 0.5]} />
      </mesh>

      {/* Rainwater Downspouts along E1 Bay Breaks & Corners */}
      {[
        { x: FACADE_X - 0.065, z: -25.5 },
        { x: FACADE_X - 0.065, z: -12.0 },
        { x: FACADE_X - 0.065, z: 10.2 },
        { x: FACADE_X - 0.065, z: E1_SOUTH_Z - 0.18 },
        { x: STEP_FACADE_X - 0.065, z: -30.7 },
        { x: STEP_FACADE_X - 0.065, z: E1_NORTH_Z + 0.2 },
      ].map((d, idx) => (
        <mesh key={`downspout-${idx}`} position={[d.x, -4.3, d.z]} material={assets.mats.anthraciteMat}>
          <cylinderGeometry args={[0.055, 0.055, 14.9, 8]} />
        </mesh>
      ))}

      {/* Subtle Lived-In Outdoor Bistro Sets & Planters on 3 Neighbor Balconies */}
      {livedInBalconies.map((lb, idx) => (
        <group key={`balc-decor-${idx}`} position={[0.78, lb.y - 0.05, lb.z]}>
          <mesh position={[0, 0.72, 0.55]} material={assets.mats.oakFurnitureMat}>
            <cylinderGeometry args={[0.3, 0.3, 0.035, 12]} />
          </mesh>
          <mesh position={[0, 0.36, 0.55]} material={assets.mats.anthraciteMat}>
            <cylinderGeometry args={[0.03, 0.03, 0.72, 8]} />
          </mesh>
          {[0.05, 1.05].map((cz, ci) => (
            <group key={ci} position={[0.08, 0, cz]}>
              <mesh position={[0, 0.44, 0]} material={assets.mats.oakFurnitureMat}>
                <boxGeometry args={[0.42, 0.04, 0.42]} />
              </mesh>
              <mesh position={[0, 0.22, 0]} material={assets.mats.anthraciteMat}>
                <boxGeometry args={[0.38, 0.44, 0.04]} />
              </mesh>
            </group>
          ))}
          <mesh position={[-0.22, 0.24, -1.15]} material={assets.mats.potMat}>
            <cylinderGeometry args={[0.2, 0.15, 0.48, 10]} />
          </mesh>
          <mesh position={[-0.22, 0.64, -1.15]} material={assets.mats.plantMat}>
            <icosahedronGeometry args={[0.32, 1]} />
          </mesh>
        </group>
      ))}

      {/* Instanced Lower & Neighboring Balconies + Windows + 1st-Floor White Trims + Vents */}
      <instancedMesh
        ref={slabInstRef}
        args={[assets.geos.unitBox, assets.mats.concreteSlabMat, balconies.length * 2]}
        receiveShadow
      />
      <instancedMesh
        ref={soffitInstRef}
        args={[assets.geos.unitBox, assets.mats.canopySoffitMat, balconies.length * 2]}
      />
      <instancedMesh
        ref={finInstRef}
        args={[assets.geos.unitBox, assets.mats.graphiteMat, balconies.length]}
        receiveShadow
      />
      <instancedMesh
        ref={sconceInstRef}
        args={[assets.geos.unitBox, assets.mats.anthraciteMat, balconies.length]}
      />
      <instancedMesh
        ref={railBarInstRef}
        args={[assets.geos.unitBox, assets.mats.anthraciteMat, balconies.length * 4]}
      />
      <instancedMesh
        ref={orangeRailInstRef}
        args={[assets.geos.unitBox, assets.mats.orangeRailMat, balconies.length * 3]}
      />
      <instancedMesh
        ref={picketInstRef}
        args={[assets.geos.unitBox, assets.mats.anthraciteMat, picketSpecs.length]}
      />
      <instancedMesh
        ref={groundTrimInstRef}
        args={[assets.geos.unitBox, assets.mats.whiteTrimMat, facadeWindows.length]}
      />
      <instancedMesh
        ref={winFrameInstRef}
        args={[assets.geos.unitBox, assets.mats.anthraciteMat, facadeWindows.length]}
      />
      <instancedMesh
        ref={winMullionInstRef}
        args={[assets.geos.unitBox, assets.mats.anthraciteMat, facadeWindows.length]}
      />
      <instancedMesh
        ref={winSillInstRef}
        args={[assets.geos.unitBox, assets.mats.sillMetalMat, facadeWindows.length]}
      />
      <instancedMesh
        ref={winGlassInstRef}
        args={[assets.geos.unitBox, assets.mats.winGlassMat, facadeWindows.length]}
      />
      <instancedMesh
        ref={winLitGlassInstRef}
        args={[assets.geos.unitBox, assets.mats.litWinGlassMat, facadeWindows.length]}
      />
      <instancedMesh
        ref={ventGrilleInstRef}
        args={[assets.geos.unitBox, assets.mats.ventMat, ventPositions.length]}
      />

      {/* ==================================================================== */}
      {/* 2. EXACT 1:1 MASTER-PLANNED URBAN FABRIC, POND G & NEIGHBORHOOD      */}
      {/* ==================================================================== */}
      <ExteriorStreetAndParking3D isDusk={isDusk} />
      <ExteriorTreesAndShrubs3D />
      <ExteriorNeighborhood3D isDusk={isDusk} />
    </group>
  );
});

export default ExteriorContext3D;
