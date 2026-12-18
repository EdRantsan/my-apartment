import React, { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

let cachedPageEdgeTexture: THREE.CanvasTexture | null = null;
const spineTextureCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates a cached fine layered paper-block texture for realistic hardcover book page edges.
 */
function getPageEdgeTexture(): THREE.CanvasTexture {
  if (cachedPageEdgeTexture) return cachedPageEdgeTexture;

  const W = 128;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EFE9DC';
  ctx.fillRect(0, 0, W, H);

  for (let y = 0; y < H; y += 2) {
    const shade = 224 + Math.round(Math.sin(y * 1.7) * 11);
    ctx.fillStyle = `rgb(${shade}, ${shade - 6}, ${shade - 18})`;
    ctx.fillRect(0, y, W, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedPageEdgeTexture = tex;
  return tex;
}

/**
 * Generates a cached minimalist Kinfolk/Phaidon-style cloth book spine & cover texture
 * with subtle linen weave and crisp debossed editorial title rules.
 */
function getBookClothTexture(bgHex: string, accentHex: string, key: string): THREE.CanvasTexture {
  const cached = spineTextureCache.get(key);
  if (cached) return cached;

  const W = 128;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, W, H);

  // Delicate woven bookbinding linen micro-grain
  for (let y = 0; y < H; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(0, y, W, 1);
  }
  for (let x = 0; x < W; x += 3) {
    ctx.fillStyle = 'rgba(0,0,0,0.025)';
    ctx.fillRect(x, 0, 1, H);
  }

  // Minimalist debossed editorial spine bands & publisher mark
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.82;
  ctx.fillRect(W * 0.22, H * 0.14, W * 0.56, 3);
  ctx.fillRect(W * 0.34, H * 0.24, W * 0.32, H * 0.34);
  ctx.fillStyle = bgHex;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(W * 0.42, H * 0.27, W * 0.16, H * 0.28);

  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.75;
  ctx.fillRect(W * 0.26, H * 0.84, W * 0.48, 2.5);
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.9, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  spineTextureCache.set(key, tex);
  return tex;
}

interface HardcoverBookProps {
  /** Spine thickness (X when standing, Y when lying) */
  thickness: number;
  /** Book tall dimension (A5 ~ 21 cm) */
  height: number;
  /** Book fore-edge depth (A5 ~ 14.8 cm) */
  depth: number;
  coverMat: THREE.MeshStandardMaterial;
  spineMat: THREE.MeshStandardMaterial;
  pagesMat: THREE.MeshStandardMaterial;
  position: [number, number, number];
  rotation?: [number, number, number];
}

/**
 * Single realistic A5 hardcover book with overhanging cloth boards (+2.5 mm),
 * subtle rounded spine facing +Z, and recessed layered cream page block.
 */
const HardcoverBookMesh = React.memo(function HardcoverBookMesh({
  thickness,
  height,
  depth,
  coverMat,
  spineMat,
  pagesMat,
  position,
  rotation = [0, 0, 0],
}: HardcoverBookProps) {
  const boardT = 0.0024;
  const overhang = 0.0028;
  const innerT = Math.max(0.006, thickness - boardT * 2);
  const pagesH = height - overhang * 2;
  const pagesD = depth - overhang - boardT;

  return (
    <group position={position} rotation={rotation}>
      {/* Left cover board */}
      <mesh position={[-(thickness / 2 - boardT / 2), 0, 0]} material={coverMat} castShadow receiveShadow>
        <boxGeometry args={[boardT, height, depth]} />
      </mesh>
      {/* Right cover board */}
      <mesh position={[thickness / 2 - boardT / 2, 0, 0]} material={coverMat} castShadow receiveShadow>
        <boxGeometry args={[boardT, height, depth]} />
      </mesh>
      {/* Spine facing +Z (toward living room sofa) */}
      <mesh position={[0, 0, depth / 2 - boardT / 2]} material={spineMat} castShadow receiveShadow>
        <boxGeometry args={[thickness, height, boardT]} />
      </mesh>
      {/* Subtle rounded spine rib */}
      <mesh
        position={[0, 0, depth / 2 - 0.0006]}
        scale={[1, 1, 0.28]}
        material={spineMat}
        castShadow
      >
        <cylinderGeometry args={[thickness * 0.48, thickness * 0.48, height - 0.001, 12]} />
      </mesh>
      {/* Recessed cream paper page block */}
      <mesh position={[0, 0, -boardT / 2 - overhang / 2]} material={pagesMat} receiveShadow>
        <boxGeometry args={[innerT, pagesH, pagesD]} />
      </mesh>
    </group>
  );
});

/**
 * Editorial styling of 5 A5 hardcover books inside the open 35x35 walnut EKET cube:
 * - Right side: 3 standing A5 volumes against the right inner wall (innermost casually leaning 6.3 deg)
 * - Left side: 2 stacked horizontal A5 volumes (top book subtly turned -6.3 deg for organic life)
 * Mounted at the exact inner shelf floor (x = cubeCx, y = footH + 1.72 cm).
 */
export const EketCubeBooks3D = React.memo(function EketCubeBooks3D({
  position,
}: {
  position: [number, number, number];
}) {
  const { gl, invalidate } = useThree();

  const mats = useMemo(() => {
    const pageTex = getPageEdgeTexture();
    const pagesMat = new THREE.MeshStandardMaterial({
      map: pageTex,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.25,
    });

    const makeBookMats = (key: string, coverHex: string, accentHex: string) => {
      const spineTex = getBookClothTexture(coverHex, accentHex, key);
      return {
        cover: new THREE.MeshStandardMaterial({
          color: coverHex,
          roughness: 0.82,
          metalness: 0.02,
          envMapIntensity: 0.35,
        }),
        spine: new THREE.MeshStandardMaterial({
          map: spineTex,
          roughness: 0.78,
          metalness: 0.02,
          envMapIntensity: 0.38,
        }),
      };
    };

    return {
      pagesMat,
      // 3 standing books on right (charcoal, cream linen, warm terracotta)
      charcoal: makeBookMats('bk-charcoal', '#26292E', '#E8DFCF'),
      cream: makeBookMats('bk-cream', '#EBE3D4', '#2F2C28'),
      terracotta: makeBookMats('bk-terra', '#B6563C', '#F2E8D8'),
      // 2 horizontal stacked books on left (sage olive + warm sand ochre)
      sage: makeBookMats('bk-sage', '#5C6956', '#EFE8DA'),
      ochre: makeBookMats('bk-ochre', '#C9A46D', '#24211E'),
    };
  }, []);

  useEffect(() => {
    return () => {
      mats.pagesMat.dispose();
      [mats.charcoal, mats.cream, mats.terracotta, mats.sage, mats.ochre].forEach((b) => {
        b.cover.dispose();
        b.spine.dispose();
      });
    };
  }, [mats]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  return (
    <group position={position}>
      {/* RIGHT SIDE: 3 Standing A5 Hardcover Books */}
      {/* 1. Rightmost: Deep charcoal linen (flush near right inner cube wall +0.158) */}
      <HardcoverBookMesh
        thickness={0.028}
        height={0.212}
        depth={0.148}
        coverMat={mats.charcoal.cover}
        spineMat={mats.charcoal.spine}
        pagesMat={mats.pagesMat}
        position={[0.142, 0.106, 0.068]}
      />
      {/* 2. Middle standing: Warm cream linen */}
      <HardcoverBookMesh
        thickness={0.024}
        height={0.204}
        depth={0.145}
        coverMat={mats.cream.cover}
        spineMat={mats.cream.spine}
        pagesMat={mats.pagesMat}
        position={[0.114, 0.102, 0.063]}
      />
      {/* 3. Inner standing: Warm terracotta cloth, casually leaning 6.3 deg right onto book 2 */}
      <HardcoverBookMesh
        thickness={0.026}
        height={0.21}
        depth={0.148}
        coverMat={mats.terracotta.cover}
        spineMat={mats.terracotta.spine}
        pagesMat={mats.pagesMat}
        position={[0.0766, 0.1058, 0.066]}
        rotation={[0, 0, -0.11]}
      />

      {/* LEFT SIDE: 2 Horizontal Stacked A5 Hardcover Books (spines facing front +Z) */}
      {/* 4. Bottom flat book: Muted sage-olive linen */}
      <HardcoverBookMesh
        thickness={0.03}
        height={0.194}
        depth={0.142}
        coverMat={mats.sage.cover}
        spineMat={mats.sage.spine}
        pagesMat={mats.pagesMat}
        position={[-0.055, 0.015, 0.068]}
        rotation={[0, 0.03, Math.PI / 2]}
      />
      {/* 5. Top flat book: Warm sand ochre cloth, subtly turned -6.3 deg */}
      <HardcoverBookMesh
        thickness={0.024}
        height={0.184}
        depth={0.136}
        coverMat={mats.ochre.cover}
        spineMat={mats.ochre.spine}
        pagesMat={mats.pagesMat}
        position={[-0.058, 0.042, 0.065]}
        rotation={[0, -0.11, Math.PI / 2]}
      />
    </group>
  );
});
