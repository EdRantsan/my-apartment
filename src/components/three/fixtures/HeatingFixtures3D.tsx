import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { RoundedBox } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';

const RUNG_FRACTIONS = [
  0.08, 0.135, 0.19, 0.245, 0.3,
  0.44, 0.495, 0.55, 0.605,
  0.75, 0.805, 0.86, 0.915,
] as const;

export const ZehnderTowelWarmer3D = React.memo(function ZehnderTowelWarmer3D({
  cx,
  elev,
  cz,
  w,
  h,
  chromeMat,
  brushedSilverMat,
  onClick,
}: {
  cx: number;
  elev: number;
  cz: number;
  w: number;
  h: number;
  chromeMat: THREE.MeshStandardMaterial;
  brushedSilverMat: THREE.MeshStandardMaterial;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const rungsRef = useRef<THREE.InstancedMesh>(null);
  const bracketsRef = useRef<THREE.InstancedMesh>(null);

  const { rungGeo, bracketGeo } = useMemo(
    () => ({
      rungGeo: new THREE.CylinderGeometry(0.01, 0.01, w - 0.04, 16),
      bracketGeo: new THREE.CylinderGeometry(0.011, 0.011, 0.05, 12),
    }),
    [w],
  );

  useEffect(() => {
    return () => {
      rungGeo.dispose();
      bracketGeo.dispose();
    };
  }, [rungGeo, bracketGeo]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    if (rungsRef.current) {
      RUNG_FRACTIONS.forEach((frac, idx) => {
        dummy.position.set(0, frac * h, 0.022);
        dummy.rotation.set(0, 0, Math.PI / 2);
        dummy.updateMatrix();
        rungsRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      rungsRef.current.instanceMatrix.needsUpdate = true;
      rungsRef.current.computeBoundingSphere();
    }
    if (bracketsRef.current) {
      const coords: Array<[number, number]> = [
        [-w / 2 + 0.02, h * 0.14],
        [w / 2 - 0.02, h * 0.14],
        [-w / 2 + 0.02, h * 0.86],
        [w / 2 - 0.02, h * 0.86],
      ];
      coords.forEach(([bx, by], idx) => {
        dummy.position.set(bx, by, -0.015);
        dummy.rotation.set(Math.PI / 2, 0, 0);
        dummy.updateMatrix();
        bracketsRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      bracketsRef.current.instanceMatrix.needsUpdate = true;
      bracketsRef.current.computeBoundingSphere();
    }
  }, [w, h]);

  return (
    <group position={[cx, elev, cz]} onClick={onClick}>
      <mesh position={[-w / 2 + 0.02, h / 2, 0.01]} material={chromeMat} castShadow>
        <cylinderGeometry args={[0.016, 0.016, h, 20]} />
      </mesh>
      <mesh position={[w / 2 - 0.02, h / 2, 0.01]} material={chromeMat} castShadow>
        <cylinderGeometry args={[0.016, 0.016, h, 20]} />
      </mesh>
      <instancedMesh ref={bracketsRef} args={[bracketGeo, brushedSilverMat, 4]} />
      <mesh position={[w / 2 - 0.02, -0.035, 0.01]} material={brushedSilverMat}>
        <cylinderGeometry args={[0.018, 0.016, 0.065, 16]} />
      </mesh>
      <instancedMesh
        ref={rungsRef}
        args={[rungGeo, chromeMat, RUNG_FRACTIONS.length]}
        castShadow
      />
    </group>
  );
});

export const Radiator3D = React.memo(function Radiator3D({
  cx,
  elev,
  cz,
  w,
  h,
  d,
  isSelected,
  chromeMat,
  onClick,
}: {
  cx: number;
  elev: number;
  cz: number;
  w: number;
  h: number;
  d: number;
  isSelected: boolean;
  chromeMat: THREE.MeshStandardMaterial;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const highlightEmissive = isSelected ? '#D97706' : '#000000';
  const highlightIntensity = isSelected ? 0.2 : 0;

  return (
    <group position={[cx, elev, cz]} onClick={onClick}>
      <mesh position={[-w * 0.25, h * 0.5, -d * 0.35]}>
        <boxGeometry args={[w * 0.45, h * 0.7, 0.03]} />
        <meshStandardMaterial color="#D6D3CD" roughness={0.5} />
      </mesh>
      <mesh position={[-w * 0.25, h * 0.5, d * 0.35]}>
        <boxGeometry args={[w * 0.45, h * 0.7, 0.03]} />
        <meshStandardMaterial color="#D6D3CD" roughness={0.5} />
      </mesh>

      <RoundedBox
        args={[w * 0.74, h, d]}
        radius={0.012}
        smoothness={3}
        position={[w * 0.12, h / 2, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#FBFBF9"
          roughness={0.32}
          metalness={0.12}
          emissive={highlightEmissive}
          emissiveIntensity={highlightIntensity}
        />
      </RoundedBox>

      <mesh position={[w * 0.12, h + 0.002, 0]}>
        <boxGeometry args={[w * 0.68, 0.006, d * 0.96]} />
        <meshStandardMaterial color="#E5E4DF" roughness={0.5} />
      </mesh>

      {/* Thermostatic Regulator (10 cm long on SOUTH side) */}
      <group position={[w * 0.15, h - 0.055, d / 2]}>
        <mesh position={[0, 0, 0.018]} rotation={[Math.PI / 2, 0, 0]} material={chromeMat}>
          <cylinderGeometry args={[0.012, 0.012, 0.036, 12]} />
        </mesh>
        <mesh position={[0, 0, 0.066]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.022, 0.019, 0.068, 16]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, 0.098]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 0.006, 16]} />
          <meshStandardMaterial color="#D97706" roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
});
