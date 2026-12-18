import React, { useEffect, useMemo } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { buildLoftedBufferGeometry, createRoundedRectShape2D } from './fixtureGeoUtils';

function sampleClosedDShapeRing(
  halfWidthBack: number,
  halfWidthFront: number,
  zFront: number,
  zBack: number,
  arcSegs = 28,
  sideSegs = 10,
  backSegs = 10,
): Array<{ x: number; z: number; centerZ: number }> {
  const rFront = Math.max(0.002, Math.min(halfWidthFront, (zBack - zFront) * 0.92));
  const zArcCenter = zFront + rFront;
  const pts: Array<{ x: number; z: number; centerZ: number }> = [];

  for (let i = 0; i < arcSegs; i++) {
    const theta = (i / arcSegs) * Math.PI;
    pts.push({
      x: rFront * Math.cos(theta),
      z: zArcCenter - rFront * Math.sin(theta),
      centerZ: zArcCenter,
    });
  }
  for (let i = 0; i < sideSegs; i++) {
    const frac = i / sideSegs;
    const x = -THREE.MathUtils.lerp(rFront, halfWidthBack, frac);
    const z = THREE.MathUtils.lerp(zArcCenter, zBack, frac);
    pts.push({ x, z, centerZ: z });
  }
  for (let i = 0; i < backSegs; i++) {
    const x = THREE.MathUtils.lerp(-halfWidthBack, halfWidthBack, i / backSegs);
    pts.push({ x, z: zBack, centerZ: zBack - 0.04 });
  }
  for (let i = 0; i <= sideSegs; i++) {
    const frac = i / sideSegs;
    const x = THREE.MathUtils.lerp(halfWidthBack, rFront, frac);
    const z = THREE.MathUtils.lerp(zBack, zArcCenter, frac);
    pts.push({ x, z, centerZ: z });
  }

  return pts;
}

function createDShape2D(
  halfWidthBack: number,
  halfWidthFront: number,
  zFront: number,
  zBack: number,
  arcSegs = 36,
): THREE.Shape {
  const rFront = Math.max(0.002, Math.min(halfWidthFront, (zBack - zFront) * 0.92));
  const zArcCenter = zFront + rFront;
  const shape = new THREE.Shape();

  shape.moveTo(-halfWidthBack, -zBack);
  shape.lineTo(halfWidthBack, -zBack);
  shape.lineTo(rFront, -zArcCenter);

  for (let i = 1; i <= arcSegs; i++) {
    const theta = (i / arcSegs) * Math.PI;
    const x = rFront * Math.cos(theta);
    const z = zArcCenter - rFront * Math.sin(theta);
    shape.lineTo(x, -z);
  }

  shape.closePath();
  return shape;
}

function createDuravitDNeoGeometries() {
  const zBack = 0.27;
  const topY = 0.398;
  const botY = 0.13;

  const topHwBack = 0.185;
  const topHwFront = 0.18;
  const topZFront = -0.27;

  const botHwBack = 0.135;
  const botHwFront = 0.13;
  const botZFront = zBack - 0.405;

  const bowlRings: Array<Array<{ x: number; y: number; z: number }>> = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const profileT = t < 0.14 ? Math.pow(t / 0.14, 0.65) * 0.14 : t;
    const y = THREE.MathUtils.lerp(botY, topY, t);
    const hwB = THREE.MathUtils.lerp(botHwBack, topHwBack, profileT);
    const hwF = THREE.MathUtils.lerp(botHwFront, topHwFront, profileT);
    const zF = THREE.MathUtils.lerp(botZFront, topZFront, profileT);
    const ring = sampleClosedDShapeRing(hwB, hwF, zF, zBack);
    bowlRings.push(ring.map((p) => ({ x: p.x, y, z: p.z })));
  }
  const bowlWallGeo = buildLoftedBufferGeometry(bowlRings, true);

  const botCapGeo = new THREE.ShapeGeometry(
    createDShape2D(botHwBack, botHwFront, botZFront, zBack),
    32,
  );

  const topDeckShape = createDShape2D(topHwBack, topHwFront, topZFront, zBack);
  const topDeckGeo = new THREE.ExtrudeGeometry(topDeckShape, {
    depth: 0.005,
    bevelEnabled: true,
    bevelThickness: 0.0015,
    bevelSize: 0.0015,
    bevelSegments: 2,
    curveSegments: 36,
  });

  const lidZBack = zBack - 0.08;
  const lidShape = createDShape2D(0.182, 0.179, -0.271, lidZBack);
  const lidGeo = new THREE.ExtrudeGeometry(lidShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 3,
    curveSegments: 36,
  });

  return { bowlWallGeo, botCapGeo, topDeckGeo, lidGeo };
}

/**
 * CAD-accurate Grohe Skate Cosmopolitan Duo chrome flush plate (156 x 197 x 10/12 mm):
 * - Outer beveled plate 156x197x10 mm with recessed central well (70x104 mm)
 * - Small flush button on TOP (64x30 mm), large flush button on BOTTOM (64x66 mm)
 */
