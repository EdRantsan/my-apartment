import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { CM_TO_M } from '../sceneUtils';

export const UDDARP_WASHER_GLB_URL = `${import.meta.env.BASE_URL}models/uddarp-washer.glb`;
export const UDDARP_DRYER_GLB_URL = `${import.meta.env.BASE_URL}models/uddarp-dryer.glb`;
const DRACO_DECODER_PATH = `${import.meta.env.BASE_URL}draco/`;

useGLTF.preload(UDDARP_WASHER_GLB_URL, DRACO_DECODER_PATH);
useGLTF.preload(UDDARP_DRYER_GLB_URL, DRACO_DECODER_PATH);

/**
 * Reusable loader for official IKEA UDDARP 500 appliance .glb files.
 * Clones scene & materials once and disposes all cloned materials on unmount.
 */
const IkeaUddarpApplianceGLTF = React.memo(function IkeaUddarpApplianceGLTF({
  url,
  position,
  rotationY = Math.PI,
}: {
  url: string;
  position: [number, number, number];
  rotationY?: number;
}) {
  const gltf = useGLTF(url, DRACO_DECODER_PATH);
  const { gl, invalidate } = useThree();

  const clonedScene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.material) {
          const orig = mesh.material;
          if (Array.isArray(orig)) {
            mesh.material = orig.map((m) => m.clone());
          } else {
            const mat = orig.clone();
            // Ensure transparent glass porthole doesn't cast solid shadow in path-tracer
            if ((mat as THREE.MeshStandardMaterial).transparent) {
              mesh.castShadow = false;
            }
            mesh.material = mat;
          }
        }
      }
    });
    return clone;
  }, [gltf.scene]);

  useEffect(() => {
    return () => {
      clonedScene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = (child as THREE.Mesh).material;
          if (Array.isArray(m)) m.forEach((item) => item.dispose());
          else m?.dispose();
        }
      });
    };
  }, [clonedScene]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [clonedScene, gl, invalidate]);

  return <primitive object={clonedScene} position={position} rotation={[0, rotationY, 0]} />;
});

/**
 * Real-scale Vallox 101 MV heat recovery ventilation unit (598 x 449 x 596 mm)
 * with signature front finger-screw door latches, Silent Klick condensate siphon (53 mm),
 * and 4x Ø125 mm galvanized steel top duct collars entering the 235 cm ceiling plenum.
 */
