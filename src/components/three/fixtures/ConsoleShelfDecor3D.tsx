import React, { useEffect, useMemo } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';

let cachedArtPosterTex: THREE.CanvasTexture | null = null;
let cachedCandleLabelTex: THREE.CanvasTexture | null = null;
let cachedPageBlockTex: THREE.CanvasTexture | null = null;

function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Generates a high-resolution Scandinavian minimalist B&W architectural gallery poster
 * inside a crisp wide museum passe-partout mat for the leaning A4 black frame.
 */
function getFramedPosterTexture(): THREE.CanvasTexture {
  if (cachedArtPosterTex) return cachedArtPosterTex;

  const W = 512;
  const H = 724; // Exact A4 1:1.414 aspect ratio
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // 1. Crisp warm-white museum passe-partout mat border
  ctx.fillStyle = '#F5F2EB';
  ctx.fillRect(0, 0, W, H);

  // Subtle paper texture across mat
  for (let i = 0; i < 1600; i++) {
    const px = Math.floor(hash2(i, 1, 17) * W);
    const py = Math.floor(hash2(i, 2, 29) * H);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.015)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(px, py, 2, 2);
  }

  // Inner mat bevel cutout window
  const mx = 68;
  const my = 78;
  const mw = W - mx * 2;
  const mh = H - my * 2 - 22;

  // Soft beveled mat inner shadow
  ctx.fillStyle = '#DCD7CC';
  ctx.fillRect(mx - 3, my - 3, mw + 6, mh + 6);
  ctx.fillStyle = '#EFECE4';
  ctx.fillRect(mx, my, mw, mh);

  // 2. Minimalist B&W Scandinavian Architectural & Shadow Print inside window
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, mw, mh);
  ctx.clip();

  // Warm archival paper backdrop inside print
  const bgGrad = ctx.createLinearGradient(mx, my, mx + mw, my + mh);
  bgGrad.addColorStop(0, '#EBE7DF');
  bgGrad.addColorStop(0.55, '#DFDBD1');
  bgGrad.addColorStop(1, '#CFCAC0');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(mx, my, mw, mh);

  // Bold architectural sunlit concrete colonnade / Bauhaus arch silhouette
  ctx.fillStyle = '#1C1D20';
  ctx.fillRect(mx, my + mh * 0.16, mw * 0.44, mh * 0.84);

  // Soft arched negative cutout bathed in diagonal morning sunlight
  ctx.fillStyle = '#ECE9E1';
  ctx.beginPath();
  const archX = mx + mw * 0.44;
  const archY = my + mh * 0.42;
  const archR = mw * 0.34;
  ctx.arc(archX, archY, archR, Math.PI, 0, false);
  ctx.lineTo(archX + archR, my + mh);
  ctx.lineTo(archX - archR, my + mh);
  ctx.closePath();
  ctx.fill();

  // Crisp diagonal architectural shadow cast across the arch interior
  ctx.fillStyle = 'rgba(28, 30, 34, 0.24)';
  ctx.beginPath();
  ctx.moveTo(mx + mw * 0.1, my + mh * 0.56);
  ctx.lineTo(mx + mw * 0.78, my + mh * 0.28);
  ctx.lineTo(mx + mw * 0.78, my + mh);
  ctx.lineTo(mx + mw * 0.1, my + mh);
  ctx.closePath();
  ctx.fill();

  // Sculptural dark minimalist monolith & sun-orb accent (classic Nordic print geometry)
  ctx.fillStyle = '#25272C';
  ctx.beginPath();
  ctx.arc(mx + mw * 0.69, my + mh * 0.25, mw * 0.135, 0, Math.PI * 2);
  ctx.fill();

  // Crisp fine architectural horizon line + vertical stair shadow lines
  ctx.strokeStyle = '#1A1B1E';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(mx + mw * 0.12, my + mh * 0.78);
  ctx.lineTo(mx + mw * 0.9, my + mh * 0.78);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(26, 27, 30, 0.45)';
  ctx.lineWidth = 1.4;
  for (let s = 0; s < 6; s++) {
    const sy = my + mh * (0.81 + s * 0.026);
    ctx.beginPath();
    ctx.moveTo(mx + mw * (0.28 + s * 0.06), sy);
    ctx.lineTo(mx + mw * 0.9, sy);
    ctx.stroke();
  }
  ctx.restore();

  // Understated Swiss gallery caption below mat window
  ctx.fillStyle = '#57534E';
  ctx.font = '600 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NORDIC FORM  ·  NO. 04', W / 2, H - 36);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  cachedArtPosterTex = tex;
  return tex;
}

