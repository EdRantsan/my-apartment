import React, { useEffect, useMemo } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

interface CachedPotPbr {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

interface CachedLeafPbr {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

let cachedCeramicPotPbr: CachedPotPbr | null = null;
let cachedPothosLeafPbr: CachedLeafPbr | null = null;
let cachedSoilTex: THREE.CanvasTexture | null = null;

function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function buildSobelNormalTexture(
  heightField: Float32Array,
  size: number,
  strength: number,
  wrap: boolean,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const dst = img.data;

  const sample = (x: number, y: number) => {
    const sx = wrap ? ((x % size) + size) % size : Math.max(0, Math.min(size - 1, x));
    const sy = wrap ? ((y % size) + size) % size : Math.max(0, Math.min(size - 1, y));
    return heightField[sy * size + sx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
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
      const p = (y * size + x) * 4;
      dst[p] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      dst[p + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst[p + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      dst[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a warm oatmeal speckled matte stoneware ceramic texture (`#EBE3D6`)
 * with fine mineral clay flecks and a matching Sobel micro-normal map.
 */
function getCeramicPotPbr(): CachedPotPbr {
  if (cachedCeramicPotPbr) return cachedCeramicPotPbr;
  const S = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = S;
  cCanvas.height = S;
  const cCtx = cCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(S, S);
  const cDst = cImg.data;
  const hField = new Float32Array(S * S);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = y * S + x;
      const n = (hash2(x, y, 31) - 0.5) * 9;
      const speck = hash2(x >> 1, y >> 1, 97);
      const isDarkSpeck = speck > 0.985;
      const isWarmSpeck = !isDarkSpeck && speck > 0.968;
      const r = isDarkSpeck ? 156 : isWarmSpeck ? 210 : Math.max(0, Math.min(255, Math.round(235 + n)));
      const g = isDarkSpeck ? 145 : isWarmSpeck ? 198 : Math.max(0, Math.min(255, Math.round(226 + n * 0.94)));
      const b = isDarkSpeck ? 130 : isWarmSpeck ? 182 : Math.max(0, Math.min(255, Math.round(212 + n * 0.9)));

      const p = idx * 4;
      cDst[p] = r;
      cDst[p + 1] = g;
      cDst[p + 2] = b;
      cDst[p + 3] = 255;

      hField[idx] = 0.55 + n * 0.012 - (isDarkSpeck ? 0.14 : 0);
    }
  }
  cCtx.putImageData(cImg, 0, 0);

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const normalMap = buildSobelNormalTexture(hField, S, 1.4, true);
  normalMap.repeat.set(3, 2);

  cachedCeramicPotPbr = { map, normalMap };
  return cachedCeramicPotPbr;
}

/**
 * Generates a high-resolution 512x512 botanical Golden Pothos (Epipremnum aureum) heart leaf
 * color texture + matching Sobel tangent-space normal map for crisp recessed pinnate veins,
 * organic emerald-to-chartreuse gradients, and realistic golden-cream variegation splashes.
 */
function getPothosLeafPbr(): CachedLeafPbr {
  if (cachedPothosLeafPbr) return cachedPothosLeafPbr;
  const S = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = S;
  cCanvas.height = S;
  const ctx = cCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = S;
  hCanvas.height = S;
  const hCtx = hCanvas.getContext('2d')!;

  // Rich natural chlorophyll gradient (deep waxy emerald body, slightly fresher near base & tip)
  const grad = ctx.createRadialGradient(S * 0.5, S * 0.25, 24, S * 0.5, S * 0.45, S * 0.65);
  grad.addColorStop(0.0, '#46822B');
  grad.addColorStop(0.45, '#306B1F');
  grad.addColorStop(0.85, '#255617');
  grad.addColorStop(1.0, '#346E22');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Subtle plump leaf-cell pillow height base
  hCtx.fillStyle = 'rgb(160,160,160)';
  hCtx.fillRect(0, 0, S, S);

  // Organic Golden Pothos chartreuse & cream variegation streaks flowing along vein angles
  ctx.save();
  for (let i = 0; i < 26; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const vx = S * 0.5 + side * (26 + hash2(i, 1, 53) * 145);
    const vy = 56 + hash2(i, 2, 101) * (S - 120);
    const rx = 18 + hash2(i, 3, 149) * 52;
    const ry = 6 + hash2(i, 4, 193) * 20;
    const ang = side * (0.38 + hash2(i, 5, 227) * 0.42);
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(218, 232, 142, 0.36)'
        : i % 2 === 0
          ? 'rgba(156, 202, 84, 0.26)'
          : 'rgba(104, 158, 56, 0.24)';
    ctx.beginPath();
    ctx.ellipse(vx, vy, rx, ry, ang, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Prominent central midrib vein (light lime-green color + smooth recessed groove in height map)
  ctx.strokeStyle = 'rgba(148, 194, 86, 0.88)';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(S * 0.5, 6);
  ctx.lineTo(S * 0.5, S - 18);
  ctx.stroke();

  hCtx.strokeStyle = 'rgb(70,70,70)';
  hCtx.lineWidth = 14;
  hCtx.beginPath();
  hCtx.moveTo(S * 0.5, 6);
  hCtx.lineTo(S * 0.5, S - 18);
  hCtx.stroke();

  // 8 pairs of gracefully curved pinnate lateral veins creating realistic pillowed leaf texture
  for (let v = 0; v < 8; v++) {
    const y0 = 42 + v * 54;
    const yEnd = Math.min(S - 18, y0 + 96 - v * 5);
    const spanX = 198 - Math.abs(v - 2.6) * 26;
    for (const side of [-1, 1]) {
      ctx.strokeStyle = 'rgba(132, 180, 74, 0.56)';
      ctx.lineWidth = Math.max(1.5, 4.4 - v * 0.32);
      ctx.beginPath();
      ctx.moveTo(S * 0.5, y0);
      ctx.quadraticCurveTo(S * 0.5 + side * spanX * 0.55, y0 + 16, S * 0.5 + side * spanX, yEnd);
      ctx.stroke();

      hCtx.strokeStyle = 'rgb(96,96,96)';
      hCtx.lineWidth = Math.max(2.5, 6.2 - v * 0.42);
      hCtx.beginPath();
      hCtx.moveTo(S * 0.5, y0);
      hCtx.quadraticCurveTo(S * 0.5 + side * spanX * 0.55, y0 + 16, S * 0.5 + side * spanX, yEnd);
      hCtx.stroke();
    }
  }

  // Extract normalized height field (downsampled to 256 for fast clean Sobel normal map)
  const N = 256;
  const tmp = document.createElement('canvas');
  tmp.width = N;
  tmp.height = N;
  const tCtx = tmp.getContext('2d')!;
  tCtx.drawImage(hCanvas, 0, 0, N, N);
  const src = tCtx.getImageData(0, 0, N, N).data;
  const hField = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) hField[i] = src[i * 4] / 255;

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const normalMap = buildSobelNormalTexture(hField, N, 2.2, false);

  cachedPothosLeafPbr = { map, normalMap };
  return cachedPothosLeafPbr;
}

function getSoilTexture(): THREE.CanvasTexture {
  if (cachedSoilTex) return cachedSoilTex;
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#251C16';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 480; i++) {
    const x = hash2(i, 1, 19) * S;
    const y = hash2(i, 2, 43) * S;
    const r = 1 + hash2(i, 3, 73) * 2.4;
    ctx.fillStyle = i % 16 === 0 ? '#CFC9BE' : i % 3 === 0 ? '#18110D' : '#3A2C22';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedSoilTex = tex;
  return tex;
}

/**
 * Builds a low, wide Japandi matte stoneware fluted ceramic bowl (`Ø19.0 x 10.5 cm`)
 * with 40 fine vertical flutes, gently rounded belly, recessed base foot ring, and thick rim.
 */
function buildLowFlutedBowlGeo(radiusTop: number, height: number): THREE.BufferGeometry {
  const radialSegs = 160; // 4 segments per flute across 40 fine vertical flutes
  const flutes = 40;
  const rings: Array<{ y: number; r: number; fluteAmp: number }> = [
    { y: 0.0, r: radiusTop * 0.70, fluteAmp: 0.0 },
    { y: 0.004, r: radiusTop * 0.72, fluteAmp: 0.0 },
    { y: 0.008, r: radiusTop * 0.80, fluteAmp: 0.0005 },
    { y: 0.022, r: radiusTop * 0.93, fluteAmp: 0.0017 },
    { y: 0.048, r: radiusTop * 1.02, fluteAmp: 0.0020 }, // soft organic rounded belly
    { y: 0.078, r: radiusTop * 1.01, fluteAmp: 0.0018 },
    { y: height - 0.010, r: radiusTop * 0.99, fluteAmp: 0.0012 },
    { y: height - 0.003, r: radiusTop * 0.975, fluteAmp: 0.0002 },
    { y: height, r: radiusTop * 0.94, fluteAmp: 0.0 },
    { y: height - 0.003, r: radiusTop * 0.895, fluteAmp: 0.0 },
    { y: height - 0.024, r: radiusTop * 0.875, fluteAmp: 0.0 },
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rowLen = radialSegs + 1;

  for (let ri = 0; ri < rings.length; ri++) {
    const ring = rings[ri];
    const v = ri / (rings.length - 1);
    for (let si = 0; si <= radialSegs; si++) {
      const u = si / radialSegs;
      const theta = u * Math.PI * 2;
      const r = ring.r + Math.cos(theta * flutes) * ring.fluteAmp;
      positions.push(Math.cos(theta) * r, ring.y, Math.sin(theta) * r);
      uvs.push(u, v);
    }
  }

  for (let ri = 0; ri < rings.length - 1; ri++) {
    for (let si = 0; si < radialSegs; si++) {
      const a = ri * rowLen + si;
      const b = a + 1;
      const c = (ri + 1) * rowLen + si;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const centerIdx = positions.length / 3;
  positions.push(0, 0, 0);
  uvs.push(0.5, 0.5);
  for (let si = 0; si < radialSegs; si++) {
    indices.push(centerIdx, si, si + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a sculpted 3D heart-shaped Pothos leaf with deep cordate lobes, pointed drip-tip,
 * gentle V-fold along midrib, longitudinal curve, and natural per-leaf color tint.
 */
function createHeartLeafGeometry(
  length: number,
  width: number,
  archDrop: number,
  colorHex: string,
): THREE.BufferGeometry {
  const segL = 10;
  const segW = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const col = new THREE.Color(colorHex);

  for (let i = 0; i <= segL; i++) {
    const t = i / segL;
    let halfW: number;
    if (t < 0.23) {
      halfW = Math.sin((t / 0.23) * (Math.PI / 2)) * 0.5 + 0.03;
    } else {
      const u = (t - 0.23) / 0.77;
      halfW = 0.53 * Math.pow(1 - u, 1.32);
    }
    halfW *= width;

    const archY = Math.sin(t * Math.PI * 0.82) * (length * 0.085) - t * t * archDrop;

    for (let j = 0; j <= segW; j++) {
      const s = (j / segW) * 2 - 1;
      const x = s * halfW;
      const baseSinus = (1 - t) * (1 - t) * (1 - Math.abs(s)) * (length * 0.16);
      const z = t * length - baseSinus;
      const foldY = Math.abs(s) * (width * 0.1) * Math.sin(t * Math.PI) - s * s * (width * 0.045);

      positions.push(x, archY + foldY, z);
      uvs.push(s * 0.5 + 0.5, t);
      colors.push(col.r, col.g, col.b);
    }
  }

  const row = segW + 1;
  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segW; j++) {
      const a = i * row + j;
      const b = a + 1;
      const c = (i + 1) * row + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Ensures any leaf geometry over the EKET walnut tabletop (`z < +0.158 m`) rests cleanly
 * on or above the wood surface (`y >= 0.003 m`) with zero downward clipping into the bench.
 */
function clampLeafAboveBench(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  let minOverBenchY = Infinity;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getZ(i) < 0.158) {
      const py = pos.getY(i);
      if (py < minOverBenchY) minOverBenchY = py;
    }
  }
  if (minOverBenchY < 0.0035) {
    const lift = 0.0035 - minOverBenchY;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, pos.getY(i) + lift);
    }
    pos.needsUpdate = true;
  }
}

/**
 * Museum-grade 1:1 3D Trailing Golden Pothos (Epipremnum aureum) in a low Japandi fluted
 * Warm cream stoneware ceramic bowl (Ø19 x 10.5 cm):
 * - 5 lush organic creeping vines trailing horizontally left (-X) across the walnut EKET
 *   tabletop for up to 58 cm along the zone below the wall-mounted Denon soundbar
 * - 2 delicate shorter front cascades draping 13..15 cm down the front walnut door + 1 right runner
 * - High-res 512x512 leaf texture + Sobel normalMap, glossy waxy clearcoat, zero tabletop clipping
 * - Merged into 4 GPU draw calls (fluted bowl, soil, all vines/petioles, ~155 heart-shaped leaves)
 */
export const TrailingPothosPlant3D = React.memo(function TrailingPothosPlant3D({
  isSelected,
  onSelect,
}: {
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const { gl, invalidate } = useThree();

  const potRadius = 0.095; // Ø19.0 cm wide low ceramic bowl
  const potHeight = 0.105; // 10.5 cm low-profile Japandi height

  const { potGeo, soilGeo, vinesGeo, leavesGeo, potMat, soilMat, vineMat, leafMat } = useMemo(() => {
    const potPbr = getCeramicPotPbr();
    const leafPbr = getPothosLeafPbr();
    const soilTex = getSoilTexture();

    const pGeo = buildLowFlutedBowlGeo(potRadius, potHeight);
    const sGeo = new THREE.CircleGeometry(potRadius * 0.875, 32);
    sGeo.rotateX(-Math.PI / 2);

    type VineMode = 'creep' | 'cascade' | 'crown';

    // Bench front edge is at local z = +0.156 m; wall is at z = -0.21 m; Xbox starts at x = +0.30 m
    // Left (-X) opens straight across the walnut EKET tabletop below the wall-mounted Denon soundbar!
    const vineSpecs: Array<{
      pts: Array<[number, number, number]>;
      radius: number;
      leafCount: number;
      mode: VineMode;
    }> = [
      // 1. Hero long creeping vine snaking 58 cm left across walnut EKET under the Denon soundbar
      {
        pts: [
          [-0.035, 0.092, 0.01],
          [-0.105, 0.122, 0.028],
          [-0.175, 0.018, 0.042],
          [-0.285, 0.011, 0.012],
          [-0.395, 0.014, 0.048],
          [-0.50, 0.010, 0.022],
          [-0.58, 0.018, -0.005],
        ],
        radius: 0.0027,
        leafCount: 22,
        mode: 'creep',
      },
      // 2. Front-left creeping runner extending 47 cm left along front walnut lip & gently curling over edge
      {
        pts: [
          [-0.025, 0.092, 0.045],
          [-0.088, 0.115, 0.09],
          [-0.165, 0.018, 0.118],
          [-0.275, 0.011, 0.136],
          [-0.375, 0.013, 0.150],
          [-0.435, -0.018, 0.174],
          [-0.468, -0.105, 0.184],
        ],
        radius: 0.0025,
        leafCount: 19,
        mode: 'creep',
      },
      // 3. Rear-left creeping vine weaving 44 cm left closer to wall under the Denon soundbar
      {
        pts: [
          [-0.04, 0.092, -0.028],
          [-0.115, 0.128, -0.052],
          [-0.195, 0.020, -0.068],
          [-0.315, 0.012, -0.042],
          [-0.435, 0.017, -0.068],
        ],
        radius: 0.0025,
        leafCount: 16,
        mode: 'creep',
      },
      // 4. Mid-left shorter runner (32 cm) filling the transition from ceramic rim onto walnut bench
      {
        pts: [
          [-0.048, 0.092, 0.02],
          [-0.118, 0.132, 0.055],
          [-0.215, 0.026, 0.082],
          [-0.325, 0.013, 0.072],
        ],
        radius: 0.0024,
        leafCount: 13,
        mode: 'creep',
      },
      // 5. Mid-left secondary weaving stem (24 cm) slightly lifted over main creeping runners
      {
        pts: [
          [-0.03, 0.092, -0.01],
          [-0.10, 0.145, -0.015],
          [-0.18, 0.052, 0.005],
          [-0.245, 0.018, -0.018],
        ],
        radius: 0.0023,
        leafCount: 11,
        mode: 'creep',
      },
      // 6. Front-center soft cascade spilling cleanly down 14 cm over front walnut lip
      {
        pts: [
          [0.005, 0.092, 0.05],
          [0.008, 0.112, 0.105],
          [0.002, 0.018, 0.150],
          [-0.008, -0.058, 0.176],
          [-0.004, -0.138, 0.184],
        ],
        radius: 0.0024,
        leafCount: 13,
        mode: 'cascade',
      },
      // 7. Front-right graceful cascade draping 16 cm down front walnut face
      {
        pts: [
          [0.038, 0.092, 0.042],
          [0.068, 0.115, 0.096],
          [0.086, 0.018, 0.150],
          [0.094, -0.068, 0.178],
          [0.086, -0.155, 0.184],
        ],
        radius: 0.0024,
        leafCount: 14,
        mode: 'cascade',
      },
      // 8. Soft right-side creeping runner (21 cm right, leaving >8 cm clean air before Xbox)
      {
        pts: [
          [0.048, 0.092, 0.008],
          [0.112, 0.118, 0.025],
          [0.175, 0.018, 0.048],
          [0.22, 0.013, 0.032],
        ],
        radius: 0.0023,
        leafCount: 10,
        mode: 'creep',
      },
      // 9. Low mounded back-right crown arch (peaks ~20 cm above bench)
      {
        pts: [
          [0.02, 0.092, -0.025],
          [0.055, 0.182, -0.045],
          [0.105, 0.142, -0.035],
          [0.14, 0.068, -0.01],
        ],
        radius: 0.0023,
        leafCount: 10,
        mode: 'crown',
      },
      // 10. Low central crown tuft adding lush height right over the bowl
      {
        pts: [
          [-0.01, 0.092, -0.01],
          [-0.022, 0.195, -0.025],
          [0.025, 0.185, 0.015],
        ],
        radius: 0.0022,
        leafCount: 9,
        mode: 'crown',
      },
    ];

    const vineGeoParts: THREE.BufferGeometry[] = [];
    const leafGeoParts: THREE.BufferGeometry[] = [];
    const leafTints = ['#FFFFFF', '#EEF7E4', '#E2F2D5', '#D6EBCA', '#F6FBE8', '#C9E2BD'];

    const upVec = new THREE.Vector3(0, 1, 0);
    const dummyObj = new THREE.Object3D();

    vineSpecs.forEach((spec, vIdx) => {
      const curve = new THREE.CatmullRomCurve3(spec.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      vineGeoParts.push(new THREE.TubeGeometry(curve, 28, spec.radius, 6, false));

      for (let li = 0; li < spec.leafCount; li++) {
        const t = 0.06 + (li / Math.max(1, spec.leafCount - 1)) * 0.93;
        const pos = curve.getPoint(t);
        const tangent = curve.getTangent(t).normalize();

        const side = li % 2 === 0 ? 1 : -1;
        const sideVec = new THREE.Vector3().crossVectors(tangent, upVec);
        if (sideVec.lengthSq() < 0.01) sideVec.set(1, 0, 0);
        sideVec.normalize();

        const isHangingTip = pos.z >= 0.158 && pos.y < 0.02;
        const petioleLen = 0.013 + hash2(vIdx, li, 17) * 0.012;

        // Creeping leaves lift gently upward & fan left/right along the walnut tabletop facing the light
        const outDir = isHangingTip
          ? sideVec
              .clone()
              .multiplyScalar(side * 0.72)
              .add(new THREE.Vector3(0, 0.18, 0.6))
              .normalize()
          : spec.mode === 'creep'
            ? sideVec
                .clone()
                .multiplyScalar(side * 0.78)
                .add(new THREE.Vector3(0, 0.45, 0.16))
                .normalize()
            : sideVec
                .clone()
                .multiplyScalar(side * 0.7)
                .add(new THREE.Vector3(0, 0.52, 0.22))
                .normalize();

        const leafAttach = pos.clone().addScaledVector(outDir, petioleLen);
        vineGeoParts.push(new THREE.TubeGeometry(new THREE.LineCurve3(pos, leafAttach), 2, 0.0011, 4, false));

        // Mature full leaves (6..8.2 cm) tapering gently to tender fresh tip leaves (3.6..5.2 cm)
        const sizeScale = 1.0 - t * 0.38;
        const leafLen = (0.064 + hash2(vIdx, li, 59) * 0.02) * sizeScale;
        const leafWid = leafLen * (0.8 + hash2(vIdx, li, 83) * 0.14);
        const archDrop = leafLen * (spec.mode === 'creep' && !isHangingTip ? 0.14 : 0.22);
        const tint = leafTints[(vIdx * 5 + li) % leafTints.length];

        const lGeo = createHeartLeafGeometry(leafLen, leafWid, archDrop, tint);

        const targetDir = isHangingTip
          ? outDir
              .clone()
              .addScaledVector(tangent, 0.35)
              .add(new THREE.Vector3(0, -0.35, 0.45))
              .normalize()
          : spec.mode === 'creep'
            ? outDir
                .clone()
                .addScaledVector(tangent, 0.38)
                .add(new THREE.Vector3(0, -0.18, 0.12))
                .normalize()
            : outDir
                .clone()
                .addScaledVector(tangent, 0.22)
                .add(new THREE.Vector3(0, -0.14, 0.08))
                .normalize();

        dummyObj.position.copy(leafAttach);
        dummyObj.lookAt(leafAttach.clone().add(targetDir));
        dummyObj.rotateZ((hash2(vIdx, li, 163) - 0.5) * 0.42);
        dummyObj.rotateX((hash2(vIdx, li, 199) - 0.5) * 0.22);
        dummyObj.updateMatrix();
        lGeo.applyMatrix4(dummyObj.matrix);

        // Hard guarantee: no creeping leaf ever clips downward through the walnut EKET tabletop!
        if (!isHangingTip) {
          clampLeafAboveBench(lGeo);
        }
        leafGeoParts.push(lGeo);
      }
    });

    // Dense rosette of 18 lush leaves mounded right over the low ceramic bowl rim
    for (let k = 0; k < 18; k++) {
      const ang = (k / 18) * Math.PI * 2 + hash2(k, 7, 241) * 0.28;
      const rad = 0.014 + hash2(k, 8, 277) * 0.058;
      const attach = new THREE.Vector3(
        Math.cos(ang) * rad,
        0.105 + hash2(k, 9, 311) * 0.052,
        Math.sin(ang) * rad,
      );
      const leafLen = 0.058 + hash2(k, 10, 349) * 0.022;
      const leafWid = leafLen * 0.85;
      const lGeo = createHeartLeafGeometry(leafLen, leafWid, leafLen * 0.2, leafTints[k % leafTints.length]);
      const dir = new THREE.Vector3(Math.cos(ang), 0.32 - rad * 2.2, Math.sin(ang)).normalize();
      dummyObj.position.copy(attach);
      dummyObj.lookAt(attach.clone().add(dir));
      dummyObj.rotateZ((hash2(k, 11, 389) - 0.5) * 0.36);
      dummyObj.updateMatrix();
      lGeo.applyMatrix4(dummyObj.matrix);
      clampLeafAboveBench(lGeo);
      leafGeoParts.push(lGeo);
    }

    const mergedVines = mergeGeometries(vineGeoParts, false);
    vineGeoParts.forEach((g) => g.dispose());

    const mergedLeaves = mergeGeometries(leafGeoParts, false);
    leafGeoParts.forEach((g) => g.dispose());

    return {
      potGeo: pGeo,
      soilGeo: sGeo,
      vinesGeo: mergedVines!,
      leavesGeo: mergedLeaves!,
      potMat: new THREE.MeshStandardMaterial({
        map: potPbr.map,
        normalMap: potPbr.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughness: 0.78,
        metalness: 0.0,
        envMapIntensity: 0.45,
      }),
      soilMat: new THREE.MeshStandardMaterial({
        map: soilTex,
        roughness: 0.96,
        metalness: 0.0,
      }),
      vineMat: new THREE.MeshStandardMaterial({
        color: '#4C7E30',
        roughness: 0.64,
        metalness: 0.0,
      }),
      leafMat: new THREE.MeshPhysicalMaterial({
        map: leafPbr.map,
        normalMap: leafPbr.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        vertexColors: true,
        roughness: 0.34,
        metalness: 0.0,
        clearcoat: 0.28,
        clearcoatRoughness: 0.32,
        side: THREE.DoubleSide,
        envMapIntensity: 0.76,
      }),
    };
  }, [potRadius, potHeight]);

  useEffect(() => {
    return () => {
      potGeo.dispose();
      soilGeo.dispose();
      vinesGeo.dispose();
      leavesGeo.dispose();
      potMat.dispose();
      soilMat.dispose();
      vineMat.dispose();
      leafMat.dispose();
    };
  }, [potGeo, soilGeo, vinesGeo, leavesGeo, potMat, soilMat, vineMat, leafMat]);

  useEffect(() => {
    potMat.emissive.set(isSelected ? '#D97706' : '#000000');
    potMat.emissiveIntensity = isSelected ? 0.16 : 0;
    invalidate();
  }, [potMat, isSelected, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  return (
    <group onClick={onSelect}>
      {/* 1. Low 40-flute Japandi cream stoneware ceramic bowl (Ø19 x 10.5 cm) */}
      <mesh geometry={potGeo} material={potMat} castShadow receiveShadow />

      {/* 2. Organic potting soil surface inside bowl */}
      <mesh position={[0, potHeight - 0.018, 0]} geometry={soilGeo} material={soilMat} receiveShadow />

      {/* 3. All 10 creeping & cascading vines + petioles (1 merged draw call) */}
      <mesh geometry={vinesGeo} material={vineMat} castShadow receiveShadow />

      {/* 4. ~155 sculpted 3D heart-shaped Golden Pothos leaves (1 merged draw call) */}
      <mesh geometry={leavesGeo} material={leafMat} castShadow receiveShadow />
    </group>
  );
});
