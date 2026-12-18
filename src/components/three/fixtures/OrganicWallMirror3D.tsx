import React, { useEffect, useMemo } from 'react';
import { MeshReflectorMaterial } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Builds a slim, tall, softly undulating Scandinavian "pond" mirror contour (`36 × 56 cm`)
 * with gentle organic waves on both sides, a flat stable resting base (`y = 0`), and
 * exact uniform inward normal-offsetting so the 2.4 mm dark rim stays razor-consistent.
 */
function buildOrganicMirrorShapes(
  width: number,
  height: number,
  rimInset: number,
): { outerShape: THREE.Shape; innerShape: THREE.Shape } {
  // Normalized control points (x in [-0.5..+0.5], y in [0..1]) traced counter-clockwise:
  // gentle organic Scandi waves (~2x softer amplitude than serpentine ribbon)
  const normPts: Array<[number, number]> = [
    [-0.34, 0.0], // flat resting bottom-left
    [0.31, 0.0], // flat resting bottom-right
    [0.46, 0.12], // lower-right soft swell
    [0.35, 0.29], // gentle lower-right waist
    [0.49, 0.48], // soft mid-right wave
    [0.34, 0.69], // gentle upper-right waist
    [0.44, 0.85], // upper-right soft lobe
    [0.2, 0.96], // curving smoothly to crown
    [-0.08, 1.0], // soft asymmetric wave peak
    [-0.36, 0.91], // upper-left shoulder
    [-0.33, 0.74], // gentle upper-left indent
    [-0.49, 0.56], // soft mid-left swell
    [-0.35, 0.36], // gentle lower-left waist
    [-0.48, 0.17], // lower-left organic belly
  ];

  const vecs = normPts.map(([nx, ny]) => new THREE.Vector2(nx * width, ny * height));
  const spline = new THREE.SplineCurve([...vecs, vecs[0]]);
  const rawPts = spline.getPoints(144);
  const ring = rawPts.slice(0, -1).map((p) => new THREE.Vector2(p.x, p.y < 0.002 ? 0 : p.y));
  const count = ring.length;

  const outerShape = new THREE.Shape();
  ring.forEach((pt, idx) => {
    if (idx === 0) outerShape.moveTo(pt.x, pt.y);
    else outerShape.lineTo(pt.x, pt.y);
  });
  outerShape.closePath();

  // Compute exact inward normal offset for uniform 2.4 mm dark rim around all waves
  const innerShape = new THREE.Shape();
  for (let i = 0; i < count; i++) {
    const prev = ring[(i - 1 + count) % count];
    const curr = ring[i];
    const next = ring[(i + 1) % count];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    // CCW polygon -> inward normal is (-ty / len, +tx / len)
    const ix = curr.x - (ty / len) * rimInset;
    const iy = Math.max(rimInset, curr.y + (tx / len) * rimInset);
    if (i === 0) innerShape.moveTo(ix, iy);
    else innerShape.lineTo(ix, iy);
  }
  innerShape.closePath();

  return { outerShape, innerShape };
}

/**
 * Frameless organic wavy mirror (`36 × 56 cm`, 2.4 mm charcoal pencil-bevel rim, dark MDF
 * backing) leaning at ~4.8 deg against the south wall behind the stainless-steel mushroom lamp.
 * Uses `@react-three/drei` `<MeshReflectorMaterial>` for real live planar reflections of the
 * mushroom lamp, sofa, TV, and window in real-time 3D (`0%` idle GPU in `frameloop="demand"`),
 * and cleanly converts to a pure ray-traced physical mirror in `WebGPUPathTracer`.
 */
export const OrganicWallMirror3D = React.memo(function OrganicWallMirror3D({
  w,
  h,
  d,
  isSelected,
  onSelect,
}: {
  w: number;
  h: number;
  d: number;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const { gl, invalidate } = useThree();

  const { rimGeo, glassGeo, rimMat } = useMemo(() => {
    const { outerShape, innerShape } = buildOrganicMirrorShapes(w, h, 0.0024);

    // Outer slim dark rim + structural backing (5.5 mm deep)
    const outerExtrude = new THREE.ExtrudeGeometry(outerShape, {
      depth: 0.0055,
      bevelEnabled: true,
      bevelThickness: 0.0008,
      bevelSize: 0.0006,
      bevelSegments: 2,
      curveSegments: 1,
    });
    outerExtrude.computeVertexNormals();

    // Front silvered mirror glass sheet recessed neatly inside the 2.4 mm dark rim
    const glassPlane = new THREE.ShapeGeometry(innerShape, 1);
    glassPlane.computeVertexNormals();

    return {
      rimGeo: outerExtrude,
      glassGeo: glassPlane,
      rimMat: new THREE.MeshStandardMaterial({
        color: '#202328',
        roughness: 0.48,
        metalness: 0.28,
        envMapIntensity: 0.6,
      }),
    };
  }, [w, h]);

  useEffect(() => {
    return () => {
      rimGeo.dispose();
      glassGeo.dispose();
      rimMat.dispose();
    };
  }, [rimGeo, glassGeo, rimMat]);

  useEffect(() => {
    rimMat.emissive.set(isSelected ? '#D97706' : '#000000');
    rimMat.emissiveIntensity = isSelected ? 0.22 : 0;
    invalidate();
  }, [rimMat, isSelected, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  // Natural 4.8 deg backward lean against the south wall (+Z = +d/2) so top rear edge kisses wall
  // while leaving clean clearance behind the Ø18.5 cm steel mushroom lamp dome in front.
  const leanRad = 0.084;
  const zPivot = d / 2 - h * Math.sin(leanRad) - 0.006;

  return (
    <group onClick={onSelect}>
      <group position={[0, 0, zPivot]} rotation={[leanRad, 0, 0]}>
        {/* Rotate both backing & mirror glass together by PI around Y so +Z faces living room (-Z) */}
        <group rotation={[0, Math.PI, 0]}>
          {/* Slim dark backing & 2.4 mm perimeter edge (sits cleanly behind glass toward wall) */}
          <mesh position={[0, 0, -0.0055]} geometry={rimGeo} material={rimMat} castShadow receiveShadow />

          {/* Live planar reflective mirror glass facing living room (-Z) & steel mushroom lamp */}
          <mesh position={[0, 0, 0.0009]} geometry={glassGeo}>
            <MeshReflectorMaterial
              resolution={512}
              mirror={0.94}
              mixStrength={1.06}
              mixContrast={1.02}
              mixBlur={0}
              blur={[0, 0]}
              color="#DDE4EC"
              metalness={0.22}
              roughness={0.05}
              reflectorOffset={0.002}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
});
