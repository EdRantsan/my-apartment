import React, { useEffect, useMemo } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { buildLoftedBufferGeometry } from './fixtureGeoUtils';

function sampleRoundedRectCCW(
  xMin: number,
  xMax: number,
  zMin: number,
  zMax: number,
  rBack: number,
  rFront: number,
  frontBowX = 0,
  cornerSegs = 8,
  frontSegs = 10,
): Array<{ x: number; z: number }> {
  const rb = Math.max(0.001, Math.min(rBack, (xMax - xMin) * 0.45, (zMax - zMin) * 0.45));
  const rf = Math.max(0.001, Math.min(rFront, (xMax - xMin) * 0.45, (zMax - zMin) * 0.45));
  const pts: Array<{ x: number; z: number }> = [];

  for (let i = 0; i < frontSegs; i++) {
    const t = i / frontSegs;
    const z = THREE.MathUtils.lerp(zMax - rf, zMin + rf, t);
    const normZ = z / Math.max(0.01, (zMax - zMin) / 2 - rf);
    const x = xMax + frontBowX * (1 - normZ * normZ);
    pts.push({ x, z });
  }
  for (let i = 0; i < cornerSegs; i++) {
    const a = (i / cornerSegs) * (Math.PI / 2);
    pts.push({ x: xMax - rf + rf * Math.cos(a), z: zMin + rf - rf * Math.sin(a) });
  }
  for (let i = 0; i < cornerSegs; i++) {
    const a = Math.PI / 2 + (i / cornerSegs) * (Math.PI / 2);
    pts.push({ x: xMin + rb + rb * Math.cos(a), z: zMin + rb - rb * Math.sin(a) });
  }
  for (let i = 0; i < cornerSegs; i++) {
    const a = Math.PI + (i / cornerSegs) * (Math.PI / 2);
    pts.push({ x: xMin + rb + rb * Math.cos(a), z: zMax - rb - rb * Math.sin(a) });
  }
  for (let i = 0; i <= cornerSegs; i++) {
    const a = (3 * Math.PI) / 2 + (i / cornerSegs) * (Math.PI / 2);
    pts.push({ x: xMax - rf + rf * Math.cos(a), z: zMax - rf - rf * Math.sin(a) });
  }

  return pts;
}

