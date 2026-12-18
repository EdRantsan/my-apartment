import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RoundedBox } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { CM_TO_M } from '../sceneUtils';
import { buildLoftedBufferGeometry, createRoundedRectShape2D } from './fixtureGeoUtils';

function sampleClosedStadiumRing(
  rx: number,
  zNorth: number,
  zSouth: number,
  arcSegs = 28,
  sideSegs = 14,
): Array<{ x: number; z: number; centerZ: number }> {
  const safeRx = Math.max(0.001, Math.min(rx, (zSouth - zNorth) * 0.495));
  const zCenterNorth = zNorth + safeRx;
  const zCenterSouth = zSouth - safeRx;
  const pts: Array<{ x: number; z: number; centerZ: number }> = [];

  for (let i = 0; i < arcSegs; i++) {
    const theta = (i / arcSegs) * Math.PI;
    pts.push({
      x: safeRx * Math.cos(theta),
      z: zCenterSouth + safeRx * Math.sin(theta),
      centerZ: zCenterSouth,
    });
  }
  for (let i = 0; i < sideSegs; i++) {
    const z = THREE.MathUtils.lerp(zCenterSouth, zCenterNorth, i / sideSegs);
    pts.push({ x: -safeRx, z, centerZ: z });
  }
  for (let i = 0; i < arcSegs; i++) {
    const theta = Math.PI + (i / arcSegs) * Math.PI;
    pts.push({
      x: safeRx * Math.cos(theta),
      z: zCenterNorth + safeRx * Math.sin(theta),
      centerZ: zCenterNorth,
    });
  }
  for (let i = 0; i <= sideSegs; i++) {
    const z = THREE.MathUtils.lerp(zCenterNorth, zCenterSouth, i / sideSegs);
    pts.push({ x: safeRx, z, centerZ: z });
  }

  return pts;
}

function createPaaVarioLongGeometries(w: number, h: number, d: number) {
  const rimThick = 0.022;
  const underRimY = h - rimThick;

  const topInnerRx = 0.32;
  const topInnerZNorth = -d / 2 + 0.145;
  const topInnerZSouth = d / 2 - 0.065;

  const topOuterRx = topInnerRx + 0.018;
  const topOuterZNorth = topInnerZNorth - 0.018;
  const topOuterZSouth = topInnerZSouth + 0.018;

  const botOuterRx = 0.2425;
  const botOuterZNorth = -d / 2 + 0.365;
  const botOuterZSouth = d / 2 - 0.145;

  const botInnerRx = 0.235;
  const botInnerZNorth = -d / 2 + 0.345;
  const botInnerZSouth = d / 2 - 0.125;
  const innerFloorY = 0.085;

  const flangeShape = new THREE.Shape();
  flangeShape.moveTo(-w / 2, -d / 2);
  flangeShape.lineTo(w / 2, -d / 2);
  flangeShape.lineTo(w / 2, d / 2);
  flangeShape.lineTo(-w / 2, d / 2);
  flangeShape.closePath();

  const holePath = new THREE.Path();
  const holePts = sampleClosedStadiumRing(topInnerRx, topInnerZNorth, topInnerZSouth, 32, 12);
  holePts.forEach((p, idx) => {
    if (idx === 0) holePath.moveTo(p.x, -p.z);
    else holePath.lineTo(p.x, -p.z);
  });
  holePath.closePath();
  flangeShape.holes.push(holePath);

  const flangeGeo = new THREE.ExtrudeGeometry(flangeShape, {
    depth: rimThick,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 32,
  });

  const outerRings: Array<Array<{ x: number; y: number; z: number }>> = [];
  const outerSteps = 16;
  for (let i = 0; i <= outerSteps; i++) {
    const t = i / outerSteps;
    const profileT = t < 0.12 ? Math.pow(t / 0.12, 0.72) * 0.12 : t;
    const y = t * underRimY;
    const rx = THREE.MathUtils.lerp(botOuterRx, topOuterRx, profileT);
    const zN = THREE.MathUtils.lerp(botOuterZNorth, topOuterZNorth, profileT);
    const zS = THREE.MathUtils.lerp(botOuterZSouth, topOuterZSouth, profileT);
    const sample = sampleClosedStadiumRing(rx, zN, zS);
    outerRings.push(sample.map((p) => ({ x: p.x, y, z: p.z })));
  }
  const outerBodyGeo = buildLoftedBufferGeometry(outerRings, false);

  const innerRings: Array<Array<{ x: number; y: number; z: number }>> = [];
  const innerSteps = 18;
  for (let i = 0; i <= innerSteps; i++) {
    const u = i / innerSteps;
    const y = THREE.MathUtils.lerp(innerFloorY, h - 0.001, Math.pow(1 - u, 1.15));
    const wallT = 1 - Math.pow(u, 0.88);
    const rx = THREE.MathUtils.lerp(botInnerRx, topInnerRx, wallT);
    const zN = THREE.MathUtils.lerp(botInnerZNorth, topInnerZNorth, wallT);
    const zS = THREE.MathUtils.lerp(botInnerZSouth, topInnerZSouth, wallT);
    const sample = sampleClosedStadiumRing(rx, zN, zS);
    innerRings.push(sample.map((p) => ({ x: p.x, y, z: p.z })));
  }

  const bottomPerimeter = sampleClosedStadiumRing(botInnerRx, botInnerZNorth, botInnerZSouth);
  for (const s of [0.65, 0.3, 0.0]) {
    innerRings.push(
      bottomPerimeter.map((p) => ({
        x: p.x * s,
        y: innerFloorY,
        z: THREE.MathUtils.lerp(p.centerZ, p.z, s),
      })),
    );
  }
  const innerBasinGeo = buildLoftedBufferGeometry(innerRings, false);

  return { flangeGeo, outerBodyGeo, innerBasinGeo };
}