/**
 * Generates a minimalist apothecary paper label for the dark amber-glass scented candle.
 */
function getCandleLabelTexture(): THREE.CanvasTexture {
  if (cachedCandleLabelTex) return cachedCandleLabelTex;

  const W = 256;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F3EFE6';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#C9C1B4';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  ctx.fillStyle = '#23201D';
  ctx.font = '600 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NO. 04', W / 2, 48);
  ctx.font = '500 13px sans-serif';
  ctx.fillStyle = '#575049';
  ctx.fillText('CEDAR & AMBER', W / 2, 74);
  ctx.font = '400 10px sans-serif';
  ctx.fillStyle = '#857C72';
  ctx.fillText('HAND POURED  ·  240G', W / 2, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedCandleLabelTex = tex;
  return tex;
}

/**
 * Generates crisp horizontal paper-page edge striations for the hardcover book blocks.
 */
function getPageBlockTexture(): THREE.CanvasTexture {
  if (cachedPageBlockTex) return cachedPageBlockTex;

  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#EDE8DC';
  ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 2) {
    const shade = 216 + Math.round((hash2(y, 3, 55) - 0.5) * 24);
    ctx.fillStyle = `rgb(${shade},${shade - 5},${shade - 13})`;
    ctx.fillRect(0, y, S, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedPageBlockTex = tex;
  return tex;
}

interface BookSpec {
  w: number;
  d: number;
  h: number;
  coverHex: string;
  dx: number;
  dz: number;
  rotY: number;
}

/**
 * 4 curated horizontal coffee-table hardcover books styled in the living room palette
 * (midnight navy, warm oatmeal, charcoal graphite, muted walnut terracotta).
 */
const CONSOLE_BOOKS: BookSpec[] = [
  { w: 0.265, d: 0.175, h: 0.031, coverHex: '#1A2740', dx: 0.0, dz: 0.0, rotY: 0.025 },
  { w: 0.252, d: 0.168, h: 0.028, coverHex: '#DDD5C7', dx: -0.005, dz: 0.002, rotY: -0.035 },
  { w: 0.242, d: 0.162, h: 0.027, coverHex: '#2B2E34', dx: 0.004, dz: -0.002, rotY: 0.018 },
  { w: 0.226, d: 0.155, h: 0.024, coverHex: '#AE6D4B', dx: -0.003, dz: 0.001, rotY: -0.022 },
];

/**
 * Curated vignette for the walnut behind-the-sofa console shelf (`elevation = 73.5 cm`):
 * - Left: organic horizontal stack of 4 linen-bound hardcover design books (~26.5 × 17.5 × 11.0 cm)
 *   topped with an artisanal dark amber-glass scented candle jar (Ø7.8 × 9.2 cm, rising above backrest).
 * - Right: thin matte-black aluminum A4 frame (23.4 × 32.0 cm) with minimalist B&W architectural
 *   poster in a wide museum white passe-partout, leaning at 10.5 deg against the rear wall.
 */
export const ConsoleShelfDecor3D = React.memo(function ConsoleShelfDecor3D({
  isSelected,
  onSelect,
}: {
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const { gl, invalidate } = useThree();

  const {
    bookCoverMats,
    pageMat,
    frameMat,
    backboardMat,
    posterMat,
    glassMat,
    candleGlassMat,
    waxMat,
    wickMat,
    candleLabelMat,
  } = useMemo(() => {
    const posterTex = getFramedPosterTexture();
    const labelTex = getCandleLabelTexture();
    const pageTex = getPageBlockTexture();

    return {
      bookCoverMats: CONSOLE_BOOKS.map(
        (b) =>
          new THREE.MeshStandardMaterial({
            color: b.coverHex,
            roughness: 0.84,
            metalness: 0.02,
            envMapIntensity: 0.35,
          }),
      ),
      pageMat: new THREE.MeshStandardMaterial({
        map: pageTex,
        roughness: 0.9,
        metalness: 0.0,
      }),
      frameMat: new THREE.MeshStandardMaterial({
        color: '#191B1F',
        roughness: 0.42,
        metalness: 0.32,
        envMapIntensity: 0.65,
      }),
      backboardMat: new THREE.MeshStandardMaterial({
        color: '#2A2724',
        roughness: 0.88,
        metalness: 0.0,
      }),
      posterMat: new THREE.MeshStandardMaterial({
        map: posterTex,
        roughness: 0.72,
        metalness: 0.0,
        envMapIntensity: 0.25,
      }),
      glassMat: new THREE.MeshPhysicalMaterial({
        color: '#FFFFFF',
        roughness: 0.06,
        metalness: 0.0,
        clearcoat: 0.85,
        clearcoatRoughness: 0.06,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
      }),
      candleGlassMat: new THREE.MeshPhysicalMaterial({
        color: '#4E2308',
        roughness: 0.09,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        reflectivity: 0.88,
        envMapIntensity: 1.05,
      }),
      waxMat: new THREE.MeshStandardMaterial({
        color: '#F1EAD9',
        roughness: 0.56,
        metalness: 0.0,
      }),
      wickMat: new THREE.MeshStandardMaterial({
        color: '#1E1A17',
        roughness: 0.95,
      }),
      candleLabelMat: new THREE.MeshStandardMaterial({
        map: labelTex,
        roughness: 0.82,
        metalness: 0.0,
      }),
    };
  }, []);

  useEffect(() => {
    return () => {
      bookCoverMats.forEach((m) => m.dispose());
      pageMat.dispose();
      frameMat.dispose();
      backboardMat.dispose();
      posterMat.dispose();
      glassMat.dispose();
      candleGlassMat.dispose();
      waxMat.dispose();
      wickMat.dispose();
      candleLabelMat.dispose();
    };
  }, [
    bookCoverMats,
    pageMat,
    frameMat,
    backboardMat,
    posterMat,
    glassMat,
    candleGlassMat,
    waxMat,
    wickMat,
    candleLabelMat,
  ]);

  useEffect(() => {
    const em = isSelected ? '#D97706' : '#000000';
    const ei = isSelected ? 0.16 : 0;
    frameMat.emissive.set(em);
    frameMat.emissiveIntensity = ei;
    bookCoverMats.forEach((m) => {
      m.emissive.set(em);
      m.emissiveIntensity = ei;
    });
    invalidate();
  }, [frameMat, bookCoverMats, isSelected, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  // Compute cumulative Y for each book in the stack
  let stackY = 0;
  const bookLayouts = CONSOLE_BOOKS.map((b, i) => {
    const yBottom = stackY;
    stackY += b.h;
    return { ...b, yBottom, idx: i };
  });
  const totalBookStackH = stackY; // 0.110 m

  // Local group center spans width = 62 cm (-0.31..+0.31 m), depth = 19 cm (-0.095..+0.095 m)
  // Left side: 4 books + dark amber candle at x = -0.155 m
  // Right side: leaning A4 matte-black frame at x = +0.175 m, resting against rear wall (+Z = +0.095 m)
  const frameW = 0.234;
  const frameH = 0.32;
  const frameD = 0.018;
  const border = 0.012;
  const leanRad = 0.175; // ~10 deg natural backward lean against the wall (+Z)
  // Position bottom edge so top rear corner (z = zBase + frameH * sin(10 deg)) kisses wall at z = +0.094 m
  const frameBaseZ = 0.094 - frameH * Math.sin(leanRad) - frameD * 0.5;

  return (
    <group onClick={onSelect}>
      {/* === 1. HORIZONTAL STACK OF 4 HARDCOVER DESIGN BOOKS (left side of vignette) === */}
      <group position={[-0.155, 0, -0.002]}>
        {bookLayouts.map((b) => {
          const coverT = 0.0028;
          const innerH = b.h - coverT * 2;
          const coverMat = bookCoverMats[b.idx];
          return (
            <group
              key={`console-book-${b.idx}`}
              position={[b.dx, b.yBottom, b.dz]}
              rotation={[0, b.rotY, 0]}
            >
              {/* Bottom cover board */}
              <mesh position={[0, coverT / 2, 0]} material={coverMat} castShadow receiveShadow>
                <boxGeometry args={[b.w, coverT, b.d]} />
              </mesh>
              {/* Top cover board */}
              <mesh position={[0, b.h - coverT / 2, 0]} material={coverMat} castShadow receiveShadow>
                <boxGeometry args={[b.w, coverT, b.d]} />
              </mesh>
              {/* Spine facing the living room (-Z) */}
              <mesh
                position={[0, b.h / 2, -b.d / 2 + coverT / 2]}
                material={coverMat}
                castShadow
                receiveShadow
              >
                <boxGeometry args={[b.w, b.h, coverT]} />
              </mesh>
              {/* Recessed paper page block */}
              <mesh position={[0, b.h / 2, coverT * 0.5]} material={pageMat} receiveShadow>
                <boxGeometry args={[b.w - 0.007, innerH, b.d - 0.007]} />
              </mesh>
            </group>
          );
        })}

        {/* === 2. ARTISANAL DARK AMBER-GLASS SCENTED CANDLE JAR ON TOP OF BOOKS === */}
        <group position={[0.012, totalBookStackH, -0.004]} rotation={[0, -0.18, 0]}>
          {/* Dark amber glass vessel (Ø7.8 × 9.2 cm) */}
          <mesh position={[0, 0.046, 0]} material={candleGlassMat} castShadow receiveShadow>
            <cylinderGeometry args={[0.039, 0.0375, 0.092, 32]} />
          </mesh>
          {/* Creamy soy wax top recessed 8 mm below glass rim */}
          <mesh position={[0, 0.083, 0]} material={waxMat} receiveShadow>
            <cylinderGeometry args={[0.0355, 0.0355, 0.008, 28]} />
          </mesh>
          {/* Charred dark cotton wick */}
          <mesh position={[0, 0.09, 0]} material={wickMat}>
            <cylinderGeometry args={[0.0014, 0.0014, 0.009, 8]} />
          </mesh>
          {/* Curved front apothecary paper label facing living room (-Z) */}
          <mesh position={[0, 0.047, 0]} rotation={[0, Math.PI * 0.68, 0]} material={candleLabelMat}>
            <cylinderGeometry args={[0.0393, 0.0384, 0.046, 24, 1, true, 0, Math.PI * 0.64]} />
          </mesh>
        </group>
      </group>

      {/* === 3. LEANING MATTE-BLACK A4 FRAME WITH B&W ARCHITECTURAL POSTER (right side) === */}
      <group position={[0.175, 0, frameBaseZ]} rotation={[leanRad, -0.04, 0]}>
        <group position={[0, frameH / 2, 0]}>
          {/* Top & bottom matte-black aluminum rails */}
          <mesh position={[0, frameH / 2 - border / 2, 0]} material={frameMat} castShadow receiveShadow>
            <boxGeometry args={[frameW, border, frameD]} />
          </mesh>
          <mesh position={[0, -frameH / 2 + border / 2, 0]} material={frameMat} castShadow receiveShadow>
            <boxGeometry args={[frameW, border, frameD]} />
          </mesh>
          {/* Left & right matte-black aluminum stiles */}
          <mesh position={[-frameW / 2 + border / 2, 0, 0]} material={frameMat} castShadow receiveShadow>
            <boxGeometry args={[border, frameH - border * 2, frameD]} />
          </mesh>
          <mesh position={[frameW / 2 - border / 2, 0, 0]} material={frameMat} castShadow receiveShadow>
            <boxGeometry args={[border, frameH - border * 2, frameD]} />
          </mesh>

          {/* Rear MDF backing board */}
          <mesh position={[0, 0, frameD / 2 - 0.002]} material={backboardMat} castShadow receiveShadow>
            <boxGeometry args={[frameW - border * 1.4, frameH - border * 1.4, 0.003]} />
          </mesh>

          {/* A4 B&W architectural poster inside wide white museum passe-partout (facing -Z toward room) */}
          <mesh position={[0, 0, -frameD / 2 + 0.005]} rotation={[0, Math.PI, 0]} material={posterMat}>
            <planeGeometry args={[frameW - border * 2, frameH - border * 2]} />
          </mesh>

          {/* Subtle reflective anti-glare glass pane */}
          <mesh position={[0, 0, -frameD / 2 + 0.0022]} rotation={[0, Math.PI, 0]} material={glassMat}>
            <planeGeometry args={[frameW - border * 2, frameH - border * 2]} />
          </mesh>
        </group>
      </group>
    </group>
  );
});
