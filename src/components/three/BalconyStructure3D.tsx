import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Point2D, WallSegment } from '../../types/floorplan';
import { CM_TO_M, getBounds2D, polygonToShape } from './sceneUtils';

const BALCONY_SLAB_POLYGON_CM: Point2D[] = [
  { x: 4.0, y: 301.2 },
  { x: 69.9, y: 301.2 },
  { x: 69.9, y: 309.1 },
  { x: 157.0, y: 309.1 },
  { x: 157.0, y: 657.1 },
  { x: 4.0, y: 657.1 },
];

interface BalconyPicketSpec {
  cx: number;
  cz: number;
  alongX: boolean;
}

function sampleLinearPickets(
  fixedCoord: number,
  startCoord: number,
  endCoord: number,
  count: number,
  alongX: boolean,
): BalconyPicketSpec[] {
  const result: BalconyPicketSpec[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const v = startCoord + (endCoord - startCoord) * t;
    result.push({
      cx: alongX ? v : fixedCoord,
      cz: alongX ? fixedCoord : v,
      alongX,
    });
  }
  return result;
}

const RAIL_RUNS = [
  { cx: 0.08, cz: 4.7915, w: 0.044, d: 3.479, bw: 0.03, bd: 3.479 },
  { cx: 0.825, cz: 6.531, w: 1.49, d: 0.044, bw: 1.49, bd: 0.03 },
  { cx: 0.3895, cz: 3.052, w: 0.619, d: 0.044, bw: 0.619, bd: 0.03 },
] as const;

const POSTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.08, 6.531, 0.046, 0.046],
  [0.08, 3.052, 0.046, 0.046],
  [1.548, 6.531, 0.044, 0.044],
  [0.699, 3.0995, 0.046, 0.098],
];

const ORANGE_COPING_RUNS = [
  { cx: 0.08, cz: 4.7915, w: 0.074, d: 3.553 },
  { cx: 0.8435, cz: 6.531, w: 1.453, d: 0.074 },
  { cx: 0.419, cz: 3.052, w: 0.604, d: 0.074 },
  { cx: 0.684, cz: 3.105, w: 0.074, d: 0.032 },
] as const;

/**
 * Architectural Balcony A1-6 structure:
 * - Full-height graphite privacy wing wall (`wall-balcony-top-jog`, #3F4349, up to 275 cm canopy)
 * - Perimeter dark anthracite vertical steel lamellas (#2B3036) rendered in ONE InstancedMesh draw call
 * - Continuous warm orange coping handrail (#E89B2D)
 * - Cantilevered concrete base slab (-21.2..-5.2 cm) + matching 1:1 upper concrete canopy (275..291 cm)
 */
