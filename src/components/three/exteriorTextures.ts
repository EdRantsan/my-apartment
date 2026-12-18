import * as THREE from 'three';

export interface ExteriorPbrSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

interface CachedBaseCanvases {
  colorCanvas: HTMLCanvasElement;
  normalCanvas: HTMLCanvasElement;
  roughCanvas: HTMLCanvasElement;
  defaultSet: ExteriorPbrSet;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hash2D(ix: number, iy: number, px: number, py: number, seed: number): number {
  const wx = ((ix % px) + px) % px;
  const wy = ((iy % py) + py) % py;
  let n = Math.imul(wx, 374761393) + Math.imul(wy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileValueNoise(u: number, v: number, px: number, py: number, seed: number): number {
  const fx = u * px;
  const fy = v * py;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const n00 = hash2D(ix, iy, px, py, seed);
  const n10 = hash2D(ix + 1, iy, px, py, seed);
  const n01 = hash2D(ix, iy + 1, px, py, seed);
  const n11 = hash2D(ix + 1, iy + 1, px, py, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileFbm(u: number, v: number, baseP: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = baseP;
  for (let o = 0; o < octaves; o++) {
    sum += tileValueNoise(u, v, p, p, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function writeSobelNormal(
  height: Float32Array,
  w: number,
  h: number,
  strength: number,
  ctx: CanvasRenderingContext2D,
): void {
  const img = ctx.createImageData(w, h);
  const dst = img.data;
  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return height[wy * w + wx];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);
      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      let nx = -dX;
      let ny = dY;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const p = (y * w + x) * 4;
      dst[p] = clampByte(128 + nx * 127);
      dst[p + 1] = clampByte(128 + ny * 127);
      dst[p + 2] = clampByte(128 + nz * 127);
      dst[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function writeGrayscale(field: Float32Array, w: number, h: number, ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(w, h);
  const dst = img.data;
  for (let i = 0; i < field.length; i++) {
    const v = clampByte(clamp01(field[i]) * 255);
    const p = i * 4;
    dst[p] = v;
    dst[p + 1] = v;
    dst[p + 2] = v;
    dst[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function wrapCanvases(
  colorCanvas: HTMLCanvasElement,
  normalCanvas: HTMLCanvasElement,
  roughCanvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
): ExteriorPbrSet {
  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeatX, repeatY);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;

  return { map, normalMap, roughnessMap };
}

/**
 * Deduplicated base-canvas cache: each procedural PBR material is computed ONCE in a single pass
 * regardless of how many different repeat values are requested (0 duplicate CPU loops, minimal VRAM).
 */
const baseCanvasCache = new Map<string, CachedBaseCanvases>();
const repeatVariantCache = new Map<string, ExteriorPbrSet>();
const singleTexCache = new Map<string, THREE.CanvasTexture>();

function getOrBuildBase(
  baseKey: string,
  repeatX: number,
  repeatY: number,
  builder: () => {
    colorCanvas: HTMLCanvasElement;
    normalCanvas: HTMLCanvasElement;
    roughCanvas: HTMLCanvasElement;
  },
): ExteriorPbrSet {
  let base = baseCanvasCache.get(baseKey);
  if (!base) {
    const built = builder();
    const defaultSet = wrapCanvases(
      built.colorCanvas,
      built.normalCanvas,
      built.roughCanvas,
      1,
      1,
    );
    base = { ...built, defaultSet };
    baseCanvasCache.set(baseKey, base);
  }
  if (repeatX === 1 && repeatY === 1) {
    return base.defaultSet;
  }
  const variantKey = `${baseKey}@${repeatX}x${repeatY}`;
  const hit = repeatVariantCache.get(variantKey);
  if (hit) return hit;
  const wrapped = wrapCanvases(
    base.colorCanvas,
    base.normalCanvas,
    base.roughCanvas,
    repeatX,
    repeatY,
  );
  repeatVariantCache.set(variantKey, wrapped);
  return wrapped;
}

/**
 * Single-pass high-res (1024x1024 diffuse + 512x512 Sobel normal & roughness) modern residential
 * 3-layer precast concrete facade panels with crisp floor/panel seams & fine mineral grain.
 * Designed for 1:1 world-UV mapping (tile ~ 6.4 m x 5.9 m = 2 stories x 4 panel bays).
 */
export function getPrecastConcretePbr(
  variant: 'white' | 'slate' | 'warmBeige' | 'graphite',
  repeatX = 1,
  repeatY = 1,
): ExteriorPbrSet {
  return getOrBuildBase(`precast-${variant}`, repeatX, repeatY, () => {
    const W = 1024;
    const H = 1024;
    const PW = 512;
    const PH = 512;
    const [cCan, cCtx] = makeCanvas(W, H);
    const [nCan, nCtx] = makeCanvas(PW, PH);
    const [rCan, rCtx] = makeCanvas(PW, PH);

    const palette =
      variant === 'white'
        ? { r: 234, g: 231, b: 224, seamDark: 0.77, roughBase: 0.84, seed: 11 }
        : variant === 'warmBeige'
          ? { r: 192, g: 182, b: 169, seamDark: 0.76, roughBase: 0.85, seed: 23 }
          : variant === 'graphite'
            ? { r: 86, g: 90, b: 96, seamDark: 0.65, roughBase: 0.80, seed: 47 }
            : { r: 122, g: 126, b: 132, seamDark: 0.68, roughBase: 0.82, seed: 37 };

    const img = cCtx.createImageData(W, H);
    const dst = img.data;
    const hField = new Float32Array(PW * PH);
    const rField = new Float32Array(PW * PH);
    const cols = 4;
    const rows = 4;

    for (let y = 0; y < H; y++) {
      const v = y / H;
      const rowF = v * rows;
      const rowIdx = Math.floor(rowF);
      const rowFrac = rowF - rowIdx;
      const distH = Math.min(rowFrac, 1 - rowFrac) * (H / rows);
      const sampleRow = (y & 1) === 0;
      const py = y >> 1;

      for (let x = 0; x < W; x++) {
        const u = x / W;
        const colF = u * cols;
        const colIdx = Math.floor(colF);
        const colFrac = colF - colIdx;
        const distV = Math.min(colFrac, 1 - colFrac) * (W / cols);

        const panelShift = (hash2D(colIdx, rowIdx, cols, rows, palette.seed) - 0.5) * 9;
        const broad = (tileFbm(u, v, 6, 3, palette.seed + 5) - 0.5) * 10;
        const grain = tileFbm(u, v, 28, 2, palette.seed + 17);
        const mineral = (grain - 0.5) * 9;

        let seamMul = 1.0;
        if (distH < 3.4) {
          const t = distH / 3.4;
          seamMul = Math.min(seamMul, palette.seamDark + (1 - palette.seamDark) * t * t);
        }
        if (distV < 2.8) {
          const t = distV / 2.8;
          seamMul = Math.min(seamMul, palette.seamDark + (1 - palette.seamDark) * t * t);
        }
        const drip = rowFrac < 0.06 ? (1 - rowFrac / 0.06) * 4.2 : 0;

        const p = (y * W + x) * 4;
        dst[p] = clampByte((palette.r + panelShift + broad + mineral - drip) * seamMul);
        dst[p + 1] = clampByte((palette.g + panelShift + broad + mineral - drip) * seamMul);
        dst[p + 2] = clampByte((palette.b + panelShift + broad + mineral - drip) * seamMul);
        dst[p + 3] = 255;

        // Single-pass 512x512 height & roughness downsample (0 duplicate tileFbm calls!)
        if (sampleRow && (x & 1) === 0) {
          const idx = py * PW + (x >> 1);
          let h = 0.65 + (grain - 0.5) * 0.16;
          let r = palette.roughBase + (grain - 0.5) * 0.09;
          if (distH < 4.0) {
            const t = distH / 4.0;
            h *= 0.25 + 0.75 * t;
            r = Math.max(r, 0.94);
          }
          if (distV < 3.2) {
            const t = distV / 3.2;
            h *= 0.35 + 0.65 * t;
            r = Math.max(r, 0.93);
          }
          hField[idx] = h;
          rField[idx] = r;
        }
      }
    }
    cCtx.putImageData(img, 0, 0);
    writeSobelNormal(hField, PW, PH, 2.2, nCtx);
    writeGrayscale(rField, PW, PH, rCtx);
    return { colorCanvas: cCan, normalCanvas: nCan, roughCanvas: rCan };
  });
}

/**
 * Single-pass high-res (1024x1024) dark charcoal clinker brick plinth texture
 * for modern ground-floor masonry facades.
 * World UV scale: 1 tile = 2.0 m wide x 1.8 m high (24 courses = 7.5 cm/course).
 */
export function getClinkerBrickPbr(repeatX = 1, repeatY = 1): ExteriorPbrSet {
  return getOrBuildBase('clinker-brick', repeatX, repeatY, () => {
    const W = 1024;
    const H = 1024;
    const PW = 512;
    const PH = 512;
    const [cCan, cCtx] = makeCanvas(W, H);
    const [nCan, nCtx] = makeCanvas(PW, PH);
    const [rCan, rCtx] = makeCanvas(PW, PH);

    const rows = 24;
    const cols = 8;
    const img = cCtx.createImageData(W, H);
    const dst = img.data;
    const hField = new Float32Array(PW * PH);
    const rField = new Float32Array(PW * PH);

    for (let y = 0; y < H; y++) {
      const v = y / H;
      const rPos = v * rows;
      const rIdx = Math.floor(rPos);
      const rFrac = rPos - rIdx;
      const isMortarH = rFrac < 0.11 || rFrac > 0.93;
      const rowOffset = (rIdx % 2) * 0.5 + (rIdx % 4 === 2 ? 0.25 : 0);
      const sampleRow = (y & 1) === 0;
      const py = y >> 1;

      for (let x = 0; x < W; x++) {
        const u = x / W;
        const cPos = u * cols + rowOffset;
        const cIdx = Math.floor(cPos);
        const cFrac = cPos - cIdx;
        const isMortarV = cFrac < 0.036 || cFrac > 0.974;

        const p = (y * W + x) * 4;
        const grain = tileFbm(u, v, 24, 2, 131);
        const micro = (grain - 0.5) * 14;
        const bHash = hash2D(cIdx, rIdx, cols, rows, 77);

        if (isMortarH || isMortarV) {
          const mTone = 34 + micro * 0.35;
          dst[p] = clampByte(mTone);
          dst[p + 1] = clampByte(mTone + 1);
          dst[p + 2] = clampByte(mTone + 3);
          dst[p + 3] = 255;
        } else {
          const bWarm = hash2D(cIdx + 13, rIdx + 7, cols, rows, 89);
          const base = 44 + bHash * 22;
          const warmShift = (bWarm - 0.5) * 7;
          dst[p] = clampByte(base + warmShift + micro);
          dst[p + 1] = clampByte(base + 1 + warmShift * 0.5 + micro);
          dst[p + 2] = clampByte(base + 4 - warmShift * 0.4 + micro);
          dst[p + 3] = 255;
        }

        if (sampleRow && (x & 1) === 0) {
          const idx = py * PW + (x >> 1);
          if (isMortarH || isMortarV) {
            hField[idx] = 0.2 + grain * 0.08;
            rField[idx] = 0.95;
          } else {
            const edgeDist = Math.min(
              rFrac - 0.11,
              0.93 - rFrac,
              (cFrac - 0.036) * 2.5,
              (0.974 - cFrac) * 2.5,
            );
            const bevel = clamp01(edgeDist / 0.08);
            hField[idx] = 0.62 + bevel * 0.22 + (grain - 0.5) * 0.14 + (bHash - 0.5) * 0.06;
            rField[idx] = 0.72 + (bHash - 0.5) * 0.16 + (grain - 0.5) * 0.08;
          }
        }
      }
    }
    cCtx.putImageData(img, 0, 0);
    writeSobelNormal(hField, PW, PH, 3.0, nCtx);
    writeGrayscale(rField, PW, PH, rCtx);
    return { colorCanvas: cCan, normalCanvas: nCan, roughCanvas: rCan };
  });
}

/**
 * Single-pass high-res (1024x1024) concrete interlocking pavers.
 * World UV scale: 1 tile = 1.6 m x 1.6 m (8 cols of 20 cm x 16 rows of 10 cm — standard 10x20 cm pavers).
 */
export function getConcretePaverPbr(
  variant: 'sidewalk' | 'parking' | 'road',
  repeatX = 1,
  repeatY = 1,
): ExteriorPbrSet {
  return getOrBuildBase(`paver-${variant}`, repeatX, repeatY, () => {
    const W = 1024;
    const H = 1024;
    const PW = 512;
    const PH = 512;
    const [cCan, cCtx] = makeCanvas(W, H);
    const [nCan, nCtx] = makeCanvas(PW, PH);
    const [rCan, rCtx] = makeCanvas(PW, PH);

    const rows = 16;
    const cols = 8;
    const baseRgb =
      variant === 'sidewalk'
        ? [184, 181, 174]
        : variant === 'road'
          ? [168, 165, 159]
          : [116, 118, 121];
    const jointRgb =
      variant === 'sidewalk'
        ? [112, 108, 100]
        : variant === 'road'
          ? [102, 100, 95]
          : [68, 70, 72];
    const seed = variant === 'sidewalk' ? 211 : variant === 'road' ? 233 : 251;

    const img = cCtx.createImageData(W, H);
    const dst = img.data;
    const hField = new Float32Array(PW * PH);
    const rField = new Float32Array(PW * PH);

    for (let y = 0; y < H; y++) {
      const v = y / H;
      const rPos = v * rows;
      const rIdx = Math.floor(rPos);
      const rFrac = rPos - rIdx;
      const offset = (rIdx % 2) * 0.5;
      const dR = Math.min(rFrac, 1 - rFrac);
      const sampleRow = (y & 1) === 0;
      const py = y >> 1;

      for (let x = 0; x < W; x++) {
        const u = x / W;
        const cPos = u * cols + offset;
        const cIdx = Math.floor(cPos);
        const cFrac = cPos - cIdx;
        const dC = Math.min(cFrac, 1 - cFrac);

        const p = (y * W + x) * 4;
        const isJoint = dR < 0.048 || dC < 0.026;
        const isChamfer = !isJoint && (dR < 0.11 || dC < 0.06);
        const grain = tileFbm(u, v, 40, 2, seed + 9);
        const aggregate = (grain - 0.5) * 16;
        const weather = (tileFbm(u, v, 4, 2, seed + 29) - 0.5) * 12;
        const bVar = hash2D(cIdx, rIdx, cols, rows, seed);

        if (isJoint) {
          dst[p] = clampByte(jointRgb[0] + aggregate * 0.4);
          dst[p + 1] = clampByte(jointRgb[1] + aggregate * 0.4);
          dst[p + 2] = clampByte(jointRgb[2] + aggregate * 0.4);
          dst[p + 3] = 255;
        } else {
          const tone = (bVar - 0.5) * 20;
          const chamfMul = isChamfer ? 0.91 : 1.0;
          dst[p] = clampByte((baseRgb[0] + tone + aggregate + weather) * chamfMul);
          dst[p + 1] = clampByte((baseRgb[1] + tone + aggregate + weather) * chamfMul);
          dst[p + 2] = clampByte((baseRgb[2] + tone + aggregate + weather) * chamfMul);
          dst[p + 3] = 255;
        }

        if (sampleRow && (x & 1) === 0) {
          const idx = py * PW + (x >> 1);
          if (isJoint) {
            hField[idx] = 0.18;
            rField[idx] = 0.96;
          } else {
            const chamf = clamp01(Math.min((dR - 0.048) / 0.08, (dC - 0.026) / 0.045));
            hField[idx] = 0.45 + chamf * 0.38 + (grain - 0.5) * 0.14;
            rField[idx] =
              (variant === 'sidewalk' ? 0.86 : variant === 'road' ? 0.84 : 0.82) +
              (bVar - 0.5) * 0.08 +
              (grain - 0.5) * 0.06;
          }
        }
      }
    }
    cCtx.putImageData(img, 0, 0);
    writeSobelNormal(hField, PW, PH, 2.8, nCtx);
    writeGrayscale(rField, PW, PH, rCtx);
    return { colorCanvas: cCan, normalCanvas: nCan, roughCanvas: rCan };
  });
}

/**
 * High-res precast concrete curb blocks (1.0 m block length per repeat)
 * with realistic expansion joints, chamfered top highlights, and stone aggregate grain.
 */
export function getConcreteCurbPbr(repeatX = 1, repeatY = 1): ExteriorPbrSet {
  return getOrBuildBase('concrete-curb', repeatX, repeatY, () => {
    const W = 512;
    const H = 256;
    const PW = 256;
    const PH = 128;
    const [cCan, cCtx] = makeCanvas(W, H);
    const [nCan, nCtx] = makeCanvas(PW, PH);
    const [rCan, rCtx] = makeCanvas(PW, PH);

    const img = cCtx.createImageData(W, H);
    const dst = img.data;
    const hField = new Float32Array(PW * PH);
    const rField = new Float32Array(PW * PH);

    // 2 curb blocks (1.0 m each) per 2.0 m UV tile
    const blocks = 2;
    for (let y = 0; y < H; y++) {
      const v = y / H;
      const sampleRow = (y & 1) === 0;
      const py = y >> 1;
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const bPos = u * blocks;
        const bIdx = Math.floor(bPos);
        const bFrac = bPos - bIdx;
        const distJoint = Math.min(bFrac, 1 - bFrac);
        const isJoint = distJoint < 0.016;
        const isChamf = !isJoint && distJoint < 0.04;

        const grain = tileFbm(u, v, 24, 2, 277);
        const blockShift = (hash2D(bIdx, 1, blocks, 2, 281) - 0.5) * 14;
        const agg = (grain - 0.5) * 16;
        const p = (y * W + x) * 4;

        if (isJoint) {
          dst[p] = clampByte(116 + agg * 0.4);
          dst[p + 1] = clampByte(113 + agg * 0.4);
          dst[p + 2] = clampByte(107 + agg * 0.4);
          dst[p + 3] = 255;
        } else {
          const mul = isChamf ? 0.93 : 1.0;
          dst[p] = clampByte((184 + blockShift + agg) * mul);
          dst[p + 1] = clampByte((180 + blockShift + agg) * mul);
          dst[p + 2] = clampByte((172 + blockShift + agg) * mul);
          dst[p + 3] = 255;
        }

        if (sampleRow && (x & 1) === 0) {
          const idx = py * PW + (x >> 1);
          hField[idx] = isJoint ? 0.2 : isChamf ? 0.55 : 0.72 + (grain - 0.5) * 0.14;
          rField[idx] = isJoint ? 0.96 : 0.87 + (grain - 0.5) * 0.06;
        }
      }
    }
    cCtx.putImageData(img, 0, 0);
    writeSobelNormal(hField, PW, PH, 2.4, nCtx);
    writeGrayscale(rField, PW, PH, rCtx);
    return { colorCanvas: cCan, normalCanvas: nCan, roughCanvas: rCan };
  });
}

/**
 * Single-pass high-res (1024x1024) weathered urban street asphalt
 * (World UV: U = full 8 m road width -> dual wheel tracks at 0.28 and 0.72, V = 8 m road length).
 */
export function getAsphaltPbr(repeatX = 1, repeatY = 1): ExteriorPbrSet {
  return getOrBuildBase('asphalt', repeatX, repeatY, () => {
    const W = 1024;
    const H = 1024;
    const PW = 512;
    const PH = 512;
    const [cCan, cCtx] = makeCanvas(W, H);
    const [nCan, nCtx] = makeCanvas(PW, PH);
    const [rCan, rCtx] = makeCanvas(PW, PH);

    const img = cCtx.createImageData(W, H);
    const dst = img.data;
    const hField = new Float32Array(PW * PH);
    const rField = new Float32Array(PW * PH);

    for (let y = 0; y < H; y++) {
      const v = y / H;
      const sampleRow = (y & 1) === 0;
      const py = y >> 1;
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const trackL = Math.exp(-Math.pow((u - 0.28) / 0.11, 2));
        const trackR = Math.exp(-Math.pow((u - 0.72) / 0.11, 2));
        const track = Math.max(trackL, trackR);

        const macro = (tileFbm(u, v, 4, 2, 307) - 0.5) * 16;
        const fine = tileFbm(u, v, 56, 2, 313);
        const pebble = hash2D(x, y, W, H, 331) > 0.94 ? 15 : 0;

        const base = 71 - track * 7 + macro + (fine - 0.5) * 18 + pebble;
        const p = (y * W + x) * 4;
        dst[p] = clampByte(base);
        dst[p + 1] = clampByte(base + 1);
        dst[p + 2] = clampByte(base + 4);
        dst[p + 3] = 255;

        if (sampleRow && (x & 1) === 0) {
          const idx = py * PW + (x >> 1);
          hField[idx] = 0.5 + (fine - 0.5) * 0.45;
          rField[idx] = 0.87 - track * 0.12 + (fine - 0.5) * 0.08;
        }
      }
    }
    cCtx.putImageData(img, 0, 0);
    writeSobelNormal(hField, PW, PH, 2.5, nCtx);
    writeGrayscale(rField, PW, PH, rCtx);
    return { colorCanvas: cCan, normalCanvas: nCan, roughCanvas: rCan };
  });
}

/**
 * Single-pass high-res (1024x1024) organic lush residential lawn texture.
 */
export function getLawnGrassPbr(repeatX = 1, repeatY = 1): ExteriorPbrSet {
  return getOrBuildBase('lawn', repeatX, repeatY, () => {
    const W = 1024;
    const H = 1024;
    const PW = 512;
    const PH = 512;
    const [cCan, cCtx] = makeCanvas(W, H);
    const [nCan, nCtx] = makeCanvas(PW, PH);
    const [rCan, rCtx] = makeCanvas(PW, PH);

    const img = cCtx.createImageData(W, H);
    const dst = img.data;
    const hField = new Float32Array(PW * PH);
    const rField = new Float32Array(PW * PH);

    for (let y = 0; y < H; y++) {
      const v = y / H;
      const sampleRow = (y & 1) === 0;
      const py = y >> 1;
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const patch = tileFbm(u, v, 5, 2, 401);
        const tuft = tileFbm(u, v, 24, 2, 419);
        const blade = tileValueNoise(u, v, 96, 96, 433);

        const r = 74 + patch * 28 + (tuft - 0.5) * 20 + (blade - 0.5) * 14;
        const g = 104 + patch * 32 + (tuft - 0.5) * 24 + (blade - 0.5) * 18;
        const b = 52 + patch * 16 + (tuft - 0.5) * 12 + (blade - 0.5) * 10;

        const p = (y * W + x) * 4;
        dst[p] = clampByte(r);
        dst[p + 1] = clampByte(g);
        dst[p + 2] = clampByte(b);
        dst[p + 3] = 255;

        if (sampleRow && (x & 1) === 0) {
          const idx = py * PW + (x >> 1);
          hField[idx] = 0.4 + tuft * 0.35 + blade * 0.25;
          rField[idx] = 0.88 + (0.5 - tuft) * 0.1;
        }
      }
    }
    cCtx.putImageData(img, 0, 0);
    writeSobelNormal(hField, PW, PH, 2.8, nCtx);
    writeGrayscale(rField, PW, PH, rCtx);
    return { colorCanvas: cCan, normalCanvas: nCan, roughCanvas: rCan };
  });
}

/**
 * Single-pass high-res (1024x1024 diffuse + 512x512 Sobel normal & roughness) crushed grey-beige
 * gravel aggregate PBR for the enclosed elevated terrace deck above Building A's underground parking.
 */
export function getGravelPbr(repeatX = 1, repeatY = 1): ExteriorPbrSet {
  return getOrBuildBase('gravel-courtyard', repeatX, repeatY, () => {
    const W = 1024;
    const H = 1024;
    const PW = 512;
    const PH = 512;
    const [cCan, cCtx] = makeCanvas(W, H);
    const [nCan, nCtx] = makeCanvas(PW, PH);
    const [rCan, rCtx] = makeCanvas(PW, PH);

    const img = cCtx.createImageData(W, H);
    const dst = img.data;
    const hField = new Float32Array(PW * PH);
    const rField = new Float32Array(PW * PH);

    for (let y = 0; y < H; y++) {
      const v = y / H;
      const sampleRow = (y & 1) === 0;
      const py = y >> 1;
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const macro = (tileFbm(u, v, 6, 2, 461) - 0.5) * 20;
        const pebbles = tileFbm(u, v, 38, 2, 479);
        const grit = tileValueNoise(u, v, 120, 120, 491);
        const speckle = hash2D(x, y, W, H, 499);
        const pebbleTone =
          speckle > 0.88 ? 28 : speckle < 0.14 ? -30 : (pebbles - 0.5) * 34 + (grit - 0.5) * 20;

        const r = 172 + macro + pebbleTone;
        const g = 170 + macro + pebbleTone * 0.97;
        const b = 165 + macro + pebbleTone * 0.94;

        const p = (y * W + x) * 4;
        dst[p] = clampByte(r);
        dst[p + 1] = clampByte(g);
        dst[p + 2] = clampByte(b);
        dst[p + 3] = 255;

        if (sampleRow && (x & 1) === 0) {
          const idx = py * PW + (x >> 1);
          const peak = pebbleTone / 36;
          hField[idx] = clamp01(0.5 + (pebbles - 0.5) * 0.45 + (grit - 0.5) * 0.36 + peak * 0.38);
          rField[idx] = clamp01(0.95 + (0.5 - pebbles) * 0.08);
        }
      }
    }
    cCtx.putImageData(img, 0, 0);
    writeSobelNormal(hField, PW, PH, 3.8, nCtx);
    writeGrayscale(rField, PW, PH, rCtx);
    return { colorCanvas: cCan, normalCanvas: nCan, roughCanvas: rCan };
  });
}

/**
 * Tree bark PBR (silver birch with horizontal dark lenticels OR furrowed linden bark).
 */
export function getTreeBarkPbr(variant: 'birch' | 'linden'): ExteriorPbrSet {
  return getOrBuildBase(`bark-${variant}`, 1, 3, () => {
    const W = 512;
    const H = 512;
    const PW = 256;
    const PH = 256;
    const [cCan, cCtx] = makeCanvas(W, H);
    const [nCan, nCtx] = makeCanvas(PW, PH);
    const [rCan, rCtx] = makeCanvas(PW, PH);

    const img = cCtx.createImageData(W, H);
    const dst = img.data;
    const hField = new Float32Array(PW * PH);
    const rField = new Float32Array(PW * PH);

    for (let y = 0; y < H; y++) {
      const v = y / H;
      const sampleRow = (y & 1) === 0;
      const py = y >> 1;
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const p = (y * W + x) * 4;
        if (variant === 'birch') {
          const baseNoise = tileFbm(u, v, 8, 2, 503);
          const lenticel = tileValueNoise(u, v, 6, 48, 521);
          const isMark = lenticel > 0.72;
          const darkPatch = tileFbm(u, v, 4, 2, 541) > 0.67;
          let tone = 214 + (baseNoise - 0.5) * 24;
          if (isMark) tone *= 0.26;
          else if (darkPatch) tone *= 0.52;
          dst[p] = clampByte(tone);
          dst[p + 1] = clampByte(tone - 3);
          dst[p + 2] = clampByte(tone - 8);
          dst[p + 3] = 255;

          if (sampleRow && (x & 1) === 0) {
            const idx = py * PW + (x >> 1);
            hField[idx] = isMark ? 0.32 : 0.74;
            rField[idx] = isMark ? 0.94 : 0.78;
          }
        } else {
          const furrow = tileFbm(u * 2.2, v * 0.45, 14, 2, 557);
          const fine = tileFbm(u, v, 32, 2, 569);
          const ridge = furrow * 0.75 + fine * 0.25;
          dst[p] = clampByte(66 + ridge * 46);
          dst[p + 1] = clampByte(58 + ridge * 40);
          dst[p + 2] = clampByte(49 + ridge * 32);
          dst[p + 3] = 255;

          if (sampleRow && (x & 1) === 0) {
            const idx = py * PW + (x >> 1);
            hField[idx] = furrow;
            rField[idx] = 0.86 + (1 - furrow) * 0.1;
          }
        }
      }
    }
    cCtx.putImageData(img, 0, 0);
    writeSobelNormal(hField, PW, PH, 3.2, nCtx);
    writeGrayscale(rField, PW, PH, rCtx);
    return { colorCanvas: cCan, normalCanvas: nCan, roughCanvas: rCan };
  });
}

/**
 * Rich overlapping leafy foliage canopy PBR with 2-layer sunlit / shaded palettes so
 * trees have natural volumetric crown shading in BOTH WebGL2 and WebGPU Path-Tracer.
 */
export function getFoliageCanopyPbr(
  variant: 'birch-sunlit' | 'birch-shaded' | 'linden-sunlit' | 'linden-shaded' | 'burgundy',
): ExteriorPbrSet {
  return getOrBuildBase(`foliage-${variant}`, 2, 2, () => {
    const W = 512;
    const H = 512;
    const PW = 256;
    const PH = 256;
    const [cCan, cCtx] = makeCanvas(W, H);
    const [nCan, nCtx] = makeCanvas(PW, PH);
    const [rCan, rCtx] = makeCanvas(PW, PH);

    const palettes: Record<
      typeof variant,
      { bg: string; leaves: string[]; seed: number }
    > = {
      'birch-sunlit': {
        bg: '#486D31',
        leaves: ['#6C9442', '#7EA84E', '#587E38', '#8EB85A', '#4D7231'],
        seed: 601,
      },
      'birch-shaded': {
        bg: '#2A4520',
        leaves: ['#3E602D', '#4A6E35', '#345226', '#557B3D', '#2D4721'],
        seed: 613,
      },
      'linden-sunlit': {
        bg: '#34572B',
        leaves: ['#4B753C', '#5A8746', '#3E6533', '#6A9752', '#375A2D'],
        seed: 631,
      },
      'linden-shaded': {
        bg: '#1E351C',
        leaves: ['#2B4A26', '#34582D', '#233F20', '#3D6434', '#1F361C'],
        seed: 643,
      },
      burgundy: {
        bg: '#3B1822',
        leaves: ['#5D2434', '#722D41', '#4A1D2A', '#83374C', '#3E1621'],
        seed: 661,
      },
    };

    const tones = palettes[variant];
    cCtx.fillStyle = tones.bg;
    cCtx.fillRect(0, 0, W, H);

    const count = 1350;
    for (let i = 0; i < count; i++) {
      const cx = hash2D(i, 1, count, 4, tones.seed) * W;
      const cy = hash2D(i, 2, count, 4, tones.seed) * H;
      const rx = 7 + hash2D(i, 3, count, 4, tones.seed) * 11;
      const ry = 4 + hash2D(i, 0, count, 4, tones.seed) * 6;
      const rot = hash2D(i + 17, 2, count, 4, tones.seed + 5) * Math.PI;
      const col = tones.leaves[i % tones.leaves.length];

      for (const ox of [-W, 0, W]) {
        for (const oy of [-H, 0, H]) {
          const px = cx + ox;
          const py = cy + oy;
          if (px < -24 || px > W + 24 || py < -24 || py > H + 24) continue;
          cCtx.save();
          cCtx.translate(px, py);
          cCtx.rotate(rot);
          cCtx.fillStyle = col;
          cCtx.beginPath();
          cCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          cCtx.fill();
          cCtx.restore();
        }
      }
    }

    const [, sCtx] = makeCanvas(PW, PH);
    sCtx.drawImage(cCan, 0, 0, PW, PH);
    const src = sCtx.getImageData(0, 0, PW, PH).data;
    const hField = new Float32Array(PW * PH);
    const rField = new Float32Array(PW * PH);
    for (let i = 0; i < PW * PH; i++) {
      const p = i * 4;
      const lum = (src[p] * 0.3 + src[p + 1] * 0.59 + src[p + 2] * 0.11) / 255;
      hField[i] = clamp01(lum * 1.45);
      rField[i] = clamp01(0.88 - lum * 0.32);
    }
    writeSobelNormal(hField, PW, PH, 3.6, nCtx);
    writeGrayscale(rField, PW, PH, rCtx);
    return { colorCanvas: cCan, normalCanvas: nCan, roughCanvas: rCan };
  });
}

/**
 * Traditional horizontal painted timber clapboard siding PBR.
 */
export function getWoodSidingPbr(
  palette: 'ochre' | 'sage' | 'cream' | 'terracotta',
  repeatX = 1,
  repeatY = 1,
): ExteriorPbrSet {
  return getOrBuildBase(`wood-siding-${palette}`, repeatX, repeatY, () => {
    const W = 512;
    const H = 512;
    const PW = 256;
    const PH = 256;
    const [cCan, cCtx] = makeCanvas(W, H);
    const [nCan, nCtx] = makeCanvas(PW, PH);
    const [rCan, rCtx] = makeCanvas(PW, PH);

    const rgb =
      palette === 'ochre'
        ? [206, 174, 114]
        : palette === 'sage'
          ? [144, 162, 146]
          : palette === 'cream'
            ? [222, 214, 198]
            : [184, 128, 106];

    const planks = 16;
    const img = cCtx.createImageData(W, H);
    const dst = img.data;
    const hField = new Float32Array(PW * PH);
    const rField = new Float32Array(PW * PH);

    for (let y = 0; y < H; y++) {
      const v = y / H;
      const pPos = v * planks;
      const pIdx = Math.floor(pPos);
      const pFrac = pPos - pIdx;
      const plankTone = (hash2D(pIdx, 3, planks, 8, 709) - 0.5) * 12;
      const overlapShadow = pFrac > 0.88 ? 0.72 + ((1 - pFrac) / 0.12) * 0.28 : 1.0;
      const sampleRow = (y & 1) === 0;
      const py = y >> 1;

      for (let x = 0; x < W; x++) {
        const u = x / W;
        const grain = tileFbm(u * 0.4, v * 3.0, 12, 2, 719);
        const grainDelta = (grain - 0.5) * 10;
        const p = (y * W + x) * 4;
        dst[p] = clampByte((rgb[0] + plankTone + grainDelta) * overlapShadow);
        dst[p + 1] = clampByte((rgb[1] + plankTone + grainDelta) * overlapShadow);
        dst[p + 2] = clampByte((rgb[2] + plankTone + grainDelta) * overlapShadow);
        dst[p + 3] = 255;

        if (sampleRow && (x & 1) === 0) {
          const idx = py * PW + (x >> 1);
          hField[idx] = pFrac > 0.9 ? 0.15 : 0.35 + pFrac * 0.55 + (grain - 0.5) * 0.08;
          rField[idx] = 0.76 + (grain - 0.5) * 0.08;
        }
      }
    }
    cCtx.putImageData(img, 0, 0);
    writeSobelNormal(hField, PW, PH, 2.8, nCtx);
    writeGrayscale(rField, PW, PH, rCtx);
    return { colorCanvas: cCan, normalCanvas: nCan, roughCanvas: rCan };
  });
}

/**
 * Classic pitched roof PBR paired with `createRoofSlopeGeo`:
 * - U runs along the ridge -> vertical standing seams & tile columns run DOWN the slope
 * - V runs down the slope -> horizontal clay tile courses overlap DOWN the slope
 */
export function getRoofPbr(variant: 'terracotta' | 'slate', repeatX = 1, repeatY = 1): ExteriorPbrSet {
  return getOrBuildBase(`roof-${variant}`, repeatX, repeatY, () => {
    const W = 512;
    const H = 512;
    const PW = 256;
    const PH = 256;
    const [cCan, cCtx] = makeCanvas(W, H);
    const [nCan, nCtx] = makeCanvas(PW, PH);
    const [rCan, rCtx] = makeCanvas(PW, PH);

    const img = cCtx.createImageData(W, H);
    const dst = img.data;
    const hField = new Float32Array(PW * PH);
    const rField = new Float32Array(PW * PH);

    if (variant === 'terracotta') {
      const rows = 14;
      const cols = 12;
      for (let y = 0; y < H; y++) {
        const v = y / H;
        const rIdx = Math.floor(v * rows);
        const rFrac = (v * rows) % 1;
        const sampleRow = (y & 1) === 0;
        const py = y >> 1;
        for (let x = 0; x < W; x++) {
          const u = x / W;
          const cIdx = Math.floor(u * cols);
          const cFrac = (u * cols) % 1;
          const wave = Math.sin(cFrac * Math.PI);
          const tileVar = (hash2D(cIdx, rIdx, cols, rows, 809) - 0.5) * 24;
          const shadow = rFrac > 0.86 ? 0.68 : 0.86 + wave * 0.16;
          const p = (y * W + x) * 4;
          dst[p] = clampByte((158 + tileVar) * shadow);
          dst[p + 1] = clampByte((82 + tileVar * 0.55) * shadow);
          dst[p + 2] = clampByte((58 + tileVar * 0.4) * shadow);
          dst[p + 3] = 255;

          if (sampleRow && (x & 1) === 0) {
            const idx = py * PW + (x >> 1);
            hField[idx] = rFrac > 0.86 ? 0.2 : 0.45 + wave * 0.45;
            rField[idx] = 0.78;
          }
        }
      }
    } else {
      // Standing-seam dark zinc/anthracite metal roof (ribs run along V = down the slope)
      const seams = 10;
      for (let y = 0; y < H; y++) {
        const v = y / H;
        const sampleRow = (y & 1) === 0;
        const py = y >> 1;
        for (let x = 0; x < W; x++) {
          const u = x / W;
          const sFrac = (u * seams) % 1;
          const distSeam = Math.min(sFrac, 1 - sFrac);
          const weather = (tileFbm(u, v, 8, 2, 827) - 0.5) * 10;
          const isRib = distSeam < 0.055;
          const base = isRib ? 48 : 66 + weather;
          const p = (y * W + x) * 4;
          dst[p] = clampByte(base);
          dst[p + 1] = clampByte(base + 3);
          dst[p + 2] = clampByte(base + 7);
          dst[p + 3] = 255;

          if (sampleRow && (x & 1) === 0) {
            const idx = py * PW + (x >> 1);
            hField[idx] = isRib ? 0.92 : 0.42;
            rField[idx] = isRib ? 0.46 : 0.58;
          }
        }
      }
    }

    cCtx.putImageData(img, 0, 0);
    writeSobelNormal(hField, PW, PH, 3.0, nCtx);
    writeGrayscale(rField, PW, PH, rCtx);
    return { colorCanvas: cCan, normalCanvas: nCan, roughCanvas: rCan };
  });
}

/**
 * Monocrystalline rooftop photovoltaic solar panel PBR.
 */
export function getSolarPanelPbr(): ExteriorPbrSet {
  return getOrBuildBase('solar-panel-pv', 1, 1, () => {
    const W = 512;
    const H = 512;
    const PW = 256;
    const PH = 256;
    const [cCan, cCtx] = makeCanvas(W, H);
    const [nCan, nCtx] = makeCanvas(PW, PH);
    const [rCan, rCtx] = makeCanvas(PW, PH);

    cCtx.fillStyle = '#131D30';
    cCtx.fillRect(0, 0, W, H);

    cCtx.strokeStyle = '#9BA4B0';
    cCtx.lineWidth = 10;
    cCtx.strokeRect(5, 5, W - 10, H - 10);

    const cols = 6;
    const rows = 10;
    const cw = (W - 24) / cols;
    const ch = (H - 24) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 12 + c * cw;
        const y = 12 + r * ch;
        const shade = ((r * 7 + c * 13) % 5) * 3;
        cCtx.fillStyle = `rgb(${18 + shade}, ${30 + shade}, ${54 + shade})`;
        cCtx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
        cCtx.strokeStyle = 'rgba(195, 210, 228, 0.35)';
        cCtx.lineWidth = 1;
        cCtx.beginPath();
        cCtx.moveTo(x + cw * 0.33, y + 2);
        cCtx.lineTo(x + cw * 0.33, y + ch - 2);
        cCtx.moveTo(x + cw * 0.67, y + 2);
        cCtx.lineTo(x + cw * 0.67, y + ch - 2);
        cCtx.stroke();
      }
    }

    const hField = new Float32Array(PW * PH);
    const rField = new Float32Array(PW * PH);
    for (let y = 0; y < PH; y++) {
      for (let x = 0; x < PW; x++) {
        const isBorder = x < 6 || x >= PW - 6 || y < 6 || y >= PH - 6;
        const i = y * PW + x;
        hField[i] = isBorder ? 0.9 : 0.5;
        rField[i] = isBorder ? 0.38 : 0.14;
      }
    }
    writeSobelNormal(hField, PW, PH, 2.2, nCtx);
    writeGrayscale(rField, PW, PH, rCtx);
    return { colorCanvas: cCan, normalCanvas: nCan, roughCanvas: rCan };
  });
}

/**
 * Crisp white road-paint EV charging pavement stencil (transparent alpha cutout
 * so dark concrete pavers / asphalt show cleanly underneath — zero blue sticker background).
 */
export function getEvStencilTexture(): THREE.CanvasTexture {
  const key = 'ev-pavement-stencil-white';
  const hit = singleTexCache.get(key);
  if (hit) return hit;

  const [can, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  const paint = '#E8E6DF';
  ctx.strokeStyle = paint;
  ctx.fillStyle = paint;

  // Clean white road-paint circle outline
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.stroke();

  // Bold white lightning bolt centered inside circle
  ctx.beginPath();
  ctx.moveTo(142, 48);
  ctx.lineTo(84, 134);
  ctx.lineTo(126, 134);
  ctx.lineTo(112, 208);
  ctx.lineTo(174, 118);
  ctx.lineTo(132, 118);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  singleTexCache.set(key, tex);
  return tex;
}

/**
 * Crisp white road-paint accessible parking pavement stencil (transparent alpha
 * cutout painted directly onto pavers/asphalt without a blue box).
 */
export function getDisabledStencilTexture(): THREE.CanvasTexture {
  const key = 'disabled-stencil-white';
  const hit = singleTexCache.get(key);
  if (hit) return hit;

  const [can, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  const paint = '#E8E6DF';
  ctx.fillStyle = paint;
  ctx.strokeStyle = paint;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Head
  ctx.beginPath();
  ctx.arc(118, 48, 20, 0, Math.PI * 2);
  ctx.fill();
  // Torso, arm & bent leg
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(116, 74);
  ctx.lineTo(118, 144);
  ctx.lineTo(178, 144);
  ctx.lineTo(202, 204);
  ctx.lineTo(222, 196);
  ctx.moveTo(118, 108);
  ctx.lineTo(164, 108);
  ctx.stroke();
  // Wheel arc
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.arc(110, 168, 52, 0.32, Math.PI * 1.48);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  singleTexCache.set(key, tex);
  return tex;
}

/**
 * Crisp European road & architectural signage textures:
 * - 'parking-ev': European blue "P" + white EV lightning badge
 * - 'crosswalk': European blue pedestrian crosswalk sign (white triangle + zebra figure)
 * - 'building-1': Modern dark-anthracite street plaque "PARK AVE 1"
 * - 'building-2': Modern dark-anthracite street plaque "PARK AVE 2" (Building A)
 * - 'building-3': Modern dark-anthracite street plaque "PARK AVE 3" (Building B)
 */
export function getRoadSignTexture(
  kind: 'parking-ev' | 'crosswalk' | 'building-1' | 'building-2' | 'building-3',
): THREE.CanvasTexture {
  const key = `road-sign-${kind}`;
  const hit = singleTexCache.get(key);
  if (hit) return hit;

  const [can, ctx] = makeCanvas(256, 256);
  if (kind === 'parking-ev') {
    ctx.fillStyle = '#1859A8';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#F4F6F8';
    ctx.lineWidth = 12;
    ctx.strokeRect(12, 12, 232, 232);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 148px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', 102, 116);
    // Green/white EV plug badge bottom-right
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.arc(184, 182, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(190, 152);
    ctx.lineTo(166, 186);
    ctx.lineTo(183, 186);
    ctx.lineTo(176, 212);
    ctx.lineTo(202, 176);
    ctx.lineTo(186, 176);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'crosswalk') {
    ctx.fillStyle = '#1859A8';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#F4F6F8';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 236, 236);
    // White inner triangle
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(128, 34);
    ctx.lineTo(222, 212);
    ctx.lineTo(34, 212);
    ctx.closePath();
    ctx.fill();
    // Stylized pedestrian & zebra bars
    ctx.fillStyle = '#1C2229';
    ctx.beginPath();
    ctx.arc(132, 92, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#1C2229';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(130, 108);
    ctx.lineTo(124, 146);
    ctx.lineTo(106, 182);
    ctx.moveTo(124, 146);
    ctx.lineTo(146, 182);
    ctx.moveTo(110, 130);
    ctx.lineTo(148, 126);
    ctx.stroke();
    // Zebra stripes
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(66 + i * 34, 192, 20, 12);
    }
  } else {
    // Modern anthracite building number plaque: "PARK AVE 1", "2", or "3"
    const num = kind === 'building-2' ? '2' : kind === 'building-3' ? '3' : '1';
    ctx.fillStyle = '#252930';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#D6D9DF';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.fillStyle = '#F4F6F8';
    ctx.font = 'bold 28px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PARK AVE', 128, 62);
    ctx.font = 'bold 138px Inter, Arial, sans-serif';
    ctx.fillText(num, 128, 198);
  }

  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  singleTexCache.set(key, tex);
  return tex;
}
