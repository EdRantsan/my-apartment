import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { createWorldBoxGeo } from './exteriorGeoUtils';
import { GROUND_Y, K2_BRICK_H, K2_FLOOR_H } from './siteLayout';

export interface WingBalconySpec {
  x: number;
  z: number;
  /** Protrusion axis & sign: '+X' / '-X' / '-Z' / '+Z' */
  facing: '+X' | '-X' | '-Z' | '+Z';
  width: number;
  floorY: number;
  isTop: boolean;
  /** Facade bays alternate solid composite panels with vertical metal pickets */
  hasSolidPanel: boolean;
}

export interface WingWindowSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  facing: '+X' | '-X' | '-Z' | '+Z';
  isGround: boolean;
  lit: boolean;
}

export interface WingK2SharedMats {
  brickMat: THREE.Material;
  whitePrecastMat: THREE.Material;
  warmBeigeMat: THREE.Material;
  graphitePrecastMat: THREE.Material;
  parapetWhiteMat: THREE.Material;
  anthraciteMat: THREE.Material;
  galvanizedMat: THREE.Material;
  roofGravelMat: THREE.Material;
  glassMat: THREE.Material;
  litGlassMat: THREE.Material;
  entranceLedMat: THREE.Material;
  concreteSlabMat: THREE.Material;
  soffitMat: THREE.Material;
  compositePanelMat: THREE.Material;
  orangeRailMat: THREE.Material;
  trimWhiteMat: THREE.Material;
  ventMat: THREE.Material;
  solarMat: THREE.Material;
  plaqueMat?: THREE.Material;
}

export function countOpenBalconyRailParts(balconies: WingBalconySpec[], depth: number): number {
  let total = 0;
  for (const b of balconies) {
    if (b.hasSolidPanel) continue;
    const frontPickets = Math.max(4, Math.floor((b.width - 0.14) / 0.24) + 1);
    const sidePickets = Math.max(3, Math.floor((depth - 0.16) / 0.25) + 1);
    total += 4 + frontPickets + sidePickets;
  }
  return Math.max(1, total);
}

export function emitOpenBalconyRailings(
  dummy: THREE.Object3D,
  mesh: THREE.InstancedMesh,
  startIdx: number,
  b: WingBalconySpec,
  depth: number,
  alongX: boolean,
  sign: number,
  frontX: number,
  frontZ: number,
  sideX: number,
  sideZ: number,
): number {
  let idx = startIdx;
  dummy.rotation.set(0, 0, 0);

  // Top & bottom horizontal bars along front & open side
  for (const ry of [0.97, 0.09]) {
    const barH = ry > 0.5 ? 0.042 : 0.036;
    dummy.position.set(frontX, b.floorY + ry, frontZ);
    dummy.scale.set(alongX ? 0.036 : b.width, barH, alongX ? b.width : 0.036);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx++, dummy.matrix);

    dummy.position.set(sideX, b.floorY + ry, sideZ);
    dummy.scale.set(alongX ? depth - 0.04 : 0.036, barH, alongX ? 0.036 : depth - 0.04);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx++, dummy.matrix);
  }

  // Real vertical dark metal pickets along front span
  const frontPickets = Math.max(4, Math.floor((b.width - 0.14) / 0.24) + 1);
  const fSpan = b.width - 0.14;
  for (let i = 0; i < frontPickets; i++) {
    const u = -fSpan / 2 + (fSpan * i) / Math.max(1, frontPickets - 1);
    dummy.position.set(alongX ? frontX : b.x + u, b.floorY + 0.53, alongX ? b.z + u : frontZ);
    dummy.scale.set(0.026, 0.88, 0.026);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx++, dummy.matrix);
  }

  // Real vertical dark metal pickets along open side return
  const sidePickets = Math.max(3, Math.floor((depth - 0.16) / 0.25) + 1);
  const sSpan = depth - 0.16;
  for (let i = 0; i < sidePickets; i++) {
    const d = 0.08 + (sSpan * i) / Math.max(1, sidePickets - 1);
    dummy.position.set(alongX ? b.x + sign * d : sideX, b.floorY + 0.53, alongX ? sideZ : b.z + sign * d);
    dummy.scale.set(0.026, 0.88, 0.026);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx++, dummy.matrix);
  }

  return idx;
}