export const BalconyStructure3D = React.memo(function BalconyStructure3D({
  maxWallHeightCm,
  wallMat,
  balconyFinWall,
}: {
  maxWallHeightCm: number;
  wallMat: THREE.MeshStandardMaterial;
  balconyFinWall?: WallSegment;
}) {
  const picketsRef = useRef<THREE.InstancedMesh>(null);

  const {
    slabGeo,
    canopySoffitGeo,
    unitBoxGeo,
    baseConcreteMat,
    canopyConcreteMat,
    canopySoffitMat,
    graphiteMat,
    anthraciteMat,
    orangeMat,
  } = useMemo(() => {
    const slabShape = polygonToShape(BALCONY_SLAB_POLYGON_CM);
    return {
      slabGeo: new THREE.ExtrudeGeometry(slabShape, {
        depth: 0.16,
        bevelEnabled: false,
      }),
      canopySoffitGeo: new THREE.ExtrudeGeometry(slabShape, {
        depth: 0.005,
        bevelEnabled: false,
      }),
      unitBoxGeo: new THREE.BoxGeometry(1, 1, 1),
      baseConcreteMat: new THREE.MeshStandardMaterial({ color: '#C2BDB4', roughness: 0.86 }),
      canopyConcreteMat: new THREE.MeshStandardMaterial({ color: '#C6C1B8', roughness: 0.85 }),
      // Dark architectural grey underside of upper balcony canopy
      canopySoffitMat: new THREE.MeshStandardMaterial({ color: '#65696E', roughness: 0.84 }),
      graphiteMat: new THREE.MeshStandardMaterial({
        color: '#3F4349',
        roughness: 0.68,
        metalness: 0.14,
      }),
      anthraciteMat: new THREE.MeshStandardMaterial({
        color: '#2B3036',
        metalness: 0.72,
        roughness: 0.36,
      }),
      orangeMat: new THREE.MeshStandardMaterial({
        color: '#E89B2D',
        roughness: 0.42,
        metalness: 0.18,
      }),
    };
  }, []);

  useEffect(() => {
    return () => {
      slabGeo.dispose();
      canopySoffitGeo.dispose();
      unitBoxGeo.dispose();
      baseConcreteMat.dispose();
      canopyConcreteMat.dispose();
      canopySoffitMat.dispose();
      graphiteMat.dispose();
      anthraciteMat.dispose();
      orangeMat.dispose();
    };
  }, [
    slabGeo,
    canopySoffitGeo,
    unitBoxGeo,
    baseConcreteMat,
    canopyConcreteMat,
    canopySoffitMat,
    graphiteMat,
    anthraciteMat,
    orangeMat,
  ]);

  const pickets = useMemo(
    () => [
      ...sampleLinearPickets(0.08, 3.15, 6.43, 34, false),
      ...sampleLinearPickets(6.531, 0.18, 1.46, 14, true),
      ...sampleLinearPickets(3.052, 0.18, 0.62, 6, true),
    ],
    [],
  );

  // Pack all 54 metal lamellas into 1 InstancedMesh draw call
  useLayoutEffect(() => {
    const inst = picketsRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    pickets.forEach((p, idx) => {
      dummy.position.set(p.cx, 0.49, p.cz);
      dummy.scale.set(p.alongX ? 0.018 : 0.042, 1.03, p.alongX ? 0.042 : 0.018);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [pickets]);

  const finBounds = useMemo(() => {
    if (!balconyFinWall) {
      return { minX: 69.9, maxX: 157.0, minY: 309.1, maxY: 320.3, heightCm: 275 };
    }
    const b = getBounds2D(balconyFinWall.polygon);
    return { ...b, heightCm: balconyFinWall.heightCm };
  }, [balconyFinWall]);

  const fullHeight = maxWallHeightCm >= 260;
  const finTopCm = fullHeight ? finBounds.heightCm : Math.min(finBounds.heightCm, maxWallHeightCm);
  const finTopM = finTopCm * CM_TO_M;
  const finBottomM = -0.052;
  const finHeightM = Math.max(0.1, finTopM - finBottomM);
  const finW = (finBounds.maxX - finBounds.minX) * CM_TO_M;
  const finD = (finBounds.maxY - finBounds.minY) * CM_TO_M;
  const finCx = ((finBounds.minX + finBounds.maxX) / 2) * CM_TO_M;
  const finCz = ((finBounds.minY + finBounds.maxY) / 2) * CM_TO_M;

  return (
    <group>
      {/* 1. Cantilevered concrete base slab supporting balcony perimeter & deck (-21.2 .. -5.2 cm) */}
      <mesh
        geometry={slabGeo}
        material={baseConcreteMat}
        position={[0, -0.212, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        castShadow
        receiveShadow
      />

      {/* 2. Tall Graphite Architectural Wing Wall (wall-balcony-top-jog, #3F4349 up to 275 cm canopy) */}
      <mesh
        geometry={unitBoxGeo}
        material={graphiteMat}
        position={[finCx, finBottomM + finHeightM / 2, finCz]}
        scale={[finW, finHeightM, finD]}
        castShadow
        receiveShadow
      />

      {/* 3. Matte Dark Anthracite Metal Balustrade Frame, Posts & Instanced Vertical Lamellas */}
      {RAIL_RUNS.map((r, i) => (
        <group key={`bal-rail-${i}`}>
          <mesh
            geometry={unitBoxGeo}
            material={anthraciteMat}
            position={[r.cx, -0.025, r.cz]}
            scale={[r.bw, 0.024, r.bd]}
            receiveShadow
          />
          <mesh
            geometry={unitBoxGeo}
            material={anthraciteMat}
            position={[r.cx, 1.006, r.cz]}
            scale={[r.w, 0.032, r.d]}
            castShadow
            receiveShadow
          />
        </group>
      ))}

      {POSTS.map(([px, pz, pw, pd], i) => (
        <mesh
          key={`bal-post-${i}`}
          geometry={unitBoxGeo}
          material={anthraciteMat}
          position={[px, 0.485, pz]}
          scale={[pw, 1.074, pd]}
          castShadow
          receiveShadow
        />
      ))}

      <instancedMesh
        ref={picketsRef}
        args={[unitBoxGeo, anthraciteMat, pickets.length]}
        castShadow
        receiveShadow
      />

      {/* 4. Continuous Warm Orange Handrail Coping Cap (#E89B2D) */}
      {ORANGE_COPING_RUNS.map((c, i) => (
        <mesh
          key={`bal-orange-${i}`}
          geometry={unitBoxGeo}
          material={orangeMat}
          position={[c.cx, 1.0385, c.cz]}
          scale={[c.w, 0.033, c.d]}
          castShadow
          receiveShadow
        />
      ))}

      {/* 5. Upper Balcony Concrete Canopy Slab (1:1 identical footprint at Y = 275..291 cm) + Dark-Grey Soffit */}
      {fullHeight && (
        <group>
          <mesh
            geometry={slabGeo}
            material={canopyConcreteMat}
            position={[0, 2.75, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            castShadow
            receiveShadow
          />
          {/* Matte dark-grey canopy ceiling underside */}
          <mesh
            geometry={canopySoffitGeo}
            material={canopySoffitMat}
            position={[0, 2.747, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          />
          {/* Facade spandrel band closing 260..291 cm behind the balcony canopy */}
          <mesh
            geometry={unitBoxGeo}
            material={wallMat}
            position={[1.785, 2.755, 4.831]}
            scale={[0.43, 0.31, 3.48]}
            castShadow
            receiveShadow
          />
        </group>
      )}
    </group>
  );
});
