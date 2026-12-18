import React, { useEffect, useMemo } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

interface CachedBasketPbr {
  map: THREE.Texture;
  normalMap: THREE.CanvasTexture;
}

interface CachedBarkPbr {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

let cachedBasketPbr: CachedBasketPbr | null = null;
let cachedBarkPbr: CachedBarkPbr | null = null;
let cachedSoilTexture: THREE.CanvasTexture | null = null;
let cachedLeafTexture: THREE.CanvasTexture | null = null;

/**
 * Loads the light-equalized real seagrass woven basket photograph and computes a matching
 * tangent-space Sobel normal map once (module-cached for instant 2D<->3D toggles).
 */
function getWovenBasketPbr(onLoaded?: () => void): CachedBasketPbr {
  if (cachedBasketPbr) return cachedBasketPbr;

  const normalSize = 256;
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = normalSize;
  normalCanvas.height = normalSize;
  const nCtx = normalCanvas.getContext('2d')!;
  nCtx.fillStyle = 'rgb(128,128,255)';
  nCtx.fillRect(0, 0, normalSize, normalSize);

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = THREE.MirroredRepeatWrapping;
  normalMap.wrapT = THREE.MirroredRepeatWrapping;
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 4;

  const url = `${import.meta.env.BASE_URL}textures/woven-basket.webp`;
  const loader = new THREE.TextureLoader();
  const map = loader.load(url, (loadedTex) => {
    const img = loadedTex.image as CanvasImageSource | undefined;
    if (img) {
      const tmp = document.createElement('canvas');
      tmp.width = normalSize;
      tmp.height = normalSize;
      const tCtx = tmp.getContext('2d')!;
      tCtx.drawImage(img, 0, 0, normalSize, normalSize);
      const src = tCtx.getImageData(0, 0, normalSize, normalSize).data;

      const hField = new Float32Array(normalSize * normalSize);
      for (let i = 0; i < normalSize * normalSize; i++) {
        hField[i] = (src[i * 4] * 0.299 + src[i * 4 + 1] * 0.587 + src[i * 4 + 2] * 0.114) / 255;
      }

      const out = nCtx.createImageData(normalSize, normalSize);
      const dst = out.data;
      const strength = 2.6;
      const sample = (x: number, y: number) => {
        const cx = Math.max(0, Math.min(normalSize - 1, x));
        const cy = Math.max(0, Math.min(normalSize - 1, y));
        return hField[cy * normalSize + cx];
      };
      for (let y = 0; y < normalSize; y++) {
        for (let x = 0; x < normalSize; x++) {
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
          const idx = (y * normalSize + x) * 4;
          dst[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
          dst[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
          dst[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
          dst[idx + 3] = 255;
        }
      }
      nCtx.putImageData(out, 0, 0);
      normalMap.needsUpdate = true;
    }
    loadedTex.needsUpdate = true;
    onLoaded?.();
  });

  map.wrapS = THREE.MirroredRepeatWrapping;
  map.wrapT = THREE.MirroredRepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  cachedBasketPbr = { map, normalMap };
  return cachedBasketPbr;
}

/**
 * Loads official Poly Haven CC0 photogrammetry palm/Yucca bark PBR textures
 * (diffuse + OpenGL normal + roughness, 1K seamless, cached at module level).
 */
function getPalmBarkPbr(onLoaded?: () => void): CachedBarkPbr {
  if (cachedBarkPbr) return cachedBarkPbr;

  const base = `${import.meta.env.BASE_URL}textures/`;
  const loader = new THREE.TextureLoader();

  const configure = (tex: THREE.Texture, isColor: boolean) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1.8);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = isColor ? 8 : 4;
  };

  const map = loader.load(`${base}palm-bark-diff.webp`, () => {
    map.needsUpdate = true;
    onLoaded?.();
  });
  const normalMap = loader.load(`${base}palm-bark-nor.webp`, () => {
    normalMap.needsUpdate = true;
    onLoaded?.();
  });
  const roughnessMap = loader.load(`${base}palm-bark-rough.webp`, () => {
    roughnessMap.needsUpdate = true;
    onLoaded?.();
  });

  configure(map, true);
  configure(normalMap, false);
  configure(roughnessMap, false);

  cachedBarkPbr = { map, normalMap, roughnessMap };
  return cachedBarkPbr;
}

/**
 * Rich dark organic potting soil texture with fine white perlite flecks.
 */
function getSoilTexture(): THREE.CanvasTexture {
  if (cachedSoilTexture) return cachedSoilTexture;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#231B15';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = (Math.sin(i * 127.1 + 1.3) * 0.5 + 0.5) * size;
    const y = (Math.cos(i * 311.7 + 2.1) * 0.5 + 0.5) * size;
    const r = 1 + (i % 3);
    if (i % 29 === 0) {
      ctx.fillStyle = 'rgba(218, 212, 198, 0.65)';
    } else if (i % 3 === 0) {
      ctx.fillStyle = 'rgba(54, 41, 31, 0.7)';
    } else {
      ctx.fillStyle = 'rgba(18, 13, 10, 0.75)';
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedSoilTexture = tex;
  return tex;
}

/**
 * Botanical PBR leaf texture for healthy vibrant Yucca sword blades:
 * pale lime-cream sheath base -> lush rich forest green -> deeper tip + fine parallel veins.
 */
function getYuccaLeafTexture(): THREE.CanvasTexture {
  if (cachedLeafTexture) return cachedLeafTexture;

  const W = 128;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0.0, '#A8BE66');
  grad.addColorStop(0.12, '#5F8D38');
  grad.addColorStop(0.36, '#3B6E2A');
  grad.addColorStop(0.78, '#2C5920');
  grad.addColorStop(1.0, '#224518');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  for (let x = 4; x < W; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(255, 255, 220, 0.08)' : 'rgba(12, 32, 10, 0.1)';
    ctx.fillRect(x, 0, 1.4, H);
  }

  const ribGrad = ctx.createLinearGradient(W * 0.44, 0, W * 0.56, 0);
  ribGrad.addColorStop(0, 'rgba(170, 205, 110, 0)');
  ribGrad.addColorStop(0.5, 'rgba(175, 212, 115, 0.22)');
  ribGrad.addColorStop(1, 'rgba(170, 205, 110, 0)');
  ctx.fillStyle = ribGrad;
  ctx.fillRect(W * 0.44, 0, W * 0.12, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedLeafTexture = tex;
  return tex;
}

/**
 * Sculpted 3D woven seagrass basket geometry with real physical braided coil relief:
 * - Organic slightly barreled wall silhouette (13 horizontal braided coils + 24 vertical warp ribs
 *   with alternating over-under basketweave radial displacement)
 * - Continuous thick braided top rim curving cleanly down into the basket interior (zero torus seam)
 * - Exact integer horizontal U repeat (4x) so MirroredRepeatWrapping joins seamlessly around 360 deg
 */
function createWovenBasketGeo(): THREE.BufferGeometry {
  const segTheta = 96;
  const segS = 54;
  const cols = segTheta + 1;
  const rows = segS + 1;

  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  const coils = 13;
  const stakes = 24;

  let pPtr = 0;
  let uvPtr = 0;

  for (let is = 0; is <= segS; is++) {
    const s = is / segS; // 0..0.06 bottom curve, 0.06..0.78 outer woven wall, 0.78..0.90 braided rim, 0.90..1.0 inner wall
    let baseR = 0.118;
    let baseY = 0;
    let weaveStrength = 1.0;

    if (s < 0.06) {
      const k = s / 0.06;
      baseR = THREE.MathUtils.lerp(0.104, 0.114, Math.sin(k * Math.PI * 0.5));
      baseY = THREE.MathUtils.lerp(0.002, 0.014, 1 - Math.cos(k * Math.PI * 0.5));
      weaveStrength = 0.35 + 0.65 * k;
    } else if (s <= 0.78) {
      const k = (s - 0.06) / 0.72; // 0..1 up outer wall
      const belly = Math.sin(k * Math.PI) * 0.007;
      baseR = THREE.MathUtils.lerp(0.114, 0.125, k) + belly;
      baseY = THREE.MathUtils.lerp(0.014, 0.206, k);
      weaveStrength = 1.0;
    } else if (s <= 0.9) {
      // Thick rolled braided rim arching smoothly over the top lip
      const k = (s - 0.78) / 0.12;
      const ang = k * Math.PI;
      baseR = 0.1185 + Math.cos(ang) * 0.0072;
      baseY = 0.206 + Math.sin(ang) * 0.0085;
      weaveStrength = 0.75;
    } else {
      // Inner woven lip descending neatly inside the basket
      const k = (s - 0.9) / 0.1;
      baseR = THREE.MathUtils.lerp(0.1113, 0.109, k);
      baseY = THREE.MathUtils.lerp(0.206, 0.158, k);
      weaveStrength = 0.4;
    }

    const rowIndex = s * coils * 1.28;
    const coilPhase = rowIndex * Math.PI * 2;
    const coilRidge = Math.cos(coilPhase);
    const rowParity = Math.sin(rowIndex * Math.PI);

    for (let it = 0; it <= segTheta; it++) {
      const uFrac = it / segTheta;
      const theta = uFrac * Math.PI * 2;

      // Interlaced over-under seagrass weave + vertical warp stakes + subtle handmade organic wobble
      const overUnder = Math.sin(theta * stakes + rowParity * 1.55) * (0.55 + 0.45 * coilRidge);
      const warpRib = Math.pow(Math.max(0, Math.cos(theta * stakes)), 4) * 0.0014;
      const organicWobble =
        (Math.sin(theta * 3 + baseY * 19) * 0.0013 + Math.cos(theta * 5 - baseY * 27) * 0.0008) *
        weaveStrength;

      const radialDisp =
        (coilRidge * 0.003 + overUnder * 0.0018 + warpRib) * weaveStrength + organicWobble;
      const r = baseR + radialDisp;
      const y = baseY + Math.sin(theta * 4 + s * 6) * 0.0011 * weaveStrength;

      positions[pPtr++] = Math.cos(theta) * r;
      positions[pPtr++] = y;
      positions[pPtr++] = Math.sin(theta) * r;

      // Exact integer 4x horizontal repeat eliminates any vertical seam with MirroredRepeatWrapping
      uvs[uvPtr++] = uFrac * 4.0;
      uvs[uvPtr++] = s * 1.35;
    }
  }

  for (let is = 0; is < segS; is++) {
    for (let it = 0; it < segTheta; it++) {
      const a = is * cols + it;
      const b = a + 1;
      const c = (is + 1) * cols + it;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted 3D gnarled woody Yucca cane trunk along an organic curve:
 * - Natural root-collar flare at soil + gentle upward taper
 * - Physical 3D overlapping horizontal leaf-scar rings & rough bark knobs (no smooth pipe silhouette!)
 * - Seamless UVs aligned to Poly Haven photogrammetry palm_bark PBR maps
 */
function createGnarledTrunkGeo(params: {
  curve: THREE.CatmullRomCurve3;
  baseRadius: number;
  topRadius: number;
  ringCount: number;
  seed: number;
}): THREE.BufferGeometry {
  const { curve, baseRadius, topRadius, ringCount, seed } = params;
  const segV = 44;
  const segTheta = 28;
  const cols = segTheta + 1;
  const rows = segV + 1;

  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  const frames = curve.computeFrenetFrames(segV, false);
  const pt = new THREE.Vector3();
  const vPos = new THREE.Vector3();

  let pPtr = 0;
  let uvPtr = 0;

  for (let iv = 0; iv <= segV; iv++) {
    const t = iv / segV;
    curve.getPointAt(t, pt);
    const N = frames.normals[iv];
    const B = frames.binormals[iv];

    // Natural root flare near soil (t < 0.2) + organic swell + gentle taper toward cut top
    const rootFlare = Math.pow(Math.max(0, 1 - t * 4.5), 2) * 0.0055;
    const baseR = THREE.MathUtils.lerp(baseRadius, topRadius, t) + rootFlare;

    // Asymmetric stepped leaf-scar rings characteristic of real Yucca canes
    const ringWave = (t * ringCount + seed * 0.37) % 1;
    const ringStep = Math.sin(ringWave * Math.PI) * 0.65 + (ringWave > 0.72 ? (1 - ringWave) * 1.4 : 0);

    for (let it = 0; it <= segTheta; it++) {
      const uFrac = it / segTheta;
      const theta = uFrac * Math.PI * 2;

      // Stepped woody leaf-scar scales + gnarly bark bulges + fine vertical bark cracks
      const scaleRing =
        Math.sin((t * ringCount + Math.sin(theta * 2 + seed) * 0.22) * Math.PI * 2) * 0.0022;
      const gnarl =
        Math.sin(theta * 3 + t * 14 + seed) * 0.0016 +
        Math.cos(theta * 5 - t * 23 + seed * 2.1) * 0.0011 +
        Math.sin(theta * 9 + t * 37) * 0.0006;

      // Slightly tighter right at cut top edge for a natural chipped woody rim
      const topPinch = t > 0.94 ? THREE.MathUtils.lerp(1, 0.92, (t - 0.94) / 0.06) : 1;
      const r = (baseR + ringStep * 0.0016 + scaleRing + gnarl) * topPinch;

      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      vPos.copy(pt).addScaledVector(N, cosT * r).addScaledVector(B, sinT * r);

      positions[pPtr++] = vPos.x;
      positions[pPtr++] = vPos.y;
      positions[pPtr++] = vPos.z;

      uvs[uvPtr++] = uFrac;
      uvs[uvPtr++] = t;
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let it = 0; it < segTheta; it++) {
      const a = iv * cols + it;
      const b = a + 1;
      const c = (iv + 1) * cols + it;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single sculpted 3D V-channeled curved sword-shaped Yucca leaf geometry
 * oriented in world-space around a rosette origin, with per-vertex botanical tinting.
 */
function createSingleYuccaLeafGeo(params: {
  origin: THREE.Vector3;
  azimuth: number;
  startPitch: number;
  droopAngle: number;
  length: number;
  maxWidth: number;
  rollAngle: number;
  tint: THREE.Color;
}): THREE.BufferGeometry {
  const { origin, azimuth, startPitch, droopAngle, length, maxWidth, rollAngle, tint } = params;
  const segs = 8;
  const cols = 3;
  const vertCount = (segs + 1) * cols;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  const dirHoriz = new THREE.Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
  const sideVec = new THREE.Vector3(-Math.sin(azimuth), 0, Math.cos(azimuth));
  const upVec = new THREE.Vector3(0, 1, 0);

  let curPos = origin.clone();
  const stepLen = length / segs;

  const spinePts: THREE.Vector3[] = [curPos.clone()];
  const tangents: THREE.Vector3[] = [];

  for (let i = 0; i < segs; i++) {
    const t = (i + 0.5) / segs;
    const pitch = startPitch - droopAngle * Math.pow(t, 1.55);
    const tangent = new THREE.Vector3()
      .addScaledVector(dirHoriz, Math.cos(pitch))
      .addScaledVector(upVec, Math.sin(pitch))
      .normalize();
    tangents.push(tangent);
    curPos = curPos.clone().addScaledVector(tangent, stepLen);
    spinePts.push(curPos);
  }
  tangents.push(tangents[tangents.length - 1]);

  let pPtr = 0;
  let uvPtr = 0;
  let cPtr = 0;

  const tmpNormal = new THREE.Vector3();
  const tmpSide = new THREE.Vector3();
  const pt = new THREE.Vector3();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const spine = spinePts[i];
    const tang = tangents[i];

    const widthFactor =
      t < 0.14
        ? THREE.MathUtils.lerp(0.32, 0.85, t / 0.14)
        : Math.sin(Math.pow((1 - t) / 0.86, 0.82) * (Math.PI / 2));
    const halfW = maxWidth * 0.5 * Math.max(0.015, widthFactor);
    const vDepth = halfW * 0.36 * (1 - t * 0.5);

    tmpSide.copy(sideVec).applyAxisAngle(tang, rollAngle * t).normalize();
    tmpNormal.crossVectors(tmpSide, tang).normalize();

    const offsets: Array<[number, number, number]> = [
      [-halfW, vDepth, 0],
      [0, -vDepth * 0.35, 0.5],
      [halfW, vDepth, 1],
    ];

    for (let c = 0; c < cols; c++) {
      const [sOff, nOff, uCoord] = offsets[c];
      pt.copy(spine).addScaledVector(tmpSide, sOff).addScaledVector(tmpNormal, nOff);
      positions[pPtr++] = pt.x;
      positions[pPtr++] = pt.y;
      positions[pPtr++] = pt.z;

      uvs[uvPtr++] = uCoord;
      uvs[uvPtr++] = t;

      colors[cPtr++] = tint.r;
      colors[cPtr++] = tint.g;
      colors[cPtr++] = tint.b;
    }
  }

  for (let i = 0; i < segs; i++) {
    const r0 = i * cols;
    const r1 = (i + 1) * cols;
    indices.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
    indices.push(r0 + 1, r0 + 2, r1 + 2, r0 + 1, r1 + 2, r1 + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single merged BufferGeometry of ~106 sculpted 3D leaves across 5 lush,
 * healthy rosettes sprouting from both staggered Yucca cane trunks (1 draw call total!).
 */
function buildLushYuccaFoliageGeo(): THREE.BufferGeometry {
  const leafGeos: THREE.BufferGeometry[] = [];

  const rosettes: Array<{
    pos: [number, number, number];
    scale: number;
    seedOffset: number;
    leafCount: number;
  }> = [
    // Short trunk rosettes (left, y ~ 0.35 m)
    { pos: [-0.068, 0.362, 0.028], scale: 0.88, seedOffset: 1.1, leafCount: 20 },
    { pos: [-0.044, 0.352, -0.012], scale: 0.82, seedOffset: 2.7, leafCount: 18 },
    // Tall trunk rosettes (right, y ~ 0.56-0.59 m)
    { pos: [0.056, 0.592, 0.008], scale: 1.05, seedOffset: 4.3, leafCount: 26 },
    { pos: [0.032, 0.562, 0.03], scale: 0.92, seedOffset: 6.1, leafCount: 22 },
    { pos: [0.068, 0.556, -0.022], scale: 0.9, seedOffset: 8.4, leafCount: 20 },
  ];

  const goldenAngle = 2.39996323;

  for (const ros of rosettes) {
    const baseOrigin = new THREE.Vector3(...ros.pos);
    for (let i = 0; i < ros.leafCount; i++) {
      const frac = i / Math.max(1, ros.leafCount - 1);
      const h1 = Math.sin((i + 1) * 37.3 + ros.seedOffset * 13.7) * 0.5 + 0.5;
      const h2 = Math.cos((i + 1) * 23.1 + ros.seedOffset * 9.3) * 0.5 + 0.5;

      const azimuth = i * goldenAngle + ros.seedOffset + (h1 - 0.5) * 0.18;
      const startPitch = THREE.MathUtils.lerp(1.44, 0.42, Math.pow(frac, 0.85)) + (h2 - 0.5) * 0.14;
      const droopAngle = THREE.MathUtils.lerp(0.28, 1.08, frac) + (h1 - 0.5) * 0.16;

      const baseLen = THREE.MathUtils.lerp(0.17, 0.31, Math.sin(frac * Math.PI * 0.72 + 0.25));
      const length = baseLen * ros.scale * (0.92 + h1 * 0.16);
      const maxWidth = THREE.MathUtils.lerp(0.022, 0.033, frac) * ros.scale;

      const origin = baseOrigin.clone();
      origin.y += (1 - frac) * 0.032;
      origin.x += Math.cos(azimuth) * 0.011;
      origin.z += Math.sin(azimuth) * 0.011;

      const lum = THREE.MathUtils.lerp(1.06, 0.84, frac) + (h2 - 0.5) * 0.08;
      const tint = new THREE.Color(
        lum * (0.96 + (1 - frac) * 0.07),
        lum,
        lum * (0.92 + (1 - frac) * 0.05),
      );

      leafGeos.push(
        createSingleYuccaLeafGeo({
          origin,
          azimuth,
          startPitch,
          droopAngle,
          length,
          maxWidth,
          rollAngle: (h2 - 0.5) * 0.45,
          tint,
        }),
      );
    }
  }

  const merged = mergeGeometries(leafGeos, false);
  leafGeos.forEach((g) => g.dispose());
  return merged!;
}

/**
 * Lush, healthy double-trunk Yucca Elephantipes in a real 3D-sculpted woven seagrass basket:
 * - Physical 3D braided basketweave shell + light-equalized real photo texture + Sobel normalMap
 * - Two gnarled 3D-displaced woody cane trunks with real Poly Haven CC0 palm_bark photogrammetry PBR
 * - ~106 sculpted 3D V-channeled curved sword leaves across 5 dense rosettes (1 draw call)
 */
export const YuccaPlant3D = React.memo(function YuccaPlant3D({
  isSelected,
  onSelect,
}: {
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const { gl, invalidate } = useThree();

  const {
    basketMat,
    innerPotMat,
    soilMat,
    barkMat,
    waxCapMat,
    shootMat,
    leafMat,
    basketGeo,
    shortTrunkGeo,
    tallTrunkGeo,
    foliageGeo,
  } = useMemo(() => {
    const onTexLoaded = () => {
      gl.shadowMap.needsUpdate = true;
      invalidate();
    };
    const basketPbr = getWovenBasketPbr(onTexLoaded);
    const barkPbr = getPalmBarkPbr(onTexLoaded);
    const soilTex = getSoilTexture();
    const leafTex = getYuccaLeafTexture();

    const basket = new THREE.MeshStandardMaterial({
      map: basketPbr.map,
      normalMap: basketPbr.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.3,
    });

    const innerPot = new THREE.MeshStandardMaterial({
      color: '#181A1D',
      roughness: 0.58,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });

    const soil = new THREE.MeshStandardMaterial({
      map: soilTex,
      roughness: 0.96,
      metalness: 0.0,
    });

    const bark = new THREE.MeshStandardMaterial({
      map: barkPbr.map,
      normalMap: barkPbr.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: barkPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.28,
    });

    const waxCap = new THREE.MeshStandardMaterial({
      color: '#262220',
      roughness: 0.65,
      metalness: 0.05,
    });

    const shoot = new THREE.MeshStandardMaterial({
      color: '#6E9A3F',
      roughness: 0.48,
      metalness: 0.02,
    });

    const leaf = new THREE.MeshStandardMaterial({
      map: leafTex,
      vertexColors: true,
      roughness: 0.38,
      metalness: 0.02,
      envMapIntensity: 0.52,
      side: THREE.DoubleSide,
    });

    const wovenGeo = createWovenBasketGeo();

    const shortCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.04, 0.165, 0.008),
      new THREE.Vector3(-0.049, 0.268, 0.012),
      new THREE.Vector3(-0.054, 0.37, 0.012),
    ]);
    const shortGeo = createGnarledTrunkGeo({
      curve: shortCurve,
      baseRadius: 0.027,
      topRadius: 0.022,
      ringCount: 13,
      seed: 1.4,
    });

    const tallCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.025, 0.165, -0.006),
      new THREE.Vector3(0.044, 0.375, 0.002),
      new THREE.Vector3(0.055, 0.59, 0.006),
    ]);
    const tallGeo = createGnarledTrunkGeo({
      curve: tallCurve,
      baseRadius: 0.032,
      topRadius: 0.0255,
      ringCount: 22,
      seed: 4.8,
    });

    const leavesGeo = buildLushYuccaFoliageGeo();

    return {
      basketMat: basket,
      innerPotMat: innerPot,
      soilMat: soil,
      barkMat: bark,
      waxCapMat: waxCap,
      shootMat: shoot,
      leafMat: leaf,
      basketGeo: wovenGeo,
      shortTrunkGeo: shortGeo,
      tallTrunkGeo: tallGeo,
      foliageGeo: leavesGeo,
    };
  }, [gl, invalidate]);

  useEffect(() => {
    return () => {
      basketMat.dispose();
      innerPotMat.dispose();
      soilMat.dispose();
      barkMat.dispose();
      waxCapMat.dispose();
      shootMat.dispose();
      leafMat.dispose();
      basketGeo.dispose();
      shortTrunkGeo.dispose();
      tallTrunkGeo.dispose();
      foliageGeo.dispose();
    };
  }, [
    basketMat,
    innerPotMat,
    soilMat,
    barkMat,
    waxCapMat,
    shootMat,
    leafMat,
    basketGeo,
    shortTrunkGeo,
    tallTrunkGeo,
    foliageGeo,
  ]);

  useEffect(() => {
    basketMat.emissive.set(isSelected ? '#D97706' : '#000000');
    basketMat.emissiveIntensity = isSelected ? 0.16 : 0;
    invalidate();
  }, [basketMat, isSelected, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  return (
    <group onClick={onSelect}>
      {/* 1. Sculpted 3D Braided Seagrass Basket + Solid Base Disc */}
      <mesh geometry={basketGeo} material={basketMat} castShadow receiveShadow />
      <mesh position={[0, 0.004, 0]} material={basketMat} receiveShadow>
        <cylinderGeometry args={[0.104, 0.104, 0.006, 32]} />
      </mesh>

      {/* 2. Inner Black Nursery Pot Rim + Dark Organic Potting Soil */}
      <mesh position={[0, 0.194, 0]} material={innerPotMat} receiveShadow>
        <cylinderGeometry args={[0.106, 0.102, 0.032, 32, 1, true]} />
      </mesh>
      <mesh position={[0, 0.184, 0]} material={soilMat} receiveShadow>
        <cylinderGeometry args={[0.104, 0.104, 0.012, 32]} />
      </mesh>

      {/* 3. Two Sculpted Gnarled Woody Yucca Cane Trunks (Poly Haven palm_bark PBR) + Dark Waxed Cut Tops */}
      <mesh geometry={shortTrunkGeo} material={barkMat} castShadow receiveShadow />
      <mesh
        position={[-0.054, 0.369, 0.012]}
        rotation={[0, 0, 0.06]}
        material={waxCapMat}
        castShadow
      >
        <cylinderGeometry args={[0.02, 0.021, 0.005, 16]} />
      </mesh>

      <mesh geometry={tallTrunkGeo} material={barkMat} castShadow receiveShadow />
      <mesh
        position={[0.055, 0.589, 0.006]}
        rotation={[0, 0, -0.05]}
        material={waxCapMat}
        castShadow
      >
        <cylinderGeometry args={[0.0235, 0.0245, 0.005, 18]} />
      </mesh>

      {/* 4. Woody Offshoot Knots + Vigorous Green Leaf-Shoot Bases */}
      {[
        { pos: [-0.062, 0.352, 0.022] as [number, number, number], rot: [0.3, 0, 0.38] as [number, number, number] },
        { pos: [-0.046, 0.345, -0.007] as [number, number, number], rot: [-0.32, 0, -0.2] as [number, number, number] },
        { pos: [0.055, 0.582, 0.008] as [number, number, number], rot: [0.06, 0, -0.08] as [number, number, number] },
        { pos: [0.037, 0.554, 0.022] as [number, number, number], rot: [0.32, 0, 0.34] as [number, number, number] },
        { pos: [0.064, 0.548, -0.015] as [number, number, number], rot: [-0.32, 0, -0.28] as [number, number, number] },
      ].map((s, idx) => (
        <group key={`shoot-${idx}`} position={s.pos} rotation={s.rot}>
          {/* Woody bark knot collar bursting from the cane */}
          <mesh position={[0, -0.01, 0]} material={barkMat} castShadow>
            <cylinderGeometry args={[0.014, 0.017, 0.018, 12]} />
          </mesh>
          {/* Fresh green rosette shoot stem */}
          <mesh position={[0, 0.006, 0]} material={shootMat} castShadow>
            <cylinderGeometry args={[0.01, 0.013, 0.024, 12]} />
          </mesh>
        </group>
      ))}

      {/* 5. Merged Lush Foliage (~106 sculpted 3D curved sword leaves in 1 single draw call) */}
      <mesh geometry={foliageGeo} material={leafMat} castShadow receiveShadow />
    </group>
  );
});