const Vallox101MvUnit3D = React.memo(function Vallox101MvUnit3D({
  position,
}: {
  position: [number, number, number];
}) {
  const { bodyMat, doorSeamMat, latchGreyMat, badgeMat, ductSteelMat, siphonMat } = useMemo(
    () => ({
      bodyMat: new THREE.MeshStandardMaterial({
        color: '#F3F4F6',
        roughness: 0.32,
        metalness: 0.08,
        envMapIntensity: 0.9,
      }),
      doorSeamMat: new THREE.MeshStandardMaterial({
        color: '#C7CCD1',
        roughness: 0.55,
        metalness: 0.12,
      }),
      latchGreyMat: new THREE.MeshStandardMaterial({
        color: '#9CA3AF',
        roughness: 0.38,
        metalness: 0.15,
      }),
      badgeMat: new THREE.MeshStandardMaterial({
        color: '#D1D5DB',
        roughness: 0.28,
        metalness: 0.45,
      }),
      ductSteelMat: new THREE.MeshStandardMaterial({
        color: '#AEB4BC',
        roughness: 0.28,
        metalness: 0.78,
        envMapIntensity: 1.2,
      }),
      siphonMat: new THREE.MeshStandardMaterial({
        color: '#DCE1E6',
        roughness: 0.4,
        metalness: 0.05,
      }),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      bodyMat.dispose();
      doorSeamMat.dispose();
      latchGreyMat.dispose();
      badgeMat.dispose();
      ductSteelMat.dispose();
      siphonMat.dispose();
    };
  }, [bodyMat, doorSeamMat, latchGreyMat, badgeMat, ductSteelMat, siphonMat]);

  // Exact Vallox 101 MV dimensions: W = 598 mm, H = 449 mm, D = 596 mm
  const vw = 0.598;
  const vh = 0.449;
  const vd = 0.596;
  const frontZ = -vd / 2;

  // 4x Ø125 mm duct collar positions on top face (per Vallox 101 MV manual p.10)
  const ductPositions: ReadonlyArray<readonly [number, number]> = [
    [-0.162, -0.114],
    [0.162, -0.114],
    [-0.162, 0.114],
    [0.162, 0.114],
  ];

  return (
    <group position={position}>
      {/* Main powder-coated white steel enclosure */}
      <mesh material={bodyMat} castShadow receiveShadow>
        <boxGeometry args={[vw, vh, vd]} />
      </mesh>

      {/* Recessed perimeter shadow seam for removable front service door */}
      <mesh position={[0, 0.004, frontZ - 0.001]} material={doorSeamMat}>
        <boxGeometry args={[vw - 0.012, vh - 0.018, 0.003]} />
      </mesh>
      {/* Front removable service door panel */}
      <mesh position={[0, 0.004, frontZ - 0.004]} material={bodyMat} castShadow receiveShadow>
        <boxGeometry args={[vw - 0.018, vh - 0.024, 0.006]} />
      </mesh>

      {/* Two signature Vallox recessed circular finger-screw door latches */}
      {[-0.175, 0.175].map((lx, idx) => (
        <group key={`vallox-latch-${idx}`} position={[lx, vh / 2 - 0.058, frontZ - 0.0075]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={latchGreyMat}>
            <cylinderGeometry args={[0.024, 0.024, 0.005, 24]} />
          </mesh>
          <mesh position={[0, 0, -0.003]} material={doorSeamMat}>
            <boxGeometry args={[0.008, 0.036, 0.004]} />
          </mesh>
        </group>
      ))}

      {/* Subtle brushed Vallox logo plate at top-center */}
      <mesh position={[0, vh / 2 - 0.056, frontZ - 0.008]} material={badgeMat}>
        <boxGeometry args={[0.064, 0.02, 0.002]} />
      </mesh>

      {/* Bottom condensate siphon (Vallox Silent Klick, 53 mm height) */}
      <group position={[0.15, -vh / 2 - 0.0265, 0.02]}>
        <mesh material={siphonMat} castShadow>
          <cylinderGeometry args={[0.02, 0.02, 0.053, 18]} />
        </mesh>
        {/* Horizontal condensate drain outlet toward rear wall */}
        <mesh position={[0, -0.01, 0.13]} rotation={[Math.PI / 2, 0, 0]} material={siphonMat}>
          <cylinderGeometry args={[0.01, 0.01, 0.26, 12]} />
        </mesh>
      </group>

      {/* 4x Ø125 mm galvanized steel duct collars rising cleanly into the 235 cm ceiling plenum */}
      {ductPositions.map(([dx, dz], idx) => (
        <mesh
          key={`vallox-duct-${idx}`}
          position={[dx, vh / 2 + 0.0225, dz]}
          material={ductSteelMat}
          castShadow
        >
          <cylinderGeometry args={[0.0625, 0.0625, 0.045, 22]} />
        </mesh>
      ))}
    </group>
  );
});

/**
 * Built-in floor-to-ceiling (70 x 70 x 235 cm) bathroom laundry & HVAC cabinet
 * finished in interior door cashmere/taupe (NCS S 4005-Y50R, #9C9289):
 * - Bottom open niche (0..85.8 cm): Official IKEA UDDARP 500 8 kg washing machine (.glb)
 * - Middle closed compartment (88.2..173.6 cm): Official IKEA UDDARP 500 8 kg dryer (.glb)
 *   behind dual handleless push-to-open hinged doors (click to open in 3D)
 * - Top closed compartment (176.0..235.0 cm): Real-scale Vallox 101 MV recuperator
 *   behind full-width handleless service door (click to open in 3D)
 */
export const LaundryTowerCabinet3D = React.memo(function LaundryTowerCabinet3D({
  w,
  d,
  h,
  maxWallHeightCm,
  isSelected,
  onSelect,
}: {
  w: number;
  d: number;
  h: number;
  maxWallHeightCm: number;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const invalidate = useThree((s) => s.invalidate);

  const [dryerDoorsOpen, setDryerDoorsOpen] = useState(false);
  const [valloxDoorOpen, setValloxDoorOpen] = useState(false);

  const leftDryerPivotRef = useRef<THREE.Group>(null);
  const rightDryerPivotRef = useRef<THREE.Group>(null);
  const valloxPivotRef = useRef<THREE.Group>(null);

  const dryerAngleRef = useRef(0);
  const valloxAngleRef = useRef(0);

  const visibleH = Math.min(h, maxWallHeightCm * CM_TO_M);
  const showUpperSections = maxWallHeightCm >= 175;

  const { cabinetMat, cabinetInnerMat, shadowRevealMat } = useMemo(
    () => ({
      cabinetMat: new THREE.MeshStandardMaterial({
        color: '#9C9289', // NCS S 4005-Y50R matching interior doors
        roughness: 0.44,
        metalness: 0.02,
        envMapIntensity: 0.82,
      }),
      cabinetInnerMat: new THREE.MeshStandardMaterial({
        color: '#F4F2EC',
        roughness: 0.5,
        metalness: 0.01,
        envMapIntensity: 0.65,
      }),
      shadowRevealMat: new THREE.MeshStandardMaterial({
        color: '#3D3935',
        roughness: 0.78,
      }),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      cabinetMat.dispose();
      cabinetInnerMat.dispose();
      shadowRevealMat.dispose();
    };
  }, [cabinetMat, cabinetInnerMat, shadowRevealMat]);

  useEffect(() => {
    cabinetMat.emissive.set(isSelected ? '#D97706' : '#000000');
    cabinetMat.emissiveIntensity = isSelected ? 0.14 : 0;
    invalidate();
  }, [cabinetMat, isSelected, invalidate]);

  useEffect(() => {
    invalidate();
  }, [dryerDoorsOpen, valloxDoorOpen, invalidate]);

  useFrame((state, delta) => {
    const alpha = 1 - Math.exp(-8.5 * Math.min(delta, 0.05));
    let dirty = false;

    const dryerTarget = dryerDoorsOpen ? 1 : 0;
    const dryerDiff = dryerTarget - dryerAngleRef.current;
    if (Math.abs(dryerDiff) > 0.0005) {
      dryerAngleRef.current += dryerDiff * alpha;
      dirty = true;
    } else if (dryerAngleRef.current !== dryerTarget) {
      dryerAngleRef.current = dryerTarget;
      dirty = true;
    }

    const valloxTarget = valloxDoorOpen ? 1 : 0;
    const valloxDiff = valloxTarget - valloxAngleRef.current;
    if (Math.abs(valloxDiff) > 0.0005) {
      valloxAngleRef.current += valloxDiff * alpha;
      dirty = true;
    } else if (valloxAngleRef.current !== valloxTarget) {
      valloxAngleRef.current = valloxTarget;
      dirty = true;
    }

    if (leftDryerPivotRef.current) {
      // Positive Y rotates +X leaf toward -Z (outward left, stopping cleanly clear of west wall)
      leftDryerPivotRef.current.rotation.y = dryerAngleRef.current * (Math.PI * 0.48);
    }
    if (rightDryerPivotRef.current) {
      // Negative Y rotates -X leaf toward -Z (outward right into bathroom)
      rightDryerPivotRef.current.rotation.y = -dryerAngleRef.current * (Math.PI * 0.56);
    }
    if (valloxPivotRef.current) {
      // Upper service door hinged on viewer's right (-X west wall side) swings outward to the right (+86 deg)
      valloxPivotRef.current.rotation.y = valloxAngleRef.current * (Math.PI * 0.48);
    }

    if (dirty) {
      state.gl.shadowMap.needsUpdate = true;
      state.invalidate();
    }
  });

  const panelT = 0.02; // 20 mm structural cabinet side panels
  const backT = 0.016;
  const shelfT = 0.024;
  const doorT = 0.018;
  const innerW = w - panelT * 2; // 0.66 m
  const innerD = d - doorT - backT; // 0.666 m
  const shelfZ = (doorT - backT) / 2; // centered between doors (-d/2 + doorT) and back panel (+d/2 - backT)

  const shelf1CenterY = 0.87; // 85.8 .. 88.2 cm (1.4 cm above 84.4 cm washer)
  const shelf2CenterY = 1.748; // 173.6 .. 176.0 cm (1.0 cm above 84.4 cm dryer)

  // Handleless doors inset flush between outer gable panels with crisp 3 mm shadow gaps
  const doorGap = 0.003;
  const doorFrontZ = -d / 2 + doorT / 2;
  const dryerLeafW = (innerW - doorGap * 3) / 2; // 0.3255 m per leaf
  const dryerDoorBottomY = 0.862;
  const dryerDoorTopY = 1.744;
  const dryerDoorH = dryerDoorTopY - dryerDoorBottomY; // 0.882 m
  const dryerDoorCenterY = (dryerDoorBottomY + dryerDoorTopY) / 2;

  const valloxDoorBottomY = dryerDoorTopY + doorGap; // 1.747 m
  const valloxDoorTopY = h - doorGap; // 2.347 m
  const valloxDoorH = valloxDoorTopY - valloxDoorBottomY; // 0.600 m
  const valloxDoorCenterY = (valloxDoorBottomY + valloxDoorTopY) / 2;
  const valloxDoorW = innerW - doorGap * 2; // 0.654 m

  const handleToggleDryerDoors = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setDryerDoorsOpen((v) => !v);
    onSelect(e);
  };

  const handleToggleValloxDoor = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setValloxDoorOpen((v) => !v);
    onSelect(e);
  };

  return (
    <group onClick={onSelect}>
      {/* Left outer full-height gable panel flush against west bathroom wall */}
      <mesh
        position={[-w / 2 + panelT / 2, visibleH / 2, 0]}
        material={cabinetMat}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[panelT, visibleH, d]} />
      </mesh>

      {/* Right outer full-height gable panel flush with alcove corner (x = 624.5) */}
      <mesh
        position={[w / 2 - panelT / 2, visibleH / 2, 0]}
        material={cabinetMat}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[panelT, visibleH, d]} />
      </mesh>

      {/* Bright white satin melamine interior lining on inner side faces */}
      <mesh position={[-w / 2 + panelT + 0.001, visibleH / 2, shelfZ]} material={cabinetInnerMat}>
        <boxGeometry args={[0.002, visibleH - 0.02, innerD]} />
      </mesh>
      <mesh position={[w / 2 - panelT - 0.001, visibleH / 2, shelfZ]} material={cabinetInnerMat}>
        <boxGeometry args={[0.002, visibleH - 0.02, innerD]} />
      </mesh>

      {/* Rear melamine cabinet back panel */}
      <mesh
        position={[0, visibleH / 2, d / 2 - backT / 2]}
        material={cabinetInnerMat}
        receiveShadow
      >
        <boxGeometry args={[innerW, visibleH, backT]} />
      </mesh>

      {/* Bottom Open Niche: Official IKEA UDDARP 500 8 kg Washing Machine (facing north -Z) */}
      <IkeaUddarpApplianceGLTF url={UDDARP_WASHER_GLB_URL} position={[0, 0, -0.025]} />

      {/* Shelf 1 separating washing machine (0..84.4 cm) and dryer (88.2..172.6 cm) */}
      {visibleH > shelf1CenterY + shelfT / 2 && (
        <group>
          <mesh
            position={[0, shelf1CenterY, shelfZ]}
            material={cabinetInnerMat}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[innerW, shelfT, innerD]} />
          </mesh>
          {/* Matching NCS S 4005-Y50R front edge band visible under bottom of dryer doors */}
          <mesh position={[0, shelf1CenterY, -d / 2 + doorT + 0.001]} material={cabinetMat}>
            <boxGeometry args={[innerW, shelfT, 0.002]} />
          </mesh>
        </group>
      )}

      {/* Upper sections hidden cleanly in 120 cm wall cutaway mode */}
      {showUpperSections && (
        <group>
          {/* Middle Compartment: Official IKEA UDDARP 500 8 kg Heat-Pump Tumble Dryer */}
          <IkeaUddarpApplianceGLTF url={UDDARP_DRYER_GLB_URL} position={[0, 0.882, -0.004]} />

          {/* Shelf 2 separating tumble dryer and Vallox 101 MV recuperator */}
          <mesh
            position={[0, shelf2CenterY, shelfZ]}
            material={cabinetInnerMat}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[innerW, shelfT, innerD]} />
          </mesh>

          {/* Top Compartment: Real-scale Vallox 101 MV (598 x 449 x 596 mm) + siphon + 4 ducts */}
          <Vallox101MvUnit3D position={[0, 2.08, 0.024]} />

          {/* Top front structural rail behind upper door (leaves ceiling open for 4x Ø125 ducts) */}
          <mesh position={[0, h - 0.01, -d / 2 + doorT + 0.03]} material={cabinetInnerMat} receiveShadow>
            <boxGeometry args={[innerW, 0.02, 0.06]} />
          </mesh>

          {/* Subtle dark shadow backing strips behind door gaps so reveals look razor sharp */}
          <mesh position={[0, dryerDoorTopY + doorGap / 2, -d / 2 + doorT + 0.001]} material={shadowRevealMat}>
            <boxGeometry args={[innerW, 0.006, 0.002]} />
          </mesh>

          {/* Interactive Dual Hinged Doors for Middle Dryer Section (click to open) */}
          <group
            ref={leftDryerPivotRef}
            position={[-innerW / 2 + doorGap, dryerDoorCenterY, doorFrontZ]}
            onClick={handleToggleDryerDoors}
          >
            <mesh position={[dryerLeafW / 2, 0, 0]} material={cabinetMat} castShadow receiveShadow>
              <boxGeometry args={[dryerLeafW, dryerDoorH, doorT]} />
            </mesh>
          </group>

          <group
            ref={rightDryerPivotRef}
            position={[innerW / 2 - doorGap, dryerDoorCenterY, doorFrontZ]}
            onClick={handleToggleDryerDoors}
          >
            <mesh position={[-dryerLeafW / 2, 0, 0]} material={cabinetMat} castShadow receiveShadow>
              <boxGeometry args={[dryerLeafW, dryerDoorH, doorT]} />
            </mesh>
          </group>

          {/* Interactive Full-Width Upper Service Door for Vallox 101 MV (opens right along west wall on click) */}
          <group
            ref={valloxPivotRef}
            position={[-innerW / 2 + doorGap, valloxDoorCenterY, doorFrontZ]}
            onClick={handleToggleValloxDoor}
          >
            <mesh position={[valloxDoorW / 2, 0, 0]} material={cabinetMat} castShadow receiveShadow>
              <boxGeometry args={[valloxDoorW, valloxDoorH, doorT]} />
            </mesh>
          </group>
        </group>
      )}
    </group>
  );
});