function createDuravitNo1SinkGeometries() {
  const outerRimPts = sampleRoundedRectCCW(-0.23, 0.23, -0.3, 0.3, 0.004, 0.028, 0.005);
  const outerRimShape = new THREE.Shape();
  outerRimPts.forEach((p, idx) => {
    if (idx === 0) outerRimShape.moveTo(p.x, -p.z);
    else outerRimShape.lineTo(p.x, -p.z);
  });
  outerRimShape.closePath();

  const innerCutPts = sampleRoundedRectCCW(-0.1, 0.205, -0.276, 0.276, 0.02, 0.026, 0.003);
  const innerCutPath = new THREE.Path();
  [...innerCutPts].reverse().forEach((p, idx) => {
    if (idx === 0) innerCutPath.moveTo(p.x, -p.z);
    else innerCutPath.lineTo(p.x, -p.z);
  });
  innerCutPath.closePath();
  outerRimShape.holes.push(innerCutPath);

  const rimDeckGeo = new THREE.ExtrudeGeometry(outerRimShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 3,
    curveSegments: 24,
  });

  const innerRings: Array<Array<{ x: number; y: number; z: number }>> = [];
  const innerSteps = 14;
  for (let i = 0; i <= innerSteps; i++) {
    const u = i / innerSteps;
    const dropFactor = Math.sin(u * (Math.PI / 2));
    const insetFactor = 1 - Math.cos(u * (Math.PI / 2));

    const y = THREE.MathUtils.lerp(-0.002, -0.125, dropFactor);
    const xMin = THREE.MathUtils.lerp(-0.1, -0.055, Math.pow(insetFactor, 1.3));
    const xMax = THREE.MathUtils.lerp(0.205, 0.022, Math.pow(insetFactor, 1.15));
    const zHalf = THREE.MathUtils.lerp(0.276, 0.042, Math.pow(insetFactor, 1.35));
    const rb = THREE.MathUtils.lerp(0.02, 0.036, insetFactor);
    const rf = THREE.MathUtils.lerp(0.026, 0.036, insetFactor);
    const bow = THREE.MathUtils.lerp(0.003, 0, insetFactor);

    const ring = sampleRoundedRectCCW(xMin, xMax, -zHalf, zHalf, rb, rf, bow);
    innerRings.push(ring.map((p) => ({ x: p.x, y, z: p.z })));
  }
  const innerBasinGeo = buildLoftedBufferGeometry(innerRings, true);

  const lastInner = innerRings[innerRings.length - 1];
  const drainCapShape = new THREE.Shape();
  lastInner.forEach((p, idx) => {
    if (idx === 0) drainCapShape.moveTo(p.x, -p.z);
    else drainCapShape.lineTo(p.x, -p.z);
  });
  drainCapShape.closePath();
  const innerDrainFloorGeo = new THREE.ShapeGeometry(drainCapShape, 16);

  const apronRings: Array<Array<{ x: number; y: number; z: number }>> = [];
  for (const [y, xMax, zHalf, rf, bow] of [
    [-0.012, 0.23, 0.3, 0.028, 0.005],
    [-0.042, 0.226, 0.295, 0.028, 0.004],
    [-0.072, 0.221, 0.289, 0.029, 0.003],
  ]) {
    const ring = sampleRoundedRectCCW(-0.23, xMax, -zHalf, zHalf, 0.004, rf, bow);
    apronRings.push(ring.map((p) => ({ x: p.x, y, z: p.z })));
  }
  const apronGeo = buildLoftedBufferGeometry(apronRings, false);

  const apronBottomShape = new THREE.Shape();
  apronRings[apronRings.length - 1].forEach((p, idx) => {
    if (idx === 0) apronBottomShape.moveTo(p.x, -p.z);
    else apronBottomShape.lineTo(p.x, -p.z);
  });
  apronBottomShape.closePath();
  const apronUnderCapGeo = new THREE.ShapeGeometry(apronBottomShape, 16);

  const bellyRings: Array<Array<{ x: number; y: number; z: number }>> = [];
  const bellySteps = 10;
  for (let i = 0; i <= bellySteps; i++) {
    const t = i / bellySteps;
    const y = THREE.MathUtils.lerp(-0.07, -0.165, t);
    const curve = Math.pow(t, 1.55);
    const xMin = THREE.MathUtils.lerp(-0.225, -0.16, curve);
    const xMax = THREE.MathUtils.lerp(0.195, 0.085, curve);
    const zHalf = THREE.MathUtils.lerp(0.2775, 0.145, curve);
    const rb = THREE.MathUtils.lerp(0.015, 0.045, curve);
    const rf = THREE.MathUtils.lerp(0.04, 0.075, curve);
    const ring = sampleRoundedRectCCW(xMin, xMax, -zHalf, zHalf, rb, rf, 0);
    bellyRings.push(ring.map((p) => ({ x: p.x, y, z: p.z })));
  }
  const bellyGeo = buildLoftedBufferGeometry(bellyRings, false);

  const bellyBottomShape = new THREE.Shape();
  bellyRings[bellyRings.length - 1].forEach((p, idx) => {
    if (idx === 0) bellyBottomShape.moveTo(p.x, -p.z);
    else bellyBottomShape.lineTo(p.x, -p.z);
  });
  bellyBottomShape.closePath();
  const bellyUnderCapGeo = new THREE.ShapeGeometry(bellyBottomShape, 16);

  return {
    rimDeckGeo,
    innerBasinGeo,
    innerDrainFloorGeo,
    apronGeo,
    apronUnderCapGeo,
    bellyGeo,
    bellyUnderCapGeo,
  };
}

