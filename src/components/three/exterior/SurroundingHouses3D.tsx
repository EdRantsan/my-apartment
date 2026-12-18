import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { createRoofSlopeGeo, createWorldBoxGeo } from './exteriorGeoUtils';
import { GROUND_Y } from './siteLayout';

export interface LocalGabledHouseSpec {
  id: string;
  x: number;
  z: number;
  widthX: number;
  lengthZ: number;
  wallH: number;
  roofH: number;
  yaw: number;
  wallPalette: 'ochre' | 'sage' | 'cream' | 'terracotta';
  roofVariant: 'terracotta' | 'slate';
  hasDormer: boolean;
  hasFence: boolean;
  hasGardenShed: boolean;
  litAtDusk: boolean;
}

/**
 * Low-rise 1-story buildings north of Quarter A's perimeter road plus distant
 * gabled neighborhood houses (strictly clear of Quarter A and perimeter roads).
 */
export const SURROUNDING_HOUSES: LocalGabledHouseSpec[] = [
  // 1. 1-story buildings across Building A's NW perimeter road (Z = -48.6..-24.9 m)
  {
    id: 'nw-1story-near',
    x: -33.2,
    z: -45.85,
    widthX: 11.2,
    lengthZ: 4.9,
    wallH: 3.5,
    roofH: 1.9,
    yaw: Math.PI / 2,
    wallPalette: 'cream',
    roofVariant: 'slate',
    hasDormer: false,
    hasFence: true,
    hasGardenShed: false,
    litAtDusk: true,
  },
  {
    id: 'nw-1story-mid',
    x: -50.65,
    z: -39.5,
    widthX: 24.3,
    lengthZ: 18.2,
    wallH: 4.0,
    roofH: 2.5,
    yaw: Math.PI / 2,
    wallPalette: 'sage',
    roofVariant: 'slate',
    hasDormer: false,
    hasFence: true,
    hasGardenShed: false,
    litAtDusk: false,
  },
  {
    id: 'nw-1story-west',
    x: -83.5,
    z: -40.2,
    widthX: 23.4,
    lengthZ: 42.2,
    wallH: 4.2,
    roofH: 2.6,
    yaw: Math.PI / 2,
    wallPalette: 'cream',
    roofVariant: 'terracotta',
    hasDormer: false,
    hasFence: false,
    hasGardenShed: false,
    litAtDusk: false,
  },

  // 2. Pre-war wooden gabled houses far NW along the main street
  {
    id: 'north-wood-1',
    x: -29.3,
    z: -102.8,
    widthX: 9.9,
    lengthZ: 16.8,
    wallH: 8.6,
    roofH: 3.2,
    yaw: 0.02,
    wallPalette: 'ochre',
    roofVariant: 'terracotta',
    hasDormer: true,
    hasFence: false,
    hasGardenShed: false,
    litAtDusk: true,
  },
  {
    id: 'north-wood-2',
    x: -30.1,
    z: -115.9,
    widthX: 11.8,
    lengthZ: 9.9,
    wallH: 5.8,
    roofH: 2.8,
    yaw: 0.0,
    wallPalette: 'cream',
    roofVariant: 'slate',
    hasDormer: false,
    hasFence: false,
    hasGardenShed: false,
    litAtDusk: true,
  },

  // 3. Distant West horizon behind Building A & Pond G
  {
    id: 'west-bg-1',
    x: -114.0,
    z: -12.0,
    widthX: 10.2,
    lengthZ: 15.6,
    wallH: 6.4,
    roofH: 3.4,
    yaw: 0.01,
    wallPalette: 'ochre',
    roofVariant: 'terracotta',
    hasDormer: false,
    hasFence: false,
    hasGardenShed: false,
    litAtDusk: true,
  },
  {
    id: 'west-bg-2',
    x: -118.0,
    z: 24.0,
    widthX: 10.0,
    lengthZ: 15.0,
    wallH: 6.4,
    roofH: 3.3,
    yaw: -0.02,
    wallPalette: 'cream',
    roofVariant: 'slate',
    hasDormer: false,
    hasFence: false,
    hasGardenShed: false,
    litAtDusk: false,
  },
  {
    id: 'west-bg-3',
    x: -116.0,
    z: 62.0,
    widthX: 10.4,
    lengthZ: 15.4,
    wallH: 6.4,
    roofH: 3.4,
    yaw: Math.PI / 2,
    wallPalette: 'sage',
    roofVariant: 'slate',
    hasDormer: false,
    hasFence: false,
    hasGardenShed: false,
    litAtDusk: true,
  },

  // 4. Far South horizon across the south boulevard
  {
    id: 'south-bg-1',
    x: -44.0,
    z: 198.0,
    widthX: 10.5,
    lengthZ: 15.5,
    wallH: 6.2,
    roofH: 3.2,
    yaw: Math.PI / 2,
    wallPalette: 'ochre',
    roofVariant: 'terracotta',
    hasDormer: false,
    hasFence: false,
    hasGardenShed: false,
    litAtDusk: true,
  },
  {
    id: 'south-bg-2',
    x: 16.0,
    z: 199.0,
    widthX: 10.2,
    lengthZ: 15.0,
    wallH: 6.2,
    roofH: 3.2,
    yaw: Math.PI / 2,
    wallPalette: 'cream',
    roofVariant: 'slate',
    hasDormer: false,
    hasFence: false,
    hasGardenShed: false,
    litAtDusk: false,
  },
];

