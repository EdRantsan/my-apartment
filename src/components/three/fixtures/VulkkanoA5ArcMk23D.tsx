import React, { useEffect, useMemo, useState } from 'react';
import { RoundedBox } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { createChromeStudioEnvMap } from '../textures3d';

interface CachedWoodPbr {
  map: THREE.Texture;
  normalMap: THREE.CanvasTexture;
}

interface CachedConeTex {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

interface CachedCapTex {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

let cachedVulkkanoWood: CachedWoodPbr | null = null;
const woodLoadListeners = new Set<() => void>();
let cachedConeTex: CachedConeTex | null = null;
let cachedCapTex: CachedCapTex | null = null;
let cachedPowderBumpTex: THREE.CanvasTexture | null = null;
let cachedSilkBumpTex: THREE.CanvasTexture | null = null;
let cachedGreyGrilleTex: THREE.CanvasTexture | null = null;
let cachedGrilleBadgeTex: THREE.CanvasTexture | null = null;

function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(u: number, v: number, px: number, py: number, seed: number): number {
  const gx = u * px;
  const gy = v * py;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const wx0 = ((x0 % px) + px) % px;
  const wy0 = ((y0 % py) + py) % py;
  const wx1 = (wx0 + 1) % px;
  const wy1 = (wy0 + 1) % py;
  const n00 = hash2(wx0, wy0, seed);
  const n10 = hash2(wx1, wy0, seed);
  const n01 = hash2(wx0, wy1, seed);
  const n11 = hash2(wx1, wy1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

/**
 * Loads the asymmetric 1024x1024 photographic Vulkkano wood veneer (`public/textures/vulkkano-wood.webp`)
 * and derives a crisp 512x512 tangent-space Sobel normal map once (module-cached).
 */
function getVulkkanoWoodPbr(onLoaded?: () => void): CachedWoodPbr {
  if (onLoaded) woodLoadListeners.add(onLoaded);
  if (cachedVulkkanoWood) return cachedVulkkanoWood;

  const N = 512;
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = N;
  normalCanvas.height = N;
  const nCtx = normalCanvas.getContext('2d')!;
  nCtx.fillStyle = 'rgb(128,128,255)';
  nCtx.fillRect(0, 0, N, N);

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 4;

  const url = `${import.meta.env.BASE_URL}textures/vulkkano-wood.webp`;
  const loader = new THREE.TextureLoader();
  const map = loader.load(url, (loadedTex) => {
    const img = loadedTex.image as CanvasImageSource | undefined;
    if (img) {
      const tmp = document.createElement('canvas');
      tmp.width = N;
      tmp.height = N;
      const tCtx = tmp.getContext('2d')!;
      tCtx.drawImage(img, 0, 0, N, N);
      const src = tCtx.getImageData(0, 0, N, N).data;

      const hField = new Float32Array(N * N);
      for (let i = 0; i < N * N; i++) {
        hField[i] = (src[i * 4] * 0.299 + src[i * 4 + 1] * 0.587 + src[i * 4 + 2] * 0.114) / 255;
      }

      const out = nCtx.createImageData(N, N);
      const dst = out.data;
      const strength = 1.85;
      const sample = (sx: number, sy: number) => hField[((sy + N) % N) * N + ((sx + N) % N)];
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const tl = sample(x - 1, y - 1);
          const t = sample(x, y - 1);
          const tr = sample(x + 1, y - 1);
          const l = sample(x - 1, y);
          const r = sample(x + 1, y);
          const bl = sample(x - 1, y + 1);
          const b = sample(x, y + 1);
          const br = sample(x + 1, y + 1);
          const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
          const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
          const invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);
          const p = (y * N + x) * 4;
          dst[p] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
          dst[p + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
          dst[p + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
          dst[p + 3] = 255;
        }
      }
      nCtx.putImageData(out, 0, 0);
      normalMap.needsUpdate = true;
    }
    loadedTex.needsUpdate = true;
    woodLoadListeners.forEach((cb) => cb());
  });

  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  cachedVulkkanoWood = { map, normalMap };
  return cachedVulkkanoWood;
}

/**
 * Generates a radial AO-baked, speckled pressed-pulp woofer cone texture (`v=0` outer rim -> `v=1`
 * inner neck at dust cap) with subtle concentric pressing striations and dark glue bead at the cap joint.
 */
function getWooferConeTexture(): CachedConeTex {
  if (cachedConeTex) return cachedConeTex;

  const W = 512;
  const H = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = W;
  cCanvas.height = H;
  const cCtx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = W;
  bCanvas.height = H;
  const bCtx = bCanvas.getContext('2d')!;

  const cImg = cCtx.createImageData(W, H);
  const bImg = bCtx.createImageData(W, H);
  const cDst = cImg.data;
  const bDst = bImg.data;

  for (let y = 0; y < H; y++) {
    // In LatheGeometry (outer->inner), v = 0 is outer rim (y=H-1 in canvas), v = 1 is inner neck (y=0 in canvas)
    const vFromOuter = 1 - y / (H - 1);
    // Natural funnel Ambient Occlusion: outer sunlit cone ~76 -> deep neck ~44
    const funnelAo = 76 - vFromOuter * 28;
    // Hairline dark glue bead seam where cone meets dust cap (inner 6%)
    const glueShadow = vFromOuter > 0.93 ? (vFromOuter - 0.93) / 0.07 * -22 : 0;
    // Subtle rim shadow right under the rubber surround overhang (outer 7%)
    const surroundAo = vFromOuter < 0.08 ? (1 - vFromOuter / 0.08) * -18 : 0;
    // Ultra-fine concentric pressed-pulp ring lines
    const rings = Math.sin(vFromOuter * 58) * 1.8;

    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      const speck = hash2(x, y, 409);
      const fiber = valueNoise2D(x / W, y / H, 96, 48, 521);
      const grain = (speck - 0.5) * 20 + (fiber - 0.5) * 11 + rings;

      const val = Math.max(16, Math.min(114, Math.round(funnelAo + glueShadow + surroundAo + grain)));
      const p = idx * 4;
      cDst[p] = val;
      cDst[p + 1] = val + 2;
      cDst[p + 2] = val + 5;
      cDst[p + 3] = 255;

      const bv = Math.max(0, Math.min(255, Math.round(128 + grain * 4.5)));
      bDst[p] = bv;
      bDst[p + 1] = bv;
      bDst[p + 2] = bv;
      bDst[p + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.colorSpace = THREE.NoColorSpace;

  cachedConeTex = { map, bumpMap };
  return cachedConeTex;
}

/**
 * Generates uniform speckled matte dust-cap texture (no AO banding, crisp pressed-paper grain).
 */
function getDustCapTexture(): CachedCapTex {
  if (cachedCapTex) return cachedCapTex;
  const S = 192;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = S;
  cCanvas.height = S;
  const cCtx = cCanvas.getContext('2d')!;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = S;
  bCanvas.height = S;
  const bCtx = bCanvas.getContext('2d')!;

  const cImg = cCtx.createImageData(S, S);
  const bImg = bCtx.createImageData(S, S);
  const cDst = cImg.data;
  const bDst = bImg.data;

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = y * S + x;
      const speck = (hash2(x, y, 811) - 0.5) * 18;
      const mid = (valueNoise2D(x / S, y / S, 40, 40, 907) - 0.5) * 10;
      const val = Math.max(28, Math.min(92, Math.round(54 + speck + mid)));
      const p = idx * 4;
      cDst[p] = val;
      cDst[p + 1] = val + 2;
      cDst[p + 2] = val + 5;
      cDst[p + 3] = 255;

      const bv = Math.max(0, Math.min(255, Math.round(128 + (speck + mid) * 4.5)));
      bDst[p] = bv;
      bDst[p + 1] = bv;
      bDst[p + 2] = bv;
      bDst[p + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.colorSpace = THREE.NoColorSpace;

  cachedCapTex = { map, bumpMap };
  return cachedCapTex;
}

/**
 * Subtle bead-blasted powder-coat micro-texture for the matte-black Ø90 mm tweeter faceplate.
 */
function getPowderCoatBump(): THREE.CanvasTexture {
  if (cachedPowderBumpTex) return cachedPowderBumpTex;
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  const dst = img.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = Math.round(128 + (hash2(x, y, 613) - 0.5) * 90);
      const p = (y * S + x) * 4;
      dst[p] = n;
      dst[p + 1] = n;
      dst[p + 2] = n;
      dst[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.NoColorSpace;
  cachedPowderBumpTex = tex;
  return tex;
}

/**
 * Fine woven-silk micro-bump for the 1" (25 mm) soft-dome tweeter.
 */
function getSilkDomeBump(): THREE.CanvasTexture {
  if (cachedSilkBumpTex) return cachedSilkBumpTex;
  const S = 96;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  const dst = img.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const weave = Math.sin(x * Math.PI * 0.5) * Math.sin(y * Math.PI * 0.5);
      const n = Math.round(128 + weave * 56);
      const p = (y * S + x) * 4;
      dst[p] = n;
      dst[p + 1] = n;
      dst[p + 2] = n;
      dst[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.colorSpace = THREE.NoColorSpace;
  cachedSilkBumpTex = tex;
  return tex;
}

/**
 * Light heather-grey woven acoustic fabric texture for the detachable magnetic grille.
 */
function getGreyGrilleClothTexture(): THREE.CanvasTexture {
  if (cachedGreyGrilleTex) return cachedGreyGrilleTex;
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#8C9096';
  ctx.fillRect(0, 0, S, S);

  for (let y = 0; y < S; y += 2) {
    for (let x = 0; x < S; x += 2) {
      const alt = ((x + y) / 2) % 2 === 0;
      const n = (hash2(x, y, 77) - 0.5) * 14;
      const v1 = Math.round((alt ? 152 : 128) + n);
      const v2 = Math.round((alt ? 132 : 146) + n);
      ctx.fillStyle = `rgb(${v1},${v1 + 1},${v1 + 2})`;
      ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = `rgb(${v2},${v2},${v2 + 2})`;
      ctx.fillRect(x + 1, y + 1, 1, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedGreyGrilleTex = tex;
  return tex;
}

/**
 * Dark-grey pill badge with crisp white "VULKKANO" lettering (used on grille & remote).
 */
function getGrilleBadgeTexture(): THREE.CanvasTexture {
  if (cachedGrilleBadgeTex) return cachedGrilleBadgeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2B2E33';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#52565E';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);

  ctx.fillStyle = '#F3F4F6';
  ctx.font = '700 32px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VULKKANO', 128, 37);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedGrilleBadgeTex = tex;
  return tex;
}

function createRoundedRectShape(w: number, h: number, radius: number, inset = 0): THREE.Shape {
  const hw = w / 2 - inset;
  const y0 = inset;
  const y1 = h - inset;
  const r = Math.max(0.001, Math.min(radius - inset * 0.5, hw * 0.45, (y1 - y0) * 0.45));

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, y0);
  shape.lineTo(hw - r, y0);
  shape.absarc(hw - r, y0 + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(hw, y1 - r);
  shape.absarc(hw - r, y1 - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-hw + r, y1);
  shape.absarc(-hw + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-hw, y0 + r);
  shape.absarc(-hw + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  shape.closePath();
  return shape;
}

function applySeamlessWoodUVs(
  geo: THREE.BufferGeometry,
  w: number,
  d: number,
  uOffset: number,
): void {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  const scaleU = 0.27;
  const scaleV = 0.29;

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);

    if (Math.abs(ny) > 0.72) {
      uv.setXY(i, (px + w / 2) / scaleU + uOffset, (pz + d / 2) / scaleV);
    } else if (Math.abs(nz) >= Math.abs(nx)) {
      uv.setXY(i, (px + w / 2) / scaleU + uOffset, py / scaleV);
    } else {
      const distFromFront = d / 2 - pz;
      const edgeU = nx > 0 ? w / 2 + distFromFront : -w / 2 - distFromFront;
      uv.setXY(i, (edgeU + w / 2) / scaleU + uOffset, py / scaleV);
    }
  }
  uv.needsUpdate = true;
}

/**
 * Miniature 1:1 CAD model of the signature Vulkkano A5 ARC MKII infrared remote control
 * (36 x 146 x 12 mm matte black body, red power button, navigation ring, 3 color DSP buttons).
 */
const VulkkanoRemote3D = React.memo(function VulkkanoRemote3D({
  position,
  rotationY,
  badgeMat,
}: {
  position: [number, number, number];
  rotationY: number;
  badgeMat: THREE.MeshStandardMaterial;
}) {
  const { bodyMat, btnDarkMat, btnRedMat, btnGreenMat, btnBlueMat, ringMat } = useMemo(() => {
    return {
      bodyMat: new THREE.MeshStandardMaterial({ color: '#17191D', roughness: 0.48, metalness: 0.14 }),
      btnDarkMat: new THREE.MeshStandardMaterial({ color: '#262930', roughness: 0.36, metalness: 0.18 }),
      btnRedMat: new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.38, metalness: 0.1 }),
      btnGreenMat: new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.38, metalness: 0.1 }),
      btnBlueMat: new THREE.MeshStandardMaterial({ color: '#2563EB', roughness: 0.38, metalness: 0.1 }),
      ringMat: new THREE.MeshStandardMaterial({ color: '#2B2F37', roughness: 0.32, metalness: 0.25 }),
    };
  }, []);

  useEffect(() => {
    return () => {
      bodyMat.dispose();
      btnDarkMat.dispose();
      btnRedMat.dispose();
      btnGreenMat.dispose();
      btnBlueMat.dispose();
      ringMat.dispose();
    };
  }, [bodyMat, btnDarkMat, btnRedMat, btnGreenMat, btnBlueMat, ringMat]);

  const rw = 0.036;
  const rh = 0.011;
  const rl = 0.146;
  const topY = rh + 0.0005;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Ergonomic matte-black remote chassis */}
      <RoundedBox
        args={[rw, rh, rl]}
        radius={0.004}
        smoothness={2}
        position={[0, rh / 2, 0]}
        material={bodyMat}
        castShadow
        receiveShadow
      />
      {/* Top row: Iconic Red Power Button (left) + Mute Button (right) */}
      <mesh position={[-0.009, topY, -0.056]} material={btnRedMat}>
        <cylinderGeometry args={[0.0042, 0.0044, 0.0018, 16]} />
      </mesh>
      <mesh position={[0.009, topY, -0.056]} material={btnDarkMat}>
        <cylinderGeometry args={[0.0038, 0.004, 0.0016, 16]} />
      </mesh>
      {/* Circular directional / Play-Pause navigation wheel */}
      <mesh position={[0, topY + 0.0002, -0.032]} rotation={[-Math.PI / 2, 0, 0]} material={ringMat}>
        <torusGeometry args={[0.0105, 0.0022, 10, 24]} />
      </mesh>
      <mesh position={[0, topY + 0.0004, -0.032]} material={btnDarkMat}>
        <cylinderGeometry args={[0.0052, 0.0054, 0.0018, 16]} />
      </mesh>
      {/* Mid input & EQ button grid (2 rows x 3 cols) */}
      {[-0.011, 0.001].map((bz, rIdx) =>
        [-0.01, 0, 0.01].map((bx, cIdx) => (
          <mesh key={`rb-${rIdx}-${cIdx}`} position={[bx, topY, bz]} material={btnDarkMat}>
            <cylinderGeometry args={[0.0032, 0.0034, 0.0015, 14]} />
          </mesh>
        )),
      )}
      {/* Iconic 3 Colored DSP Preset Buttons: Red (Movie), Green (Music), Blue (Dialogue) */}
      <mesh position={[-0.01, topY, 0.015]} material={btnRedMat}>
        <boxGeometry args={[0.0068, 0.0018, 0.0042]} />
      </mesh>
      <mesh position={[0, topY, 0.015]} material={btnGreenMat}>
        <boxGeometry args={[0.0068, 0.0018, 0.0042]} />
      </mesh>
      <mesh position={[0.01, topY, 0.015]} material={btnBlueMat}>
        <boxGeometry args={[0.0068, 0.0018, 0.0042]} />
      </mesh>
      {/* Crisp VULKKANO print near lower tail */}
      <mesh position={[0, topY + 0.0003, 0.056]} rotation={[-Math.PI / 2, 0, 0]} material={badgeMat}>
        <planeGeometry args={[0.02, 0.0055]} />
      </mesh>
    </group>
  );
});

/**
 * Studio-grade 1:1 CAD 3D model of Vulkkano A5 ARC MKII (Brown / Light Natural Wood,
 * 168 x 240 x 278 mm), textured with asymmetric 1024x1024 real photographic Vulkkano veneer:
 * - Seamless rounded-corner (R=14 mm) MDF cabinet with per-speaker UV offset (zero cloned grain)
 * - 4 machined lathed brushed-aluminum isolation feet with 45° chamfer + black rubber pads
 * - Flush Ø90 mm bead-blasted matte-black tweeter faceplate with milled 0.8 mm shadow gap,
 *   8 countersunk screws (4 outer + 4 inner) & woven 1" silk dome
 * - Signature circular black IR sensor puck (Ø19 mm) + matching Vulkkano remote on active side
 * - Full-width Ø138 mm 5.25" woofer with milled shadow gap, glossy-clearcoat rubber surround,
 *   AO-baked speckled parabolic cone, glue-bead cap seam & prominent Ø44 mm dust cap
 * - Rear bass-reflex port + full active amplifier panel; click toggles rounded light-grey grille
 */
export const VulkkanoA5ArcMk23D = React.memo(function VulkkanoA5ArcMk23D({
  w,
  h,
  d,
  role,
  isSelected,
  onSelect,
}: {
  w: number;
  h: number;
  d: number;
  role: 'left' | 'right';
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const { gl, invalidate } = useThree();
  const [grilleOn, setGrilleOn] = useState(false);
  const isActive = role === 'right';

  const footTotalH = 0.0102; // 10.2 mm machined aluminum (6.7 mm) + black rubber (3.5 mm)
  const footRubberH = 0.0035;
  const cabH = h - footTotalH; // 267.8 mm rounded wooden enclosure
  const cornerR = 0.014;
  const frontZ = d / 2;
  const rearZ = -d / 2;

  const tweeterLocalY = 0.207;
  const wooferLocalY = 0.084;
  const tweeterY = footTotalH + tweeterLocalY;
  const wooferY = footTotalH + wooferLocalY;
  const woodUOffset = role === 'left' ? 0.06 : 0.54;

  const {
    cabinetMat,
    faceplateMat,
    wooferRingMat,
    surroundMat,
    coneMat,
    dustCapMat,
    silkDomeMat,
    screwHeadMat,
    socketMat,
    irSensorMat,
    portInteriorMat,
    ampPlateMat,
    knobMat,
    goldMat,
    rcaRedMat,
    rcaWhiteMat,
    aluFootMat,
    rubberFootMat,
    grilleClothMat,
    grilleEdgeMat,
    grilleBadgeMat,
    rearCabinetGeo,
    frontBaffleGeo,
    wooferConeGeo,
    tweeterHornGeo,
    machinedFootGeo,
    grilleFrameGeo,
    grilleFrontGeo,
  } = useMemo(() => {
    const woodPbr = getVulkkanoWoodPbr();
    const coneTex = getWooferConeTexture();
    const capTex = getDustCapTexture();
    const powderBump = getPowderCoatBump();
    const silkBump = getSilkDomeBump();
    const clothTex = getGreyGrilleClothTexture();
    const badgeTex = getGrilleBadgeTexture();
    const chromeEnv = createChromeStudioEnvMap();

    // 1. Rear rounded-corner cabinet body
    const rearBevel = 0.0025;
    const rearDepth = d - 0.0255;
    const rearShape = createRoundedRectShape(w, cabH, cornerR, rearBevel);
    const rCabGeo = new THREE.ExtrudeGeometry(rearShape, {
      depth: rearDepth,
      bevelEnabled: true,
      bevelThickness: rearBevel,
      bevelSize: rearBevel,
      bevelSegments: 3,
      curveSegments: 28,
    });
    rCabGeo.translate(0, 0, -d / 2 + rearBevel);
    rCabGeo.computeVertexNormals();
    applySeamlessWoodUVs(rCabGeo, w, d, woodUOffset);

    // 2. Front rounded-corner wood baffle with exact recessed driver cavities
    const frontBevel = 0.0028;
    const frontShape = createRoundedRectShape(w, cabH, cornerR, frontBevel);
    const tweeterHole = new THREE.Path();
    tweeterHole.absarc(0, tweeterLocalY, 0.0155, 0, Math.PI * 2, true);
    frontShape.holes.push(tweeterHole);

    const wooferHole = new THREE.Path();
    wooferHole.absarc(0, wooferLocalY, 0.0565, 0, Math.PI * 2, true);
    frontShape.holes.push(wooferHole);

    const fBaffleDepth = 0.0215;
    const fBaffleGeo = new THREE.ExtrudeGeometry(frontShape, {
      depth: fBaffleDepth,
      bevelEnabled: true,
      bevelThickness: frontBevel,
      bevelSize: frontBevel,
      bevelSegments: 3,
      curveSegments: 32,
    });
    fBaffleGeo.translate(0, 0, d / 2 - fBaffleDepth - frontBevel);
    fBaffleGeo.computeVertexNormals();
    applySeamlessWoodUVs(fBaffleGeo, w, d, woodUOffset);

    // 3. Forward-facing parabolic 5.25" woofer cone (outer->inner so +Z normals face room light)
    const conePts: THREE.Vector2[] = [
      new THREE.Vector2(0.0555, 0.0005),
      new THREE.Vector2(0.0495, -0.0033),
      new THREE.Vector2(0.041, -0.0085),
      new THREE.Vector2(0.0305, -0.014),
      new THREE.Vector2(0.021, -0.018),
    ];
    const wConeGeo = new THREE.LatheGeometry(conePts, 56);
    wConeGeo.rotateX(Math.PI / 2);
    wConeGeo.computeVertexNormals();

    // 4. Forward-facing contoured tweeter horn cup
    const hornPts: THREE.Vector2[] = [
      new THREE.Vector2(0.0212, 0.0012),
      new THREE.Vector2(0.0186, -0.0014),
      new THREE.Vector2(0.0155, -0.0044),
      new THREE.Vector2(0.0124, -0.0064),
    ];
    const tHornGeo = new THREE.LatheGeometry(hornPts, 40);
    tHornGeo.rotateX(Math.PI / 2);
    tHornGeo.computeVertexNormals();

    // 5. Precision CNC-lathed aluminum foot collar with gleaming 45° top & bottom micro-chamfers
    const metalH = footTotalH - footRubberH;
    const footPts: THREE.Vector2[] = [
      new THREE.Vector2(0.0138, 0),
      new THREE.Vector2(0.0148, 0.0007),
      new THREE.Vector2(0.015, metalH - 0.0013),
      new THREE.Vector2(0.0136, metalH),
    ];
    const mFootGeo = new THREE.LatheGeometry(footPts, 32);
    mFootGeo.computeVertexNormals();

    // 6. Rounded detachable light-grey magnetic grille
    const gBevel = 0.0022;
    const gShape = createRoundedRectShape(w - 0.003, cabH - 0.003, cornerR - 0.001, gBevel);
    const gFrameGeo = new THREE.ExtrudeGeometry(gShape, {
      depth: 0.0065,
      bevelEnabled: true,
      bevelThickness: gBevel,
      bevelSize: gBevel,
      bevelSegments: 2,
      curveSegments: 24,
    });
    gFrameGeo.computeVertexNormals();

    const gFrontGeo = new THREE.ShapeGeometry(
      createRoundedRectShape(w - 0.006, cabH - 0.006, cornerR - 0.002, 0),
      24,
    );
    const gPos = gFrontGeo.getAttribute('position');
    const gUv = gFrontGeo.getAttribute('uv');
    for (let i = 0; i < gPos.count; i++) {
      gUv.setXY(i, (gPos.getX(i) + w / 2) / w, gPos.getY(i) / cabH);
    }
    gUv.needsUpdate = true;

    return {
      cabinetMat: new THREE.MeshStandardMaterial({
        map: woodPbr.map,
        normalMap: woodPbr.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughness: 0.66,
        metalness: 0.0,
        envMapIntensity: 0.42,
      }),
      // Bead-blasted powder-coat matte-black tweeter faceplate
      faceplateMat: new THREE.MeshStandardMaterial({
        color: '#191B20',
        bumpMap: powderBump,
        bumpScale: 0.00035,
        roughness: 0.58,
        metalness: 0.14,
        side: THREE.DoubleSide,
        envMapIntensity: 0.55,
      }),
      wooferRingMat: new THREE.MeshStandardMaterial({
        color: '#15171B',
        bumpMap: powderBump,
        bumpScale: 0.00025,
        roughness: 0.36,
        metalness: 0.32,
        envMapIntensity: 0.78,
      }),
      // Glossy-satin butyl rubber half-roll surround with physical clearcoat highlight
      surroundMat: new THREE.MeshPhysicalMaterial({
        color: '#121417',
        roughness: 0.3,
        metalness: 0.04,
        clearcoat: 0.38,
        clearcoatRoughness: 0.24,
        envMapIntensity: 0.95,
      }),
      // Radial AO-baked speckled pressed-pulp woofer cone
      coneMat: new THREE.MeshStandardMaterial({
        map: coneTex.map,
        bumpMap: coneTex.bumpMap,
        bumpScale: 0.0018,
        roughness: 0.78,
        metalness: 0.04,
        side: THREE.DoubleSide,
        envMapIntensity: 0.5,
      }),
      // Speckled pressed-paper dust cap with subtle domed sheen
      dustCapMat: new THREE.MeshStandardMaterial({
        map: capTex.map,
        bumpMap: capTex.bumpMap,
        bumpScale: 0.0014,
        roughness: 0.46,
        metalness: 0.08,
        envMapIntensity: 0.78,
      }),
      // Woven 1" silk dome with subtle textile micro-bump and satin sheen
      silkDomeMat: new THREE.MeshPhysicalMaterial({
        color: '#1A1D23',
        bumpMap: silkBump,
        bumpScale: 0.0003,
        roughness: 0.24,
        metalness: 0.1,
        clearcoat: 0.24,
        clearcoatRoughness: 0.28,
        sheen: 0.45,
        sheenColor: new THREE.Color('#475569'),
        envMapIntensity: 1.05,
      }),
      screwHeadMat: new THREE.MeshStandardMaterial({
        color: '#2F343D',
        roughness: 0.26,
        metalness: 0.85,
        envMap: chromeEnv,
        envMapIntensity: 0.9,
      }),
      socketMat: new THREE.MeshStandardMaterial({
        color: '#08090C',
        roughness: 0.92,
        metalness: 0.05,
      }),
      irSensorMat: new THREE.MeshPhysicalMaterial({
        color: '#131519',
        roughness: 0.26,
        metalness: 0.12,
        clearcoat: 0.3,
        clearcoatRoughness: 0.2,
        envMapIntensity: 0.82,
      }),
      portInteriorMat: new THREE.MeshStandardMaterial({
        color: '#050608',
        roughness: 0.96,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
      ampPlateMat: new THREE.MeshStandardMaterial({
        color: '#14161A',
        roughness: 0.42,
        metalness: 0.65,
      }),
      knobMat: new THREE.MeshStandardMaterial({
        color: '#25282E',
        roughness: 0.36,
        metalness: 0.58,
      }),
      goldMat: new THREE.MeshStandardMaterial({
        color: '#D4AF37',
        roughness: 0.28,
        metalness: 0.88,
      }),
      rcaRedMat: new THREE.MeshStandardMaterial({
        color: '#C83232',
        roughness: 0.45,
        metalness: 0.15,
      }),
      rcaWhiteMat: new THREE.MeshStandardMaterial({
        color: '#E5E7EB',
        roughness: 0.45,
        metalness: 0.15,
      }),
      aluFootMat: new THREE.MeshStandardMaterial({
        color: '#F1F5F9',
        roughness: 0.18,
        metalness: 0.92,
        envMap: chromeEnv,
        envMapIntensity: 1.4,
      }),
      rubberFootMat: new THREE.MeshStandardMaterial({
        color: '#101215',
        roughness: 0.88,
        metalness: 0.04,
      }),
      grilleClothMat: new THREE.MeshStandardMaterial({
        map: clothTex,
        roughness: 0.9,
        metalness: 0.0,
        envMapIntensity: 0.28,
      }),
      grilleEdgeMat: new THREE.MeshStandardMaterial({
        color: '#4E5258',
        roughness: 0.78,
        metalness: 0.05,
      }),
      grilleBadgeMat: new THREE.MeshStandardMaterial({
        map: badgeTex,
        roughness: 0.42,
        metalness: 0.25,
      }),
      rearCabinetGeo: rCabGeo,
      frontBaffleGeo: fBaffleGeo,
      wooferConeGeo: wConeGeo,
      tweeterHornGeo: tHornGeo,
      machinedFootGeo: mFootGeo,
      grilleFrameGeo: gFrameGeo,
      grilleFrontGeo: gFrontGeo,
    };
  }, [w, cabH, d, cornerR, tweeterLocalY, wooferLocalY, woodUOffset, footTotalH, footRubberH]);

  useEffect(() => {
    const onWoodLoaded = () => {
      cabinetMat.needsUpdate = true;
      invalidate();
    };
    getVulkkanoWoodPbr(onWoodLoaded);
    return () => {
      woodLoadListeners.delete(onWoodLoaded);
    };
  }, [cabinetMat, invalidate]);

  useEffect(() => {
    return () => {
      cabinetMat.dispose();
      faceplateMat.dispose();
      wooferRingMat.dispose();
      surroundMat.dispose();
      coneMat.dispose();
      dustCapMat.dispose();
      silkDomeMat.dispose();
      screwHeadMat.dispose();
      socketMat.dispose();
      irSensorMat.dispose();
      portInteriorMat.dispose();
      ampPlateMat.dispose();
      knobMat.dispose();
      goldMat.dispose();
      rcaRedMat.dispose();
      rcaWhiteMat.dispose();
      aluFootMat.dispose();
      rubberFootMat.dispose();
      grilleClothMat.dispose();
      grilleEdgeMat.dispose();
      grilleBadgeMat.dispose();
      rearCabinetGeo.dispose();
      frontBaffleGeo.dispose();
      wooferConeGeo.dispose();
      tweeterHornGeo.dispose();
      machinedFootGeo.dispose();
      grilleFrameGeo.dispose();
      grilleFrontGeo.dispose();
    };
  }, [
    cabinetMat,
    faceplateMat,
    wooferRingMat,
    surroundMat,
    coneMat,
    dustCapMat,
    silkDomeMat,
    screwHeadMat,
    socketMat,
    irSensorMat,
    portInteriorMat,
    ampPlateMat,
    knobMat,
    goldMat,
    rcaRedMat,
    rcaWhiteMat,
    aluFootMat,
    rubberFootMat,
    grilleClothMat,
    grilleEdgeMat,
    grilleBadgeMat,
    rearCabinetGeo,
    frontBaffleGeo,
    wooferConeGeo,
    tweeterHornGeo,
    machinedFootGeo,
    grilleFrameGeo,
    grilleFrontGeo,
  ]);

  useEffect(() => {
    cabinetMat.emissive.set(isSelected ? '#D97706' : '#000000');
    cabinetMat.emissiveIntensity = isSelected ? 0.16 : 0;
    invalidate();
  }, [cabinetMat, isSelected, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate, grilleOn]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    onSelect(e);
    if (e.delta <= 5) {
      setGrilleOn((prev) => !prev);
    }
  };

  const toeInY = role === 'left' ? 0.21 : -0.21;

  const footOffsets: ReadonlyArray<readonly [number, number]> = [
    [-w / 2 + 0.025, -d / 2 + 0.028],
    [w / 2 - 0.025, -d / 2 + 0.028],
    [-w / 2 + 0.025, d / 2 - 0.024],
    [w / 2 - 0.025, d / 2 - 0.024],
  ];

  const screwAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];

  return (
    <group>
      {/* Main Speaker Enclosure (with inward audiophile toe-in toward sofa) */}
      <group rotation={[0, toeInY, 0]} onClick={handleClick}>
        {/* 1. Four CNC-Lathed Brushed-Aluminum & Rubber Isolation Feet (Ø30 mm, 45° chamfer) */}
        {footOffsets.map(([fx, fz], idx) => (
          <group key={`foot-${idx}`} position={[fx, 0, fz]}>
            <mesh
              position={[0, footRubberH / 2, 0]}
              material={rubberFootMat}
              castShadow
              receiveShadow
            >
              <cylinderGeometry args={[0.0138, 0.014, footRubberH, 24]} />
            </mesh>
            <mesh
              position={[0, footRubberH, 0]}
              geometry={machinedFootGeo}
              material={aluFootMat}
              castShadow
              receiveShadow
            />
          </group>
        ))}

        {/* 2. Seamless Rounded-Corner (R=14 mm) Asymmetric Real-Photo Veneer MDF Enclosure */}
        <mesh
          position={[0, footTotalH, 0]}
          geometry={rearCabinetGeo}
          material={cabinetMat}
          castShadow
          receiveShadow
        />
        <mesh
          position={[0, footTotalH, 0]}
          geometry={frontBaffleGeo}
          material={cabinetMat}
          castShadow
          receiveShadow
        />

        {/* 3. Upper 1" Woven Silk Dome Tweeter — Bead-Blasted Ø90 mm Faceplate + 8 Countersunk Screws */}
        <group position={[0, tweeterY, frontZ]}>
          {/* Milled 0.8 mm CNC routing shadow-gap groove around faceplate perimeter */}
          <mesh position={[0, 0, 0.0005]} material={socketMat}>
            <ringGeometry args={[0.0446, 0.0458, 56]} />
          </mesh>
          {/* Solid bead-blasted matte-black circular faceplate */}
          <mesh position={[0, 0, 0.0009]} material={faceplateMat}>
            <ringGeometry args={[0.0195, 0.0448, 56]} />
          </mesh>
          <mesh position={[0, 0, 0.0008]} material={faceplateMat}>
            <torusGeometry args={[0.0444, 0.0007, 10, 56]} />
          </mesh>
          {/* Forward-facing contoured acoustic waveguide cup */}
          <mesh position={[0, 0, 0.0002]} geometry={tweeterHornGeo} material={faceplateMat} />
          {/* Sealed dark throat cavity behind dome */}
          <mesh position={[0, 0, -0.0066]} rotation={[Math.PI / 2, 0, 0]} material={portInteriorMat}>
            <cylinderGeometry args={[0.016, 0.016, 0.002, 28]} />
          </mesh>
          {/* 25 mm woven black silk dome */}
          <mesh position={[0, 0, -0.0052]} scale={[1, 1, 0.68]} material={silkDomeMat}>
            <sphereGeometry args={[0.0128, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          {/* Glossy phase collar around dome */}
          <mesh position={[0, 0, -0.005]} material={surroundMat}>
            <torusGeometry args={[0.013, 0.0014, 14, 32]} />
          </mesh>
          {/* 4 Outer Countersunk Pocket Screws (r = 37.5 mm) */}
          {screwAngles.map((a, idx) => (
            <group
              key={`tw-out-screw-${idx}`}
              position={[Math.cos(a) * 0.0375, Math.sin(a) * 0.0375, 0.001]}
            >
              {/* Recessed countersunk socket rim */}
              <mesh position={[0, 0, 0.0001]} material={socketMat}>
                <circleGeometry args={[0.0031, 16]} />
              </mesh>
              {/* Domed gunmetal screw head */}
              <mesh position={[0, 0, 0.0003]} scale={[1, 1, 0.45]} material={screwHeadMat}>
                <sphereGeometry args={[0.0024, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
              </mesh>
              {/* Micro Phillips cross-slot */}
              <mesh position={[0, 0, 0.0014]} material={socketMat}>
                <boxGeometry args={[0.0022, 0.0005, 0.0002]} />
              </mesh>
              <mesh position={[0, 0, 0.0014]} material={socketMat}>
                <boxGeometry args={[0.0005, 0.0022, 0.0002]} />
              </mesh>
            </group>
          ))}
          {/* 4 Inner Countersunk Retaining Screws closely framing the silk dome (r = 22.0 mm) */}
          {screwAngles.map((a, idx) => (
            <group
              key={`tw-in-screw-${idx}`}
              position={[Math.cos(a) * 0.022, Math.sin(a) * 0.022, 0.001]}
            >
              <mesh position={[0, 0, 0.0001]} material={socketMat}>
                <circleGeometry args={[0.0027, 16]} />
              </mesh>
              <mesh position={[0, 0, 0.0003]} scale={[1, 1, 0.45]} material={screwHeadMat}>
                <sphereGeometry args={[0.0021, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
              </mesh>
              <mesh position={[0, 0, 0.0013]} material={socketMat}>
                <boxGeometry args={[0.0018, 0.00045, 0.0002]} />
              </mesh>
              <mesh position={[0, 0, 0.0013]} material={socketMat}>
                <boxGeometry args={[0.00045, 0.0018, 0.0002]} />
              </mesh>
            </group>
          ))}
        </group>

        {/* 4. Signature Circular Gloss-Matte IR Receiver Puck (Ø19 mm) on Right Active Speaker */}
        {isActive && (
          <group position={[0.044, footTotalH + 0.159, frontZ]}>
            <mesh position={[0, 0, 0.0004]} material={socketMat}>
              <circleGeometry args={[0.0102, 28]} />
            </mesh>
            <mesh position={[0, 0, 0.0014]} rotation={[Math.PI / 2, 0, 0]} material={irSensorMat} castShadow>
              <cylinderGeometry args={[0.0092, 0.0097, 0.003, 32]} />
            </mesh>
            <mesh position={[0, 0, 0.0026]} material={irSensorMat}>
              <torusGeometry args={[0.0088, 0.0008, 12, 32]} />
            </mesh>
          </group>
        )}

        {/* 5. Lower 5.25" Full-Width Woofer (Milled Shadow Gap, Clearcoat Surround, AO-Baked Cone) */}
        <group position={[0, wooferY, frontZ]}>
          {/* Milled 0.9 mm CNC routing shadow-gap groove around woofer basket perimeter */}
          <mesh position={[0, 0, 0.0005]} material={socketMat}>
            <ringGeometry args={[0.0686, 0.0702, 64]} />
          </mesh>
          {/* Outer stepped satin-black steel basket rim (r = 56..69 mm) */}
          <mesh position={[0, 0, 0.001]} material={wooferRingMat}>
            <ringGeometry args={[0.056, 0.0688, 64]} />
          </mesh>
          {/* Crisp outer bezel lip & inner mounting groove */}
          <mesh position={[0, 0, 0.0015]} material={wooferRingMat}>
            <torusGeometry args={[0.0668, 0.0024, 14, 64]} />
          </mesh>
          <mesh position={[0, 0, 0.0016]} material={wooferRingMat}>
            <torusGeometry args={[0.0598, 0.002, 14, 64]} />
          </mesh>
          {/* Deep dark basket floor behind dust cap */}
          <mesh position={[0, 0, -0.019]} rotation={[Math.PI / 2, 0, 0]} material={portInteriorMat}>
            <cylinderGeometry args={[0.058, 0.058, 0.002, 40]} />
          </mesh>
          {/* Thick glossy-clearcoat butyl rubber half-roll surround */}
          <mesh position={[0, 0, 0.0014]} scale={[1, 1, 0.92]} material={surroundMat}>
            <torusGeometry args={[0.0545, 0.0064, 24, 64]} />
          </mesh>
          {/* Radial AO-baked speckled parabolic 5.25" woofer cone */}
          <mesh position={[0, 0, 0.0002]} geometry={wooferConeGeo} material={coneMat} receiveShadow />
          {/* Prominent Ø44 mm speckled convex dust cap with subtle glue collar */}
          <mesh position={[0, 0, -0.0176]} material={socketMat}>
            <torusGeometry args={[0.0216, 0.0009, 10, 40]} />
          </mesh>
          <mesh position={[0, 0, -0.0172]} scale={[1, 1, 0.54]} material={dustCapMat}>
            <sphereGeometry args={[0.0218, 36, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          {/* 4 Countersunk Domed Phillips Basket Screws (r = 63.8 mm) */}
          {screwAngles.map((a, idx) => (
            <group
              key={`wf-screw-${idx}`}
              position={[Math.cos(a) * 0.0638, Math.sin(a) * 0.0638, 0.002]}
            >
              <mesh position={[0, 0, 0.0001]} material={socketMat}>
                <circleGeometry args={[0.0031, 16]} />
              </mesh>
              <mesh position={[0, 0, 0.0003]} scale={[1, 1, 0.45]} material={screwHeadMat}>
                <sphereGeometry args={[0.0024, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
              </mesh>
              <mesh position={[0, 0, 0.0014]} material={socketMat}>
                <boxGeometry args={[0.0022, 0.0005, 0.0002]} />
              </mesh>
              <mesh position={[0, 0, 0.0014]} material={socketMat}>
                <boxGeometry args={[0.0005, 0.0022, 0.0002]} />
              </mesh>
            </group>
          ))}
        </group>

        {/* 6. Rear Flared Bass-Reflex Port + Active Amplifier Plate / Passive Terminal Cup */}
        <group position={[0, footTotalH + cabH * 0.78, rearZ]}>
          <mesh position={[0, 0, -0.0022]} material={wooferRingMat}>
            <torusGeometry args={[0.022, 0.0042, 12, 28]} />
          </mesh>
          <mesh position={[0, 0, -0.001]} rotation={[Math.PI / 2, 0, 0]} material={portInteriorMat}>
            <cylinderGeometry args={[0.0205, 0.0205, 0.0015, 24]} />
          </mesh>
        </group>

        {isActive ? (
          <group position={[0, footTotalH + cabH * 0.34, rearZ - 0.0008]}>
            <mesh material={ampPlateMat}>
              <boxGeometry args={[w * 0.72, cabH * 0.5, 0.002]} />
            </mesh>
            {[0.036, 0.012, -0.012].map((ky, idx) => (
              <mesh
                key={`knob-${idx}`}
                position={[0.034, ky, -0.006]}
                rotation={[Math.PI / 2, 0, 0]}
                material={knobMat}
              >
                <cylinderGeometry args={[0.0072, 0.008, 0.011, 20]} />
              </mesh>
            ))}
            <mesh position={[-0.024, 0.042, -0.0015]} material={portInteriorMat}>
              <boxGeometry args={[0.016, 0.0065, 0.002]} />
            </mesh>
            <mesh position={[-0.024, 0.026, -0.0015]} material={portInteriorMat}>
              <boxGeometry args={[0.011, 0.009, 0.002]} />
            </mesh>
            <mesh position={[-0.024, 0.011, -0.0015]} material={portInteriorMat}>
              <boxGeometry args={[0.01, 0.0045, 0.002]} />
            </mesh>
            {[
              { x: -0.034, y: -0.008, mat: rcaWhiteMat },
              { x: -0.016, y: -0.008, mat: rcaRedMat },
              { x: -0.025, y: -0.026, mat: goldMat },
            ].map((j, idx) => (
              <group key={`jack-${idx}`} position={[j.x, j.y, -0.003]}>
                <mesh rotation={[Math.PI / 2, 0, 0]} material={j.mat}>
                  <cylinderGeometry args={[0.0046, 0.0046, 0.004, 14]} />
                </mesh>
                <mesh position={[0, 0, -0.0015]} rotation={[Math.PI / 2, 0, 0]} material={goldMat}>
                  <cylinderGeometry args={[0.0024, 0.0024, 0.002, 12]} />
                </mesh>
              </group>
            ))}
            <mesh position={[-0.014, -0.05, -0.005]} rotation={[Math.PI / 2, 0, 0]} material={rcaRedMat}>
              <cylinderGeometry args={[0.005, 0.005, 0.008, 14]} />
            </mesh>
            <mesh position={[0.006, -0.05, -0.005]} rotation={[Math.PI / 2, 0, 0]} material={knobMat}>
              <cylinderGeometry args={[0.005, 0.005, 0.008, 14]} />
            </mesh>
            <mesh position={[0.036, -0.046, -0.003]} material={knobMat}>
              <boxGeometry args={[0.012, 0.018, 0.005]} />
            </mesh>
          </group>
        ) : (
          <group position={[0, footTotalH + cabH * 0.24, rearZ - 0.0008]}>
            <mesh material={ampPlateMat}>
              <boxGeometry args={[0.058, 0.046, 0.002]} />
            </mesh>
            <mesh position={[-0.012, 0, -0.005]} rotation={[Math.PI / 2, 0, 0]} material={rcaRedMat}>
              <cylinderGeometry args={[0.0052, 0.0052, 0.008, 14]} />
            </mesh>
            <mesh position={[0.012, 0, -0.005]} rotation={[Math.PI / 2, 0, 0]} material={knobMat}>
              <cylinderGeometry args={[0.0052, 0.0052, 0.008, 14]} />
            </mesh>
          </group>
        )}

        {/* 7. Detachable Rounded Light-Grey Acoustic Cloth Magnetic Grille (click to toggle) */}
        {grilleOn && (
          <group position={[0, footTotalH + 0.0015, frontZ + 0.0025]}>
            <mesh geometry={grilleFrameGeo} material={grilleEdgeMat} castShadow receiveShadow />
            <mesh
              position={[0, 0.0015, 0.0089]}
              geometry={grilleFrontGeo}
              material={grilleClothMat}
              receiveShadow
            />
            <mesh position={[0, 0.012, 0.0096]} material={grilleBadgeMat}>
              <boxGeometry args={[0.023, 0.0068, 0.0014]} />
            </mesh>
          </group>
        )}
      </group>

      {/* 8. Signature Vulkkano Remote Control resting cleanly between vinyl rack & Yucca on the EKET bench */}
      {isActive && (
        <VulkkanoRemote3D
          position={[-0.62, 0, 0.06]}
          rotationY={0.28}
          badgeMat={grilleBadgeMat}
        />
      )}
    </group>
  );
});