function createGroheEurosmartMGeometries() {
  const spoutShape = new THREE.Shape();
  spoutShape.moveTo(-0.01, 0.095);
  spoutShape.lineTo(0.018, 0.095);
  spoutShape.quadraticCurveTo(0.026, 0.115, 0.048, 0.117);
  spoutShape.lineTo(0.132, 0.12);
  spoutShape.lineTo(0.149, 0.155);
  spoutShape.lineTo(-0.008, 0.145);
  spoutShape.closePath();

  const spoutGeo = new THREE.ExtrudeGeometry(spoutShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.004,
    bevelSegments: 4,
    curveSegments: 16,
  });
  spoutGeo.translate(0, 0, -0.011);

  const leverShape = new THREE.Shape();
  leverShape.moveTo(-0.016, 0.166);
  leverShape.lineTo(0.012, 0.166);
  leverShape.quadraticCurveTo(0.036, 0.186, 0.098, 0.186);
  leverShape.quadraticCurveTo(0.104, 0.188, 0.098, 0.193);
  leverShape.quadraticCurveTo(0.035, 0.197, -0.019, 0.182);
  leverShape.closePath();

  const leverGeo = new THREE.ExtrudeGeometry(leverShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.003,
    bevelSegments: 3,
    curveSegments: 16,
  });
  leverGeo.translate(0, 0, -0.012);

  return { spoutGeo, leverGeo };
}