const GroheSkateCosmoFlushPlate3D = React.memo(function GroheSkateCosmoFlushPlate3D({
  position,
  chromeMat,
  brushedSilverMat,
}: {
  position: [number, number, number];
  chromeMat: THREE.MeshStandardMaterial;
  brushedSilverMat: THREE.MeshStandardMaterial;
}) {
  const { frameGeo, smallBtnGeo, largeBtnGeo, darkWellMat } = useMemo(() => {
    const outer = createRoundedRectShape2D(0.156, 0.197, 0.004);
    const hw = 0.035;
    const hh = 0.052;
    const hr = 0.0045;
    const hole = new THREE.Path();
    hole.moveTo(-hw + hr, -hh);
    hole.quadraticCurveTo(-hw, -hh, -hw, -hh + hr);
    hole.lineTo(-hw, hh - hr);
    hole.quadraticCurveTo(-hw, hh, -hw + hr, hh);
    hole.lineTo(hw - hr, hh);
    hole.quadraticCurveTo(hw, hh, hw, hh - hr);
    hole.lineTo(hw, -hh + hr);
    hole.quadraticCurveTo(hw, -hh, hw - hr, -hh);
    hole.closePath();
    outer.holes.push(hole);

    const frame = new THREE.ExtrudeGeometry(outer, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.001,
      bevelSize: 0.001,
      bevelSegments: 2,
      curveSegments: 16,
    });
    frame.rotateY(Math.PI);

    const smallBtn = new THREE.ExtrudeGeometry(createRoundedRectShape2D(0.064, 0.03, 0.002), {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.0008,
      bevelSize: 0.0008,
      bevelSegments: 2,
      curveSegments: 12,
    });
    smallBtn.rotateY(Math.PI);

    const largeBtn = new THREE.ExtrudeGeometry(createRoundedRectShape2D(0.064, 0.066, 0.002), {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.0008,
      bevelSize: 0.0008,
      bevelSegments: 2,
      curveSegments: 12,
    });
    largeBtn.rotateY(Math.PI);

    const wellMat = new THREE.MeshStandardMaterial({
      color: '#1E2530',
      metalness: 0.55,
      roughness: 0.42,
    });

    return { frameGeo: frame, smallBtnGeo: smallBtn, largeBtnGeo: largeBtn, darkWellMat: wellMat };
  }, []);

  useEffect(() => {
    return () => {
      frameGeo.dispose();
      smallBtnGeo.dispose();
      largeBtnGeo.dispose();
      darkWellMat.dispose();
    };
  }, [frameGeo, smallBtnGeo, largeBtnGeo, darkWellMat]);

  return (
    <group position={position}>
      <mesh geometry={frameGeo} position={[0, 0, -0.001]} material={chromeMat} />
      <mesh position={[0, 0, -0.003]} material={darkWellMat}>
        <boxGeometry args={[0.072, 0.106, 0.003]} />
      </mesh>
      <mesh geometry={smallBtnGeo} position={[0, 0.034, -0.0032]} material={chromeMat} />
      <mesh geometry={largeBtnGeo} position={[0, -0.017, -0.0032]} material={chromeMat} />
      <mesh position={[0, -0.04, -0.0124]} material={brushedSilverMat}>
        <boxGeometry args={[0.014, 0.003, 0.0006]} />
      </mesh>
    </group>
  );
});

export const ToiletAndFlush3D = React.memo(function ToiletAndFlush3D({
  cx,
  cz,
  d,
  ceramicMat,
  ceramicDoubleMat,
  chromeMat,
  brushedSilverMat,
  onClick,
}: {
  cx: number;
  cz: number;
  d: number;
  ceramicMat: THREE.MeshPhysicalMaterial;
  ceramicDoubleMat: THREE.MeshPhysicalMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  brushedSilverMat: THREE.MeshStandardMaterial;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const dNeoToiletGeos = useMemo(() => createDuravitDNeoGeometries(), []);

  useEffect(() => {
    return () => {
      dNeoToiletGeos.bowlWallGeo.dispose();
      dNeoToiletGeos.botCapGeo.dispose();
      dNeoToiletGeos.topDeckGeo.dispose();
      dNeoToiletGeos.lidGeo.dispose();
    };
  }, [dNeoToiletGeos]);

  return (
    <group position={[cx, 0, cz]} onClick={onClick}>
      <mesh
        geometry={dNeoToiletGeos.bowlWallGeo}
        material={ceramicDoubleMat}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={dNeoToiletGeos.botCapGeo}
        material={ceramicDoubleMat}
        position={[0, 0.13, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      />
      <mesh
        geometry={dNeoToiletGeos.topDeckGeo}
        material={ceramicMat}
        position={[0, 0.396, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        castShadow
        receiveShadow
      />
      <mesh position={[0, 0.132, 0.035]} scale={[0.92, 0.82, 1.35]} material={ceramicMat}>
        <sphereGeometry args={[0.052, 18, 14]} />
      </mesh>
      <mesh
        geometry={dNeoToiletGeos.lidGeo}
        material={ceramicMat}
        position={[0, 0.405, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        castShadow
        receiveShadow
      />

      <GroheSkateCosmoFlushPlate3D
        position={[0, 1.08, d / 2 - 0.006]}
        chromeMat={chromeMat}
        brushedSilverMat={brushedSilverMat}
      />
    </group>
  );
});