/**
 * CAD-accurate Grohe Tempesta 110 600mm shower rail set (mounted 125-185 cm on south wall):
 * - 600 mm vertical chrome rail (Ø22 mm), exact 61 mm wall projection via square-to-cylinder mounts
 * - Sliding swivel holder glider + sculpted Ø110 mm squircle hand shower with dark charcoal spray face
 * - 1750 mm smooth matte-silver flexible shower hose connecting cleanly to the bathtub mixer outlet
 */
const GroheTempesta110ShowerSet3D = React.memo(function GroheTempesta110ShowerSet3D({
  wallZ,
  railX,
  mixerY,
  chromeMat,
  brushedSilverMat,
}: {
  wallZ: number;
  railX: number;
  mixerY: number;
  chromeMat: THREE.MeshStandardMaterial;
  brushedSilverMat: THREE.MeshStandardMaterial;
}) {
  const railBottomY = 1.25;
  const railTopY = 1.85;
  const railZ = wallZ - 0.048;
  const gliderY = 1.56;
  const cradleZ = railZ - 0.04;

  const { headShellGeo, sprayPlateGeo, hoseGeo, sprayFaceMat, nozzleRingMat } = useMemo(() => {
    const shell = new THREE.ExtrudeGeometry(createRoundedRectShape2D(0.108, 0.112, 0.035), {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.003,
      bevelSegments: 3,
      curveSegments: 20,
    });
    shell.translate(0, 0, -0.008);

    const spray = new THREE.ExtrudeGeometry(createRoundedRectShape2D(0.098, 0.102, 0.032), {
      depth: 0.003,
      bevelEnabled: true,
      bevelThickness: 0.001,
      bevelSize: 0.001,
      bevelSegments: 2,
      curveSegments: 20,
    });

    // Wide, kink-free natural catenary U-loop hanging freely inside the open tub basin
    const curve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(railX, gliderY - 0.025, cradleZ + 0.005),
        new THREE.Vector3(railX + 0.002, 1.2, wallZ - 0.095),
        new THREE.Vector3(railX, 0.86, wallZ - 0.125),
        new THREE.Vector3(railX - 0.018, 0.56, wallZ - 0.165),
        new THREE.Vector3(0.072, 0.455, wallZ - 0.18),
        new THREE.Vector3(0.022, 0.485, wallZ - 0.16),
        new THREE.Vector3(-0.002, 0.585, wallZ - 0.108),
        new THREE.Vector3(0.0, mixerY - 0.022, wallZ - 0.045),
      ],
      false,
      'catmullrom',
      0.5,
    );
    const hose = new THREE.TubeGeometry(curve, 64, 0.0072, 14, false);

    const sprayMat = new THREE.MeshStandardMaterial({
      color: '#2A2E33',
      roughness: 0.78,
      metalness: 0.06,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#191C20',
      roughness: 0.85,
    });

    return {
      headShellGeo: shell,
      sprayPlateGeo: spray,
      hoseGeo: hose,
      sprayFaceMat: sprayMat,
      nozzleRingMat: ringMat,
    };
  }, [railX, gliderY, cradleZ, wallZ, mixerY]);

  useEffect(() => {
    return () => {
      headShellGeo.dispose();
      sprayPlateGeo.dispose();
      hoseGeo.dispose();
      sprayFaceMat.dispose();
      nozzleRingMat.dispose();
    };
  }, [headShellGeo, sprayPlateGeo, hoseGeo, sprayFaceMat, nozzleRingMat]);

  return (
    <group>
      <mesh position={[railX, (railBottomY + railTopY) / 2 + 0.004, railZ]} material={chromeMat}>
        <cylinderGeometry args={[0.011, 0.011, 0.635, 18]} />
      </mesh>

      {[railBottomY, railTopY].map((by, idx) => (
        <group key={`rail-mount-${idx}`} position={[railX, by, wallZ]}>
          <mesh position={[0, 0, -0.004]} material={brushedSilverMat}>
            <boxGeometry args={[0.024, 0.038, 0.008]} />
          </mesh>
          <mesh position={[0, 0, -0.026]} material={chromeMat}>
            <boxGeometry args={[0.022, 0.032, 0.042]} />
          </mesh>
          <mesh position={[0, 0, -0.048]} material={chromeMat}>
            <cylinderGeometry args={[0.013, 0.013, 0.038, 18]} />
          </mesh>
        </group>
      ))}

      <group position={[railX, gliderY, railZ]}>
        <mesh material={chromeMat}>
          <cylinderGeometry args={[0.0145, 0.0145, 0.036, 18]} />
        </mesh>
        <mesh position={[0, 0, -0.018]} rotation={[Math.PI / 2, 0, 0]} material={chromeMat}>
          <cylinderGeometry args={[0.014, 0.014, 0.052, 18]} />
        </mesh>
        <mesh position={[0, 0, 0.014]} rotation={[Math.PI / 2, 0, 0]} material={brushedSilverMat}>
          <cylinderGeometry args={[0.0145, 0.0145, 0.014, 18]} />
        </mesh>
        <mesh position={[0, 0, -0.04]} rotation={[-0.22, 0, 0]} material={chromeMat}>
          <cylinderGeometry args={[0.016, 0.0135, 0.034, 18]} />
        </mesh>
      </group>

      {/* Hand shower angled naturally forward & downward into the bathtub (-Z, -Y) */}
      <group position={[railX, gliderY, cradleZ]} rotation={[-0.22, 0, 0]}>
        <mesh position={[0, -0.022, 0]} material={chromeMat}>
          <cylinderGeometry args={[0.0115, 0.0095, 0.026, 16]} />
        </mesh>
        {/* Main tapered handle ending cleanly below the head */}
        <mesh position={[0, 0.052, 0]} material={chromeMat} castShadow>
          <cylinderGeometry args={[0.0145, 0.0112, 0.114, 18]} />
        </mesh>
        {/* Angled chrome neck joining into the rear shell of the head (zero clipping with spray face) */}
        <mesh position={[0, 0.131, -0.004]} rotation={[-0.16, 0, 0]} material={chromeMat} castShadow>
          <cylinderGeometry args={[0.0115, 0.0142, 0.054, 18]} />
        </mesh>
        <group position={[0, 0.172, -0.024]} rotation={[-0.38, 0, 0]}>
          <mesh geometry={headShellGeo} material={chromeMat} castShadow />
          <mesh geometry={sprayPlateGeo} position={[0, 0, -0.014]} material={sprayFaceMat} />
          <mesh position={[0, 0, -0.0156]} rotation={[0, Math.PI, 0]} material={nozzleRingMat}>
            <ringGeometry args={[0.014, 0.017, 24]} />
          </mesh>
          <mesh position={[0, 0, -0.0156]} rotation={[0, Math.PI, 0]} material={nozzleRingMat}>
            <ringGeometry args={[0.028, 0.031, 24]} />
          </mesh>
        </group>
      </group>

      <mesh geometry={hoseGeo} material={brushedSilverMat} castShadow />
      <mesh position={[0, mixerY - 0.022, wallZ - 0.045]} material={chromeMat}>
        <cylinderGeometry args={[0.011, 0.01, 0.024, 14]} />
      </mesh>
    </group>
  );
});