/**
 * Reusable 6-story K2 residential wing (~20.0 m height) rendered purely in local
 * coordinates inside a rotated group so walls, recessed stairwells, windows, entrance porches,
 * balconies (with alternating solid panels, vertical metal pickets & warm amber handrails),
 * and rooftop solar arrays rotate cleanly together.
 */
export const ResidentialWingK2_3D = React.memo(function ResidentialWingK2_3D({
  name,
  position,
  rotationY,
  mats,
  showWestBalconies = true,
  hasPenthouse = true,
}: {
  name: string;
  position: [number, number, number];
  rotationY: number;
  mats: WingK2SharedMats;
  showWestBalconies?: boolean;
  hasPenthouse?: boolean;
}) {
  const slabRef = useRef<THREE.InstancedMesh>(null);
  const soffitRef = useRef<THREE.InstancedMesh>(null);
  const finRef = useRef<THREE.InstancedMesh>(null);
  const railRef = useRef<THREE.InstancedMesh>(null);
  const panelRef = useRef<THREE.InstancedMesh>(null);
  const orangeRef = useRef<THREE.InstancedMesh>(null);
  const winFrameRef = useRef<THREE.InstancedMesh>(null);
  const winDetailRef = useRef<THREE.InstancedMesh>(null);
  const winGlassRef = useRef<THREE.InstancedMesh>(null);
  const winLitRef = useRef<THREE.InstancedMesh>(null);
  const groundTrimRef = useRef<THREE.InstancedMesh>(null);
  const solarRef = useRef<THREE.InstancedMesh>(null);

  const geos = useMemo(() => {
    const upperH = 5 * K2_FLOOR_H; // 15.75 m
    return {
      unitBox: new THREE.BoxGeometry(1, 1, 1),
      endBrick: createWorldBoxGeo(14.2, K2_BRICK_H, 7.5, 2.0, 1.8),
      endUpperAllTaupe: createWorldBoxGeo(14.2, upperH, 7.5, 6.4, 5.9),
      endUpperWhite: createWorldBoxGeo(14.2, 3 * K2_FLOOR_H, 7.5, 6.4, 5.9),
      endUpperTaupeTop: createWorldBoxGeo(14.2, 2 * K2_FLOOR_H, 7.5, 6.4, 5.9),
      stairBrick: createWorldBoxGeo(12.7, K2_BRICK_H, 5.2, 2.0, 1.8),
      stairUpper: createWorldBoxGeo(12.7, upperH, 5.2, 6.4, 5.9),
      midBrick: createWorldBoxGeo(14.5, K2_BRICK_H, 12.4, 2.0, 1.8),
      midWhite: createWorldBoxGeo(14.54, 3 * K2_FLOOR_H, 12.4, 6.4, 5.9),
      midTaupe: createWorldBoxGeo(14.54, 2 * K2_FLOOR_H, 12.4, 6.4, 5.9),
      penthouse: createWorldBoxGeo(4.0, 2.1, 5.8, 6.4, 5.9),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  const balconies = useMemo<WingBalconySpec[]>(() => {
    const list: WingBalconySpec[] = [];
    for (let fl = 1; fl <= 5; fl++) {
      const fy = GROUND_Y + K2_BRICK_H + (fl - 1) * K2_FLOOR_H;
      list.push({
        x: 0.4,
        z: -18.9,
        facing: '-Z',
        width: 4.8,
        floorY: fy,
        isTop: fl === 5,
        hasSolidPanel: fl % 2 === 1,
      });
      list.push({
        x: 0.4,
        z: 18.9,
        facing: '+Z',
        width: 4.8,
        floorY: fy,
        isTop: fl === 5,
        hasSolidPanel: fl % 2 === 1,
      });
      if (showWestBalconies) {
        for (const wz of [-14.8, -3.2, 3.2, 14.8]) {
          list.push({
            x: -7.1,
            z: wz,
            facing: '-X',
            width: 3.9,
            floorY: fy,
            isTop: fl === 5,
            hasSolidPanel: (fl + (wz > 0 ? 1 : 0)) % 2 === 0,
          });
        }
      }
    }
    return list;
  }, [showWestBalconies]);

  const windows = useMemo<WingWindowSpec[]>(() => {
    const list: WingWindowSpec[] = [];
    const eastCols: Array<{ x: number; z: number }> = [
      { x: 7.115, z: -16.8 },
      { x: 7.115, z: -13.4 },
      { x: 7.265, z: -4.2 },
      { x: 7.265, z: -1.4 },
      { x: 7.265, z: 1.4 },
      { x: 7.265, z: 4.2 },
      { x: 7.115, z: 13.4 },
      { x: 7.115, z: 16.8 },
    ];
    eastCols.forEach((c, ci) => {
      for (let fl = 0; fl <= 5; fl++) {
        const fy = fl === 0 ? GROUND_Y : GROUND_Y + K2_BRICK_H + (fl - 1) * K2_FLOOR_H;
        const h = fl === 0 ? 1.75 : 1.65;
        const sill = fl === 0 ? 0.65 : 0.82;
        list.push({
          x: c.x,
          y: fy + sill + h / 2,
          z: c.z,
          w: 1.72,
          h,
          facing: '+X',
          isGround: fl === 0,
          lit: (ci * 3 + fl * 2) % 5 === 0,
        });
      }
    });
    [-8.8, 8.8].forEach((sz, si) => {
      for (let fl = 1; fl <= 5; fl++) {
        const fy = GROUND_Y + K2_BRICK_H + (fl - 1) * K2_FLOOR_H;
        list.push({
          x: 5.665,
          y: fy + 0.6 + 2.0 / 2,
          z: sz,
          w: 1.5,
          h: 2.0,
          facing: '+X',
          isGround: false,
          lit: (si + fl) % 2 === 0,
        });
      }
    });
    // North gable windows (ground floor raised cleanly above DECK_TOP_Y +1.22 m & boxwood hedge)
    [-4.2, 0.4, 4.4].forEach((wx, xi) => {
      for (let fl = 0; fl <= 5; fl++) {
        const fy = fl === 0 ? GROUND_Y : GROUND_Y + K2_BRICK_H + (fl - 1) * K2_FLOOR_H;
        const isBalc = xi === 1 && fl > 0;
        const h = isBalc ? 2.2 : fl === 0 ? 1.48 : 1.65;
        const sill = isBalc ? 0.22 : fl === 0 ? 1.38 : 0.82;
        list.push({
          x: wx,
          y: fy + sill + h / 2,
          z: -18.915,
          w: isBalc ? 2.4 : 1.68,
          h,
          facing: '-Z',
          isGround: fl === 0,
          lit: (xi + fl) % 3 === 1,
        });
      }
    });
    return list;
  }, []);

  const railCap = useMemo(() => countOpenBalconyRailParts(balconies, 1.55), [balconies]);

  const solarPanels = useMemo(() => {
    const arr: Array<{ x: number; y: number; z: number }> = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 7; c++) {
        arr.push({ x: -3.6 + r * 3.5, y: 7.72, z: -13.5 + c * 4.5 });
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
      slabRef.current &&
      soffitRef.current &&
      finRef.current &&
      railRef.current &&
      panelRef.current &&
      orangeRef.current
    ) {
      let sIdx = 0;
      let sofIdx = 0;
      let fIdx = 0;
      let rIdx = 0;
      let pIdx = 0;
      let oIdx = 0;
      const depth = 1.55;

      for (const b of balconies) {
        dummy.rotation.set(0, 0, 0);
        const alongX = b.facing === '+X' || b.facing === '-X';
        const sign = b.facing === '+X' || b.facing === '+Z' ? 1 : -1;
        const cx = alongX ? b.x + sign * (depth / 2) : b.x;
        const cz = alongX ? b.z : b.z + sign * (depth / 2);
        const sx = alongX ? depth : b.width;
        const sz = alongX ? b.width : depth;

        dummy.position.set(cx, b.floorY - 0.13, cz);
        dummy.scale.set(sx, 0.16, sz);
        dummy.updateMatrix();
        slabRef.current.setMatrixAt(sIdx++, dummy.matrix);

        dummy.position.set(cx, b.floorY - 0.214, cz);
        dummy.scale.set(sx - 0.02, 0.01, sz - 0.02);
        dummy.updateMatrix();
        soffitRef.current.setMatrixAt(sofIdx++, dummy.matrix);

        if (b.isTop) {
          dummy.position.set(cx, b.floorY + 2.86, cz);
          dummy.scale.set(sx, 0.16, sz);
          dummy.updateMatrix();
          slabRef.current.setMatrixAt(sIdx++, dummy.matrix);

          dummy.position.set(cx, b.floorY + 2.778, cz);
          dummy.scale.set(sx - 0.02, 0.01, sz - 0.02);
          dummy.updateMatrix();
          soffitRef.current.setMatrixAt(sofIdx++, dummy.matrix);
        }

        dummy.position.set(
          alongX ? b.x + sign * 0.43 : b.x - b.width / 2 + 0.08,
          b.floorY + 1.38,
          alongX ? b.z - b.width / 2 + 0.08 : b.z + sign * 0.43,
        );
        dummy.scale.set(alongX ? 0.86 : 0.12, 2.84, alongX ? 0.12 : 0.86);
        dummy.updateMatrix();
        finRef.current.setMatrixAt(fIdx++, dummy.matrix);

        const frontX = alongX ? b.x + sign * (depth - 0.04) : b.x;
        const frontZ = alongX ? b.z : b.z + sign * (depth - 0.04);
        const sideX = alongX ? cx : b.x + b.width / 2 - 0.04;
        const sideZ = alongX ? b.z + b.width / 2 - 0.04 : cz;

        if (b.hasSolidPanel) {
          dummy.position.set(frontX, b.floorY + 0.5, frontZ);
          dummy.scale.set(alongX ? 0.045 : b.width, 0.98, alongX ? b.width : 0.045);
          dummy.updateMatrix();
          panelRef.current.setMatrixAt(pIdx++, dummy.matrix);

          dummy.position.set(sideX, b.floorY + 0.5, sideZ);
          dummy.scale.set(alongX ? depth - 0.04 : 0.045, 0.98, alongX ? 0.045 : depth - 0.04);
          dummy.updateMatrix();
          panelRef.current.setMatrixAt(pIdx++, dummy.matrix);
        } else {
          rIdx = emitOpenBalconyRailings(
            dummy,
            railRef.current,
            rIdx,
            b,
            depth,
            alongX,
            sign,
            frontX,
            frontZ,
            sideX,
            sideZ,
          );
        }

        dummy.position.set(frontX, b.floorY + 1.035, frontZ);
        dummy.scale.set(alongX ? 0.08 : b.width + 0.04, 0.042, alongX ? b.width + 0.04 : 0.08);
        dummy.updateMatrix();
        orangeRef.current.setMatrixAt(oIdx++, dummy.matrix);

        dummy.position.set(sideX, b.floorY + 1.035, sideZ);
        dummy.scale.set(alongX ? depth : 0.08, 0.042, alongX ? 0.08 : depth);
        dummy.updateMatrix();
        orangeRef.current.setMatrixAt(oIdx++, dummy.matrix);
      }

      fin(slabRef, sIdx);
      fin(soffitRef, sofIdx);
      fin(finRef, fIdx);
      fin(railRef, rIdx);
      fin(panelRef, pIdx);
      fin(orangeRef, oIdx);
    }

    if (
      winFrameRef.current &&
      winDetailRef.current &&
      winGlassRef.current &&
      winLitRef.current &&
      groundTrimRef.current
    ) {
      let gIdx = 0;
      let lIdx = 0;
      let gtIdx = 0;
      let dIdx = 0;
      windows.forEach((w, idx) => {
        dummy.rotation.set(0, 0, 0);
        const alongX = w.facing === '+X' || w.facing === '-X';
        const sign = w.facing === '+X' || w.facing === '+Z' ? 1 : -1;
        dummy.position.set(w.x, w.y, w.z);
        dummy.scale.set(alongX ? 0.08 : w.w, w.h, alongX ? w.w : 0.08);
        dummy.updateMatrix();
        winFrameRef.current!.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(alongX ? w.x + sign * 0.036 : w.x, w.y, alongX ? w.z : w.z + sign * 0.036);
        dummy.scale.set(alongX ? 0.024 : w.w - 0.16, w.h - 0.16, alongX ? w.w - 0.16 : 0.024);
        dummy.updateMatrix();
        if (w.lit) winLitRef.current!.setMatrixAt(lIdx++, dummy.matrix);
        else winGlassRef.current!.setMatrixAt(gIdx++, dummy.matrix);

        if (w.w >= 1.45) {
          const mOff = w.w >= 2.2 ? -w.w * 0.16 : 0;
          dummy.position.set(
            alongX ? w.x + sign * 0.044 : w.x + mOff,
            w.y,
            alongX ? w.z + mOff : w.z + sign * 0.044,
          );
          dummy.scale.set(alongX ? 0.036 : 0.048, w.h - 0.08, alongX ? 0.048 : 0.036);
          dummy.updateMatrix();
          winDetailRef.current!.setMatrixAt(dIdx++, dummy.matrix);
        }

        dummy.position.set(
          alongX ? w.x + sign * 0.058 : w.x,
          w.y - w.h / 2 - 0.02,
          alongX ? w.z : w.z + sign * 0.058,
        );
        dummy.scale.set(alongX ? 0.13 : w.w + 0.08, 0.042, alongX ? w.w + 0.08 : 0.13);
        dummy.updateMatrix();
        winDetailRef.current!.setMatrixAt(dIdx++, dummy.matrix);

        if (w.isGround) {
          dummy.position.set(alongX ? w.x - sign * 0.012 : w.x, w.y, alongX ? w.z : w.z - sign * 0.012);
          dummy.scale.set(alongX ? 0.045 : w.w + 0.13, w.h + 0.13, alongX ? w.w + 0.13 : 0.045);
          dummy.updateMatrix();
          groundTrimRef.current!.setMatrixAt(gtIdx++, dummy.matrix);
        }
      });
      fin(winFrameRef, windows.length);
      fin(winDetailRef, dIdx);
      fin(winGlassRef, gIdx);
      fin(winLitRef, lIdx);
      fin(groundTrimRef, gtIdx);
    }

    if (solarRef.current) {
      solarPanels.forEach((p, idx) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0.36);
        dummy.scale.set(1.75, 0.06, 2.8);
        dummy.updateMatrix();
        solarRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      fin(solarRef, solarPanels.length);
    }
  }, [balconies, windows, solarPanels]);

  const upperMidY = GROUND_Y + K2_BRICK_H + (5 * K2_FLOOR_H) / 2;
  const lower3MidY = GROUND_Y + K2_BRICK_H + (3 * K2_FLOOR_H) / 2;
  const top2MidY = GROUND_Y + K2_BRICK_H + 3 * K2_FLOOR_H + K2_FLOOR_H;

  return (
    <group name={name} position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, GROUND_Y + K2_BRICK_H / 2, -15.15]} geometry={geos.endBrick} material={mats.brickMat} />
      <mesh position={[0, upperMidY, -15.15]} geometry={geos.endUpperAllTaupe} material={mats.warmBeigeMat} />

      <mesh position={[0, GROUND_Y + K2_BRICK_H / 2, 15.15]} geometry={geos.endBrick} material={mats.brickMat} />
      <mesh position={[0, lower3MidY, 15.15]} geometry={geos.endUpperWhite} material={mats.whitePrecastMat} />
      <mesh position={[0, top2MidY, 15.15]} geometry={geos.endUpperTaupeTop} material={mats.warmBeigeMat} />

      {[-8.8, 8.8].map((sz, bi) => (
        <React.Fragment key={`st-${bi}`}>
          <mesh position={[-0.75, GROUND_Y + K2_BRICK_H / 2, sz]} geometry={geos.stairBrick} material={mats.brickMat} />
          <mesh position={[-0.75, upperMidY, sz]} geometry={geos.stairUpper} material={mats.graphitePrecastMat} />
          <group position={[5.6, GROUND_Y, sz]}>
            <mesh position={[0.02, 1.32, 0]} material={mats.anthraciteMat}>
              <boxGeometry args={[0.12, 2.64, 2.25]} />
            </mesh>
            <mesh position={[0.055, 1.32, 0]} material={mats.litGlassMat}>
              <boxGeometry args={[0.04, 2.38, 1.95]} />
            </mesh>
            <mesh position={[0.68, 2.74, 0]} material={mats.anthraciteMat}>
              <boxGeometry args={[1.36, 0.12, 2.85]} />
            </mesh>
            <mesh position={[0.68, 2.67, 0]} material={mats.entranceLedMat}>
              <boxGeometry args={[0.18, 0.02, 2.15]} />
            </mesh>
            {bi === 0 && mats.plaqueMat && (
              <mesh position={[0.04, 2.28, -1.55]} rotation={[0, Math.PI / 2, 0]} material={mats.plaqueMat}>
                <planeGeometry args={[0.44, 0.44]} />
              </mesh>
            )}
            <mesh position={[0.03, 1.44, -1.32]} material={mats.ventMat}>
              <boxGeometry args={[0.05, 0.28, 0.14]} />
            </mesh>
          </group>
        </React.Fragment>
      ))}

      <mesh position={[0, GROUND_Y + K2_BRICK_H / 2, 0]} geometry={geos.midBrick} material={mats.brickMat} />
      <mesh position={[0, lower3MidY, 0]} geometry={geos.midWhite} material={mats.whitePrecastMat} />
      <mesh position={[0, top2MidY, 0]} geometry={geos.midTaupe} material={mats.warmBeigeMat} />

      <mesh position={[0, 7.35, 0]} material={mats.roofGravelMat}>
        <boxGeometry args={[13.6, 0.14, 37.2]} />
      </mesh>
      <mesh position={[0, 7.625, 0]} material={mats.parapetWhiteMat}>
        <boxGeometry args={[14.2, 0.75, 37.8]} />
      </mesh>
      <mesh position={[0, 8.04, 0]} material={mats.anthraciteMat}>
        <boxGeometry args={[14.36, 0.08, 37.96]} />
      </mesh>

      {hasPenthouse && (
        <group>
          <mesh position={[-2.2, 8.75, 0]} geometry={geos.penthouse} material={mats.graphitePrecastMat} />
          <mesh position={[-2.2, 9.84, 0]} material={mats.anthraciteMat}>
            <boxGeometry args={[4.15, 0.08, 5.95]} />
          </mesh>
          {[-13.0, -4.5, 4.5, 13.0].map((vz, idx) => (
            <mesh key={`vc-${idx}`} position={[-4.6, 7.9, vz]} material={mats.galvanizedMat}>
              <cylinderGeometry args={[0.28, 0.32, 0.85, 10]} />
            </mesh>
          ))}
        </group>
      )}

      {[-18.7, -11.5, -6.2, 6.2, 11.5, 18.7].map((dz, di) => (
        <mesh key={`ds-${di}`} position={[Math.abs(dz) > 6.3 && Math.abs(dz) < 11.4 ? 5.66 : 7.16, -1.8, dz]} material={mats.anthraciteMat}>
          <cylinderGeometry args={[0.055, 0.055, 19.6, 8]} />
        </mesh>
      ))}

      <instancedMesh ref={slabRef} args={[geos.unitBox, mats.concreteSlabMat, balconies.length * 2]} />
      <instancedMesh ref={soffitRef} args={[geos.unitBox, mats.soffitMat, balconies.length * 2]} />
      <instancedMesh ref={finRef} args={[geos.unitBox, mats.graphitePrecastMat, balconies.length]} />
      <instancedMesh ref={railRef} args={[geos.unitBox, mats.anthraciteMat, railCap]} />
      <instancedMesh ref={panelRef} args={[geos.unitBox, mats.compositePanelMat, balconies.length * 2]} />
      <instancedMesh ref={orangeRef} args={[geos.unitBox, mats.orangeRailMat, balconies.length * 2]} />
      <instancedMesh ref={groundTrimRef} args={[geos.unitBox, mats.trimWhiteMat, windows.length]} />
      <instancedMesh ref={winFrameRef} args={[geos.unitBox, mats.anthraciteMat, windows.length]} />
      <instancedMesh ref={winDetailRef} args={[geos.unitBox, mats.anthraciteMat, windows.length * 2]} />
      <instancedMesh ref={winGlassRef} args={[geos.unitBox, mats.glassMat, windows.length]} />
      <instancedMesh ref={winLitRef} args={[geos.unitBox, mats.litGlassMat, windows.length]} />
      <instancedMesh ref={solarRef} args={[geos.unitBox, mats.solarMat, solarPanels.length]} />
    </group>
  );
});