export const VanityAndSink3D = React.memo(function VanityAndSink3D({
  cx,
  cz,
  elev,
  w,
  ceramicMat,
  ceramicDoubleMat,
  ceramicUnderMat,
  chromeMat,
  brushedSilverMat,
  onClick,
}: {
  cx: number;
  cz: number;
  elev: number;
  w: number;
  ceramicMat: THREE.MeshPhysicalMaterial;
  ceramicDoubleMat: THREE.MeshPhysicalMaterial;
  ceramicUnderMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  brushedSilverMat: THREE.MeshStandardMaterial;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const duravitSinkGeos = useMemo(() => createDuravitNo1SinkGeometries(), []);
  const groheMixerGeos = useMemo(() => createGroheEurosmartMGeometries(), []);

  useEffect(() => {
    return () => {
      Object.values(duravitSinkGeos).forEach((g) => g.dispose());
      groheMixerGeos.spoutGeo.dispose();
      groheMixerGeos.leverGeo.dispose();
    };
  }, [duravitSinkGeos, groheMixerGeos]);

  const topY = elev;
  const faucetX = -w / 2 + 0.065;
  const drainX = -w / 2 + 0.21;
  const wallDrainY = 0.59;

  return (
    <group position={[cx, 0, cz]} onClick={onClick}>
      {/* 1. Duravit No.1 Ceramic Washbasin (600x460 mm, top rim at 850 mm) */}
      <group position={[0, topY, 0]}>
        <mesh
          geometry={duravitSinkGeos.rimDeckGeo}
          material={ceramicMat}
          position={[0, -0.017, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={duravitSinkGeos.innerBasinGeo}
          material={ceramicDoubleMat}
          receiveShadow
        />
        <mesh
          geometry={duravitSinkGeos.innerDrainFloorGeo}
          material={ceramicDoubleMat}
          position={[0, -0.125, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        />
        <mesh
          geometry={duravitSinkGeos.apronGeo}
          material={ceramicDoubleMat}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={duravitSinkGeos.apronUnderCapGeo}
          material={ceramicUnderMat}
          position={[0, -0.072, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          receiveShadow
        />
        <mesh
          geometry={duravitSinkGeos.bellyGeo}
          material={ceramicDoubleMat}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={duravitSinkGeos.bellyUnderCapGeo}
          material={ceramicUnderMat}
          position={[0, -0.165, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <mesh position={[drainX, -0.17, 0]} material={ceramicMat}>
          <cylinderGeometry args={[0.038, 0.036, 0.012, 20]} />
        </mesh>

        {/* Rear Basin Circular Overflow Ring */}
        <group position={[-0.097, -0.038, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <mesh material={chromeMat}>
            <torusGeometry args={[0.011, 0.0022, 10, 20]} />
          </mesh>
          <mesh position={[0, -0.001, 0]}>
            <cylinderGeometry args={[0.0095, 0.0095, 0.004, 16]} />
            <meshStandardMaterial color="#1E293B" roughness={0.8} />
          </mesh>
        </group>

        {/* Click-Clack Chrome Drain Valve */}
        <group position={[drainX, -0.123, 0]}>
          <mesh material={chromeMat}>
            <cylinderGeometry args={[0.0315, 0.0315, 0.003, 24]} />
          </mesh>
          <mesh position={[0, 0.0022, 0]} material={chromeMat}>
            <cylinderGeometry args={[0.019, 0.019, 0.0035, 20]} />
          </mesh>
        </group>

        {/* Subtle Duravit Ceramic Logo Stamp */}
        <mesh position={[-0.108, 0.0022, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.008, 0.038]} />
          <meshStandardMaterial color="#1D4ED8" roughness={0.4} transparent opacity={0.45} />
        </mesh>

        {/* 2. GROHE Eurosmart Single-lever Basin Mixer M-Size (23923003) */}
        <group position={[faucetX, 0.001, 0]}>
          <mesh position={[0, 0.002, 0]} material={chromeMat}>
            <cylinderGeometry args={[0.025, 0.0265, 0.004, 24]} />
          </mesh>
          <mesh position={[0, 0.079, 0]} material={chromeMat} castShadow>
            <cylinderGeometry args={[0.023, 0.023, 0.154, 24]} />
          </mesh>
          <mesh position={[0, 0.157, 0]}>
            <cylinderGeometry args={[0.0218, 0.0222, 0.005, 20]} />
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.171, 0]} material={chromeMat}>
            <cylinderGeometry args={[0.0224, 0.0224, 0.024, 24]} />
          </mesh>
          <mesh position={[0, 0.183, 0]} scale={[1, 0.25, 1]} material={chromeMat}>
            <sphereGeometry args={[0.0224, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          <mesh geometry={groheMixerGeos.spoutGeo} material={chromeMat} castShadow />
          <group position={[0.123, 0.119, 0]} rotation={[0, 0, 0.25]}>
            <mesh material={chromeMat}>
              <cylinderGeometry args={[0.011, 0.011, 0.008, 16]} />
            </mesh>
            <mesh position={[0, -0.0035, 0]}>
              <cylinderGeometry args={[0.009, 0.009, 0.002, 16]} />
              <meshStandardMaterial color="#334155" roughness={0.7} />
            </mesh>
          </group>
          <mesh geometry={groheMixerGeos.leverGeo} material={chromeMat} />
        </group>
      </group>

      {/* 3. Exposed Chrome Bottle Siphon & Wall Plumbing Hookups */}
      <group>
        <mesh position={[drainX, (topY - 0.175 + wallDrainY) / 2, 0]} material={chromeMat}>
          <cylinderGeometry args={[0.016, 0.016, topY - 0.175 - wallDrainY + 0.015, 16]} />
        </mesh>
        <mesh position={[drainX, wallDrainY - 0.025, 0]} material={chromeMat}>
          <cylinderGeometry args={[0.026, 0.025, 0.075, 20]} />
        </mesh>
        <mesh
          position={[(drainX - w / 2) / 2, wallDrainY, 0]}
          rotation={[0, 0, Math.PI / 2]}
          material={chromeMat}
        >
          <cylinderGeometry args={[0.016, 0.016, drainX + w / 2, 16]} />
        </mesh>
        <mesh
          position={[-w / 2 + 0.003, wallDrainY, 0]}
          rotation={[0, 0, Math.PI / 2]}
          material={brushedSilverMat}
        >
          <cylinderGeometry args={[0.032, 0.032, 0.006, 18]} />
        </mesh>
        {[-0.06, 0.06].map((vz, idx) => (
          <group key={`val-${idx}`} position={[-w / 2 + 0.02, 0.64, vz]}>
            <mesh
              position={[-0.017, 0, 0]}
              rotation={[0, 0, Math.PI / 2]}
              material={brushedSilverMat}
            >
              <cylinderGeometry args={[0.022, 0.022, 0.005, 14]} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]} material={chromeMat}>
              <cylinderGeometry args={[0.01, 0.01, 0.032, 12]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
});