const GabledHouseShell3D = React.memo(function GabledHouseShell3D({
  spec,
  wallMat,
  roofMat,
}: {
  spec: LocalGabledHouseSpec;
  wallMat: THREE.Material;
  roofMat: THREE.Material;
}) {
  const { widthX: W, lengthZ: L, wallH, roofH } = spec;
  const plinthH = 0.55;
  const bodyH = wallH - plinthH;
  const overhangX = 0.5;
  const overhangZ = 0.5;
  const halfSpan = W / 2 + overhangX;
  const slopeLen = Math.hypot(halfSpan, roofH);
  const slopeAngle = Math.atan2(roofH, halfSpan);

  const geos = useMemo(() => {
    const bodyGeo = createWorldBoxGeo(W, bodyH, L, 3.2, 2.6);

    const shape = new THREE.Shape();
    shape.moveTo(-W / 2, 0);
    shape.lineTo(W / 2, 0);
    shape.lineTo(0, roofH);
    shape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false });
    gableGeo.translate(0, 0, -L / 2);
    const uv = gableGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (uv.getX(i) + W / 2) / 3.2, uv.getY(i) / 2.6);
    }
    uv.needsUpdate = true;
    gableGeo.computeVertexNormals();

    const roofSlopeGeo = createRoofSlopeGeo(slopeLen + 0.14, 0.18, L + overhangZ * 2, 2.8, 2.4);
    const ridgeGeo = createRoofSlopeGeo(0.34, 0.18, L + overhangZ * 2 + 0.06, 2.8, 2.4);
    const dormerWallGeo = spec.hasDormer ? createWorldBoxGeo(2.0, 1.55, 2.3, 3.2, 2.6) : null;
    const dormerRoofGeo = spec.hasDormer ? createRoofSlopeGeo(2.3, 0.14, 2.6, 2.4, 2.2) : null;

    return { bodyGeo, gableGeo, roofSlopeGeo, ridgeGeo, dormerWallGeo, dormerRoofGeo };
  }, [W, L, bodyH, roofH, slopeLen, overhangZ, spec.hasDormer]);

  useEffect(() => {
    return () => {
      geos.bodyGeo.dispose();
      geos.gableGeo.dispose();
      geos.roofSlopeGeo.dispose();
      geos.ridgeGeo.dispose();
      geos.dormerWallGeo?.dispose();
      geos.dormerRoofGeo?.dispose();
    };
  }, [geos]);

  return (
    <group position={[spec.x, GROUND_Y, spec.z]} rotation={[0, spec.yaw, 0]}>
      <mesh position={[0, plinthH + bodyH / 2, 0]} geometry={geos.bodyGeo} material={wallMat} />
      <mesh position={[0, wallH, 0]} geometry={geos.gableGeo} material={wallMat} />
      <mesh
        position={[halfSpan / 2, wallH + roofH / 2, 0]}
        rotation={[0, 0, -slopeAngle]}
        geometry={geos.roofSlopeGeo}
        material={roofMat}
      />
      <mesh
        position={[-halfSpan / 2, wallH + roofH / 2, 0]}
        rotation={[0, 0, slopeAngle]}
        geometry={geos.roofSlopeGeo}
        material={roofMat}
      />
      <mesh position={[0, wallH + roofH + 0.07, 0]} geometry={geos.ridgeGeo} material={roofMat} />
      {spec.hasDormer && geos.dormerWallGeo && geos.dormerRoofGeo && (
        <group position={[W * 0.22, wallH + roofH * 0.42, 0]}>
          <mesh geometry={geos.dormerWallGeo} material={wallMat} />
          <mesh position={[0.1, 0.84, 0]} rotation={[0, 0, -0.14]} geometry={geos.dormerRoofGeo} material={roofMat} />
        </group>
      )}
    </group>
  );
});