/**
 * Frameless 8 mm tempered glass bathtub shower splash screen (80 x 140 cm, top at 198 cm — below 235 cm ceiling)
 * mounted on two architectural chrome wall-to-glass pivot hinges along the south bathroom wall.
 * Clicking the glass smoothly pivots it inward over the tub (demand-mode friendly).
 */
const BathtubGlassScreen3D = React.memo(function BathtubGlassScreen3D({
  hingeX,
  wallZ,
  tubTopY,
  chromeMat,
  brushedSilverMat,
}: {
  hingeX: number;
  wallZ: number;
  tubTopY: number;
  chromeMat: THREE.MeshStandardMaterial;
  brushedSilverMat: THREE.MeshStandardMaterial;
}) {
  const pivotRef = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const [isSwungIn, setIsSwungIn] = useState(false);
  const angleRef = useRef(0);

  const screenW = 0.8; // 80 cm along tub rim
  const screenH = 1.4; // 140 cm tall (top at 198 cm, 37 cm below 235 cm ceiling)
  const glassT = 0.008; // 8 mm tempered glass
  const hingePivotZ = wallZ - 0.022;
  const hingeYs = [tubTopY + 0.25, tubTopY + 1.15];

  const { glassMat, crystalEdgeMat, siliconeSealMat } = useMemo(
    () => ({
      glassMat: new THREE.MeshPhysicalMaterial({
        color: '#F7FAFC',
        transparent: true,
        opacity: 0.11,
        roughness: 0.03,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        reflectivity: 0.95,
        envMapIntensity: 1.5,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      crystalEdgeMat: new THREE.MeshPhysicalMaterial({
        color: '#D8E4EA',
        transparent: true,
        opacity: 0.34,
        roughness: 0.08,
        metalness: 0.06,
        reflectivity: 0.9,
        envMapIntensity: 1.4,
      }),
      siliconeSealMat: new THREE.MeshStandardMaterial({
        color: '#F4F5F6',
        transparent: true,
        opacity: 0.45,
        roughness: 0.55,
      }),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      glassMat.dispose();
      crystalEdgeMat.dispose();
      siliconeSealMat.dispose();
    };
  }, [glassMat, crystalEdgeMat, siliconeSealMat]);

  useEffect(() => {
    invalidate();
  }, [isSwungIn, invalidate]);

  useFrame((state, delta) => {
    if (!pivotRef.current) return;
    // Negative Y rotation swings the -Z glass panel inward (+X) cleanly over the bathtub
    const target = isSwungIn ? -Math.PI * 0.44 : 0;
    const diff = target - angleRef.current;
    if (Math.abs(diff) < 0.0006) {
      if (angleRef.current !== target) {
        angleRef.current = target;
        pivotRef.current.rotation.y = target;
        state.gl.shadowMap.needsUpdate = true;
        state.invalidate();
      }
      return;
    }
    const alpha = 1 - Math.exp(-9 * Math.min(delta, 0.05));
    angleRef.current += diff * alpha;
    pivotRef.current.rotation.y = angleRef.current;
    state.gl.shadowMap.needsUpdate = true;
    state.invalidate();
  });

  const handleToggleScreen = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setIsSwungIn((v) => !v);
  };

  return (
    <group>
      {/* Fixed Chrome Wall Hinge Plates & Pivot Barrels anchored into south tiled wall */}
      {hingeYs.map((hy, idx) => (
        <group key={`bath-hinge-wall-${idx}`}>
          {/* Beveled chrome wall flange flush on south wall */}
          <mesh position={[hingeX, hy, wallZ - 0.003]} material={chromeMat} castShadow>
            <boxGeometry args={[0.048, 0.072, 0.006]} />
          </mesh>
          {/* Wall stand-off arm */}
          <mesh position={[hingeX, hy, wallZ - 0.013]} material={chromeMat} castShadow>
            <boxGeometry args={[0.02, 0.056, 0.018]} />
          </mesh>
          {/* Vertical cylindrical chrome pivot barrel */}
          <mesh position={[hingeX, hy, hingePivotZ]} material={chromeMat} castShadow>
            <cylinderGeometry args={[0.0085, 0.0085, 0.066, 18]} />
          </mesh>
          {/* Top & bottom pivot pin caps */}
          <mesh position={[hingeX, hy + 0.034, hingePivotZ]} material={brushedSilverMat}>
            <cylinderGeometry args={[0.0072, 0.0085, 0.004, 16]} />
          </mesh>
          <mesh position={[hingeX, hy - 0.034, hingePivotZ]} material={brushedSilverMat}>
            <cylinderGeometry args={[0.0085, 0.0072, 0.004, 16]} />
          </mesh>
        </group>
      ))}

      {/* Pivoting Tempered Glass Panel + Chrome Clamp Plates + Bottom Splash Seal */}
      <group
        ref={pivotRef}
        position={[hingeX, 0, hingePivotZ]}
        onClick={handleToggleScreen}
      >
        {/* Chrome glass-clamp plates gripping the 8 mm glass at both hinge heights */}
        {hingeYs.map((hy, idx) => (
          <group key={`bath-hinge-clamp-${idx}`} position={[0, hy, -0.024]}>
            <mesh position={[0, 0, 0]} material={chromeMat} castShadow>
              <boxGeometry args={[0.018, 0.054, 0.044]} />
            </mesh>
            {/* Subtle recessed stainless hex screw caps on inner side */}
            <mesh
              position={[0.0096, 0.014, -0.006]}
              rotation={[0, 0, Math.PI / 2]}
              material={brushedSilverMat}
            >
              <cylinderGeometry args={[0.0035, 0.0035, 0.002, 12]} />
            </mesh>
            <mesh
              position={[0.0096, -0.014, -0.006]}
              rotation={[0, 0, Math.PI / 2]}
              material={brushedSilverMat}
            >
              <cylinderGeometry args={[0.0035, 0.0035, 0.002, 12]} />
            </mesh>
          </group>
        ))}

        {/* Main 8 mm Frameless Clear Tempered Glass Sheet */}
        <mesh
          position={[0, tubTopY + 0.01 + screenH / 2, -screenW / 2 - 0.004]}
          material={glassMat}
          renderOrder={3}
        >
          <boxGeometry args={[glassT, screenH, screenW]} />
        </mesh>

        {/* Polished Crystal-Green Tempered Glass Edges (top, front vertical, wall vertical) */}
        <mesh
          position={[0, tubTopY + 0.01 + screenH + 0.0015, -screenW / 2 - 0.004]}
          material={crystalEdgeMat}
        >
          <boxGeometry args={[glassT, 0.003, screenW]} />
        </mesh>
        <mesh
          position={[0, tubTopY + 0.01 + screenH / 2, -screenW - 0.0055]}
          material={crystalEdgeMat}
        >
          <boxGeometry args={[glassT, screenH + 0.003, 0.003]} />
        </mesh>
        <mesh
          position={[0, tubTopY + 0.01 + screenH / 2, -0.0025]}
          material={crystalEdgeMat}
        >
          <boxGeometry args={[glassT, screenH, 0.003]} />
        </mesh>

        {/* Translucent Silicone Bottom Splash-Seal Strip resting on bathtub rim */}
        <mesh
          position={[0, tubTopY + 0.006, -screenW / 2 - 0.004]}
          material={siliconeSealMat}
        >
          <boxGeometry args={[0.011, 0.012, screenW]} />
        </mesh>
      </group>
    </group>
  );
});

export const BathtubAndShower3D = React.memo(function BathtubAndShower3D({
  cx,
  cz,
  fixtureY,
  w,
  h,
  d,
  ceramicMat,
  ceramicDoubleMat,
  chromeMat,
  brushedSilverMat,
  wallTileMap,
  onClick,
}: {
  cx: number;
  cz: number;
  fixtureY: number;
  w: number;
  h: number;
  d: number;
  ceramicMat: THREE.MeshPhysicalMaterial;
  ceramicDoubleMat: THREE.MeshPhysicalMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  brushedSilverMat: THREE.MeshStandardMaterial;
  wallTileMap: THREE.CanvasTexture;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const paaTubGeos = useMemo(() => createPaaVarioLongGeometries(w, h, d), [w, h, d]);

  useEffect(() => {
    return () => {
      paaTubGeos.flangeGeo.dispose();
      paaTubGeos.outerBodyGeo.dispose();
      paaTubGeos.innerBasinGeo.dispose();
    };
  }, [paaTubGeos]);

  return (
    <group onClick={onClick}>
      {/* 13 cm Tiled Ledge North of Bathtub clad in Eterea Avorio */}
      <RoundedBox
        args={[w, h, 0.13]}
        radius={0.004}
        smoothness={2}
        position={[cx, h / 2, (fixtureY - 6.5) * CM_TO_M]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial map={wallTileMap} roughness={0.38} metalness={0.02} />
      </RoundedBox>

      {/* Sculptural PAA VARIO LONG 1700x750 mm Cast Stone Bathtub */}
      <group position={[cx, 0, cz]}>
        <mesh
          geometry={paaTubGeos.flangeGeo}
          material={ceramicMat}
          position={[0, h - 0.022, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={paaTubGeos.outerBodyGeo}
          material={ceramicDoubleMat}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={paaTubGeos.innerBasinGeo}
          material={ceramicDoubleMat}
          receiveShadow
        />

        {/* Flat Horizontal Click-Clack Chrome Drain Cover & Flush Sloped Round Overflow Disc */}
        <mesh position={[0, 0.0865, d / 2 - 0.295]}>
          <cylinderGeometry args={[0.0365, 0.0365, 0.003, 24]} />
          <meshStandardMaterial color="#334155" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.089, d / 2 - 0.295]} material={chromeMat}>
          <cylinderGeometry args={[0.0335, 0.0315, 0.004, 24]} />
        </mesh>
        <mesh
          position={[0, h - 0.095, d / 2 - 0.08]}
          rotation={[Math.PI / 2 + 0.12, 0, 0]}
          material={chromeMat}
        >
          <cylinderGeometry args={[0.026, 0.026, 0.007, 24]} />
        </mesh>

        {/* Grohe Eurosmart New Chrome Wall Mixer */}
        <mesh
          position={[-0.075, h + 0.12, d / 2 - 0.008]}
          rotation={[Math.PI / 2, 0, 0]}
          material={brushedSilverMat}
        >
          <cylinderGeometry args={[0.032, 0.032, 0.015, 16]} />
        </mesh>
        <mesh
          position={[0.075, h + 0.12, d / 2 - 0.008]}
          rotation={[Math.PI / 2, 0, 0]}
          material={brushedSilverMat}
        >
          <cylinderGeometry args={[0.032, 0.032, 0.015, 16]} />
        </mesh>
        <mesh
          position={[0, h + 0.12, d / 2 - 0.045]}
          rotation={[0, 0, Math.PI / 2]}
          material={chromeMat}
          castShadow
        >
          <cylinderGeometry args={[0.023, 0.023, 0.21, 18]} />
        </mesh>
        <mesh position={[0, h + 0.158, d / 2 - 0.048]} material={chromeMat}>
          <boxGeometry args={[0.044, 0.032, 0.075]} />
        </mesh>
        <mesh position={[0, h + 0.105, d / 2 - 0.105]} material={chromeMat}>
          <boxGeometry args={[0.038, 0.022, 0.1]} />
        </mesh>

        {/* Grohe Tempesta 110 600mm Chrome Shower Rail, Ø110 Squircle Hand Shower & 1750mm Hose */}
        <GroheTempesta110ShowerSet3D
          wallZ={d / 2 - 0.006}
          railX={0.14}
          mixerY={h + 0.12}
          chromeMat={chromeMat}
          brushedSilverMat={brushedSilverMat}
        />

        {/* Frameless 8 mm Tempered Glass Bathtub Splash Screen (80x140 cm) on Chrome Wall Pivot Hinges */}
        <BathtubGlassScreen3D
          hingeX={-w / 2 + 0.032}
          wallZ={d / 2 - 0.006}
          tubTopY={h}
          chromeMat={chromeMat}
          brushedSilverMat={brushedSilverMat}
        />
      </group>
    </group>
  );
});
