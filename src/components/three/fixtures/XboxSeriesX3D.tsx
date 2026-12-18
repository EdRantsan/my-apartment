import React, { useEffect, useMemo, useState } from 'react';
import { RoundedBox } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';

let cachedTopGrilleTex: THREE.CanvasTexture | null = null;
let cachedXboxLogoTex: THREE.CanvasTexture | null = null;

/**
 * Generates the signature concave perforated top cooling grille of Xbox Series X:
 * dark matte chassis perimeter, concentric array of crisp circular vent holes, and
 * subtle optical Xbox Green (#107C10) inner layer peeking through the center vents.
 */
function getXboxTopGrilleTexture(): THREE.CanvasTexture {
  if (cachedTopGrilleTex) return cachedTopGrilleTex;

  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Matte charcoal top dish shading (subtle concave radial vignette toward center)
  const dishGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.56);
  dishGrad.addColorStop(0.0, '#131518');
  dishGrad.addColorStop(0.62, '#1A1C20');
  dishGrad.addColorStop(1.0, '#22252A');
  ctx.fillStyle = dishGrad;
  ctx.fillRect(0, 0, size, size);

  // Regular hexagonal/grid vent array inside the circular concave top dish
  const spacing = 22;
  const holeR = 7.4;
  const maxDishR = size * 0.41;

  for (let row = -11; row <= 11; row++) {
    for (let col = -11; col <= 11; col++) {
      const hx = cx + col * spacing + (row % 2 === 0 ? 0 : spacing * 0.5);
      const hy = cy + row * (spacing * 0.88);
      const dist = Math.hypot(hx - cx, hy - cy);
      if (dist > maxDishR) continue;

      // Deep dark hole interior
      ctx.fillStyle = '#07080A';
      ctx.beginPath();
      ctx.arc(hx, hy, holeR, 0, Math.PI * 2);
      ctx.fill();

      // Signature Xbox Green (#107C10) optical inner paint ring visible inside inner/mid holes
      if (dist < maxDishR * 0.78) {
        const greenStrength = 1 - dist / (maxDishR * 0.88);
        ctx.strokeStyle = `rgba(22, 163, 44, ${0.42 + greenStrength * 0.52})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(hx, hy, holeR * 0.62, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  cachedTopGrilleTex = tex;
  return tex;
}

/**
 * Generates the iconic circular glowing white Xbox sphere power button icon.
 */
function getXboxLogoTexture(): THREE.CanvasTexture {
  if (cachedXboxLogoTex) return cachedXboxLogoTex;

  const size = 128;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Dark matte circular button housing
  ctx.fillStyle = '#181A1E';
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.fill();

  // Crisp glowing white Xbox X-arcs
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 28, cy - 28);
  ctx.quadraticCurveTo(cx, cy - 4, cx + 28, cy + 28);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx + 28, cy - 28);
  ctx.quadraticCurveTo(cx, cy - 4, cx - 28, cy + 28);
  ctx.stroke();

  // Subtle circular border ring
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedXboxLogoTex = tex;
  return tex;
}

/**
 * Museum-grade 1:1 CAD 3D model of Microsoft Xbox Series X (matte black, 151 x 151 x 301 mm):
 * - Standing vertical monolith on integrated circular low-profile matte pedestal
 * - Recessed concave top vent dish with concentric vent array & signature Xbox Green inner accents
 * - Front-left illuminated Xbox power logo (click toggles power LED on/off), Ultra HD Blu-ray
 *   disc slot + eject button, and front-right USB-A port + pairing button
 */
export const XboxSeriesX3D = React.memo(function XboxSeriesX3D({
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
  const [isPoweredOn, setIsPoweredOn] = useState(true);

  const materials = useMemo(() => {
    const topGrilleTex = getXboxTopGrilleTexture();
    const logoTex = getXboxLogoTexture();

    const chassisMat = new THREE.MeshStandardMaterial({
      color: '#191B1F',
      roughness: 0.56,
      metalness: 0.08,
      envMapIntensity: 0.55,
    });
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#121417',
      roughness: 0.68,
      metalness: 0.06,
    });
    const topGrilleMat = new THREE.MeshStandardMaterial({
      map: topGrilleTex,
      roughness: 0.52,
      metalness: 0.14,
      envMapIntensity: 0.6,
    });
    const slotDarkMat = new THREE.MeshStandardMaterial({
      color: '#060708',
      roughness: 0.85,
      metalness: 0.1,
    });
    const buttonMat = new THREE.MeshStandardMaterial({
      color: '#262930',
      roughness: 0.42,
      metalness: 0.25,
    });
    const powerLogoMat = new THREE.MeshStandardMaterial({
      map: logoTex,
      emissiveMap: logoTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 1.4,
      roughness: 0.3,
      metalness: 0.1,
      transparent: true,
    });

    return { chassisMat, baseMat, topGrilleMat, slotDarkMat, buttonMat, powerLogoMat };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  useEffect(() => {
    materials.chassisMat.emissive.set(isSelected ? '#D97706' : '#000000');
    materials.chassisMat.emissiveIntensity = isSelected ? 0.14 : 0;
    invalidate();
  }, [materials, isSelected, invalidate]);

  useEffect(() => {
    materials.powerLogoMat.emissiveIntensity = isPoweredOn ? 1.4 : 0.0;
    invalidate();
  }, [materials, isPoweredOn, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    onSelect(e);
    if (e.delta <= 5) {
      setIsPoweredOn((prev) => !prev);
    }
  };

  const baseH = 0.005;
  const bodyH = h - baseH;

  return (
    <group onClick={handleClick}>
      {/* 1. Integrated circular low-profile bottom stand (5 mm) */}
      <mesh position={[0, baseH / 2, 0]} material={materials.baseMat} castShadow receiveShadow>
        <cylinderGeometry args={[w * 0.46, w * 0.47, baseH, 40]} />
      </mesh>

      {/* 2. Bead-blasted matte charcoal-black vertical monolith chassis (151 x 296 x 151 mm) */}
      <RoundedBox
        args={[w, bodyH, d]}
        radius={0.004}
        smoothness={3}
        position={[0, baseH + bodyH / 2, 0]}
        material={materials.chassisMat}
        castShadow
        receiveShadow
      />

      {/* 3. Signature recessed top vent grille with Xbox Green optical inner ring */}
      <mesh
        position={[0, h + 0.0004, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={materials.topGrilleMat}
        receiveShadow
      >
        <planeGeometry args={[w - 0.01, d - 0.01]} />
      </mesh>

      {/* 4. Front Face Details (+Z facing living room sofa) */}
      {/* Top-left illuminated Xbox power logo button (Ø16 mm) */}
      <mesh
        position={[-w / 2 + 0.024, h - 0.025, d / 2 + 0.0006]}
        material={materials.powerLogoMat}
      >
        <circleGeometry args={[0.0082, 24]} />
      </mesh>

      {/* Lower-left vertical Ultra HD Blu-ray disc slot (122 mm tall x 3.2 mm wide) + eject button */}
      <mesh
        position={[-w / 2 + 0.024, baseH + 0.072, d / 2 + 0.0005]}
        material={materials.slotDarkMat}
      >
        <boxGeometry args={[0.0032, 0.122, 0.0014]} />
      </mesh>
      <mesh
        position={[-w / 2 + 0.024, baseH + 0.141, d / 2 + 0.0008]}
        material={materials.buttonMat}
      >
        <boxGeometry args={[0.004, 0.007, 0.0014]} />
      </mesh>

      {/* Lower-right front USB-A 3.1 port + round pairing button */}
      <mesh
        position={[w / 2 - 0.024, baseH + 0.024, d / 2 + 0.0005]}
        material={materials.slotDarkMat}
      >
        <boxGeometry args={[0.0065, 0.015, 0.0014]} />
      </mesh>
      <mesh
        position={[w / 2 - 0.024, baseH + 0.043, d / 2 + 0.0008]}
        rotation={[Math.PI / 2, 0, 0]}
        material={materials.buttonMat}
      >
        <cylinderGeometry args={[0.0032, 0.0032, 0.0014, 14]} />
      </mesh>
    </group>
  );
});