export interface SurroundingHousesMats {
  ochreMat: THREE.Material;
  sageMat: THREE.Material;
  creamMat: THREE.Material;
  terracottaMat: THREE.Material;
  roofTileMat: THREE.Material;
  roofSlateMat: THREE.Material;
  stonePlinthMat: THREE.Material;
  trimWhiteMat: THREE.Material;
  glassMat: THREE.Material;
  litGlassMat: THREE.Material;
  chimneyBrickMat: THREE.Material;
  fenceWoodMat: THREE.Material;
  gravelPathMat: THREE.Material;
}

export const SurroundingHouses3D = React.memo(function SurroundingHouses3D({
  unitBox,
  mats,
}: {
  unitBox: THREE.BufferGeometry;
  mats: SurroundingHousesMats;
}) {
  const agPlinthRef = useRef<THREE.InstancedMesh>(null);
  const agTrimRef = useRef<THREE.InstancedMesh>(null);
  const agGlassRef = useRef<THREE.InstancedMesh>(null);
  const agLitGlassRef = useRef<THREE.InstancedMesh>(null);
  const agChimneyRef = useRef<THREE.InstancedMesh>(null);
  const agFenceRef = useRef<THREE.InstancedMesh>(null);
  const agPathRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    if (
      !agPlinthRef.current ||
      !agTrimRef.current ||
      !agGlassRef.current ||
      !agLitGlassRef.current ||
      !agChimneyRef.current ||
      !agFenceRef.current ||
      !agPathRef.current
    ) {
      return;
    }

    const dummy = new THREE.Object3D();
    const houseMat4 = new THREE.Matrix4();
    const localObj = new THREE.Object3D();
    const worldMat4 = new THREE.Matrix4();

    let pIdx = 0;
    let tIdx = 0;
    let gIdx = 0;
    let lIdx = 0;
    let cIdx = 0;
    let fIdx = 0;
    let pathIdx = 0;

    const emit = (
      ref: THREE.InstancedMesh,
      idx: number,
      lx: number,
      ly: number,
      lz: number,
      sx: number,
      sy: number,
      sz: number,
    ) => {
      localObj.position.set(lx, ly, lz);
      localObj.rotation.set(0, 0, 0);
      localObj.scale.set(sx, sy, sz);
      localObj.updateMatrix();
      worldMat4.multiplyMatrices(houseMat4, localObj.matrix);
      ref.setMatrixAt(idx, worldMat4);
    };

    for (const h of SURROUNDING_HOUSES) {
      dummy.position.set(h.x, GROUND_Y, h.z);
      dummy.rotation.set(0, h.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      houseMat4.copy(dummy.matrix);

      const { widthX: W, lengthZ: L, wallH, roofH } = h;
      const plinthH = 0.55;
      const bodyH = wallH - plinthH;

      emit(agPlinthRef.current, pIdx++, 0, plinthH / 2, 0, W + 0.14, plinthH, L + 0.14);

      for (const [cx, cz] of [
        [-W / 2, -L / 2],
        [W / 2, -L / 2],
        [-W / 2, L / 2],
        [W / 2, L / 2],
      ]) {
        emit(agTrimRef.current, tIdx++, cx, plinthH + bodyH / 2, cz, 0.22, bodyH + 0.04, 0.22);
      }

      emit(agChimneyRef.current, cIdx++, -W * 0.15, wallH + roofH * 0.8 + 0.5, -L * 0.15, 0.65, 1.6, 0.65);

      const stories = Math.max(1, Math.round(wallH / 3.2));
      const winCols = Math.max(2, Math.min(6, Math.round(L / 4.2)));
      const span = Math.max(1.5, L - 2.6);
      for (const side of [-1, 1] as const) {
        for (let fi = 0; fi < stories; fi++) {
          const wy = plinthH + fi * 3.1 + 1.45;
          if (wy > wallH - 0.6) continue;
          for (let ci = 0; ci < winCols; ci++) {
            const wz = -span / 2 + (span * ci) / Math.max(1, winCols - 1);
            const wx = side * (W / 2 + 0.02);
            emit(agTrimRef.current, tIdx++, wx, wy, wz, 0.09, 1.42, 1.15);
            if (h.litAtDusk && (fi + ci + (side > 0 ? 0 : 1)) % 2 === 0) {
              emit(agLitGlassRef.current, lIdx++, wx + side * 0.04, wy, wz, 0.03, 1.2, 0.94);
            } else {
              emit(agGlassRef.current, gIdx++, wx + side * 0.04, wy, wz, 0.03, 1.2, 0.94);
            }
          }
        }
      }

      if (W >= 11 && L >= 10) {
        const endCols = Math.min(4, Math.max(2, Math.round(W / 6.5)));
        const endSpan = Math.max(2.0, W - 4.0);
        for (let ci = 0; ci < endCols; ci++) {
          const ex = -endSpan / 2 + (endSpan * ci) / Math.max(1, endCols - 1);
          const ez = L / 2 + 0.02;
          const wy = plinthH + 1.45;
          emit(agTrimRef.current, tIdx++, ex, wy, ez, 1.25, 1.42, 0.09);
          emit(agGlassRef.current, gIdx++, ex, wy, ez + 0.04, 1.02, 1.2, 0.03);
        }
      }

      if (h.hasFence) {
        const fx = W / 2 + 2.8;
        emit(agFenceRef.current, fIdx++, fx, 0.68, 0, 0.09, 1.32, L + 1.8);
        emit(agPathRef.current, pathIdx++, W / 2 + 1.4, 0.022, 0, 2.8, 0.035, 1.3);
      }
    }

    const fin = (ref: React.RefObject<THREE.InstancedMesh | null>, c: number) => {
      if (!ref.current) return;
      ref.current.count = c;
      ref.current.instanceMatrix.needsUpdate = true;
      ref.current.computeBoundingSphere();
    };
    fin(agPlinthRef, pIdx);
    fin(agTrimRef, tIdx);
    fin(agGlassRef, gIdx);
    fin(agLitGlassRef, lIdx);
    fin(agChimneyRef, cIdx);
    fin(agFenceRef, fIdx);
    fin(agPathRef, pathIdx);
  }, []);

  const wallMatFor = (p: LocalGabledHouseSpec['wallPalette']) =>
    p === 'ochre'
      ? mats.ochreMat
      : p === 'sage'
        ? mats.sageMat
        : p === 'cream'
          ? mats.creamMat
          : mats.terracottaMat;

  return (
    <group name="surrounding-gabled-houses">
      {SURROUNDING_HOUSES.map((house) => (
        <GabledHouseShell3D
          key={house.id}
          spec={house}
          wallMat={wallMatFor(house.wallPalette)}
          roofMat={house.roofVariant === 'terracotta' ? mats.roofTileMat : mats.roofSlateMat}
        />
      ))}
      <instancedMesh ref={agPlinthRef} args={[unitBox, mats.stonePlinthMat, 64]} />
      <instancedMesh ref={agTrimRef} args={[unitBox, mats.trimWhiteMat, 720]} />
      <instancedMesh ref={agGlassRef} args={[unitBox, mats.glassMat, 420]} />
      <instancedMesh ref={agLitGlassRef} args={[unitBox, mats.litGlassMat, 300]} />
      <instancedMesh ref={agChimneyRef} args={[unitBox, mats.chimneyBrickMat, 24]} />
      <instancedMesh ref={agFenceRef} args={[unitBox, mats.fenceWoodMat, 32]} />
      <instancedMesh ref={agPathRef} args={[unitBox, mats.gravelPathMat, 16]} />
    </group>
  );
});
