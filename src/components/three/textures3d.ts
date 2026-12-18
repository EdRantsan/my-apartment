import * as THREE from 'three';

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface SurfaceMicroPbrSet {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

// Shared module-level image loader cache so each photograph is fetched & decoded only once
const imageCache = new Map<string, Promise<HTMLImageElement>>();

// Module-level PBR texture caches so 2D <-> 3D toggles cost 0 ms (no re-running Sobel pixel loops)
interface CachedAsyncPbr {
  set: PbrTextureSet;
  ready: boolean;
  listeners: Set<() => void>;
}
let cachedParquet: CachedAsyncPbr | null = null;
const cachedStoneTiles = new Map<string, CachedAsyncPbr>();
let cachedBalconyDeck: PbrTextureSet | null = null;
let cachedPlasterMicro: SurfaceMicroPbrSet | null = null;
let cachedChromeEnvMap: THREE.CanvasTexture | null = null;
let cachedEntryMat: PbrTextureSet | null = null;

function loadSharedImage(src: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(src);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => {
      imageCache.delete(src);
      reject(err);
    };
    img.src = src;
  });

  imageCache.set(src, promise);
  return promise;
}

/**
 * Deterministic 2D hash in [0, 1] for seamless tileable procedural noise (zero Math.random flicker).
 */
function hash2D(ix: number, iy: number, periodX: number, periodY: number, seed: number): number {
  const wx = ((ix % periodX) + periodX) % periodX;
  const wy = ((iy % periodY) + periodY) % periodY;
  let n = Math.imul(wx, 374761393) + Math.imul(wy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Seamless tileable bilinear value noise over [0..periodX) x [0..periodY).
 */
function tileValueNoise(
  u: number,
  v: number,
  periodX: number,
  periodY: number,
  seed: number,
): number {
  const fx = u * periodX;
  const fy = v * periodY;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);

  const n00 = hash2D(ix, iy, periodX, periodY, seed);
  const n10 = hash2D(ix + 1, iy, periodX, periodY, seed);
  const n01 = hash2D(ix, iy + 1, periodX, periodY, seed);
  const n11 = hash2D(ix + 1, iy + 1, periodX, periodY, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

/**
 * Computes a seamless wrapping tangent-space Sobel normal map from a normalized height field [0..1].
 */
function writeSobelNormalCanvas(
  heightField: Float32Array,
  w: number,
  h: number,
  strength: number,
  normalCtx: CanvasRenderingContext2D,
) {
  const out = normalCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return heightField[wy * w + wx];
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

      // Tangent-space normal (Three.js OpenGL convention: +Y up)
      let nx = -dX;
      let ny = dY;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const p = (y * w + x) * 4;
      dst[p] = clampByte(128 + nx * 127);
      dst[p + 1] = clampByte(128 + ny * 127);
      dst[p + 2] = clampByte(128 + nz * 127);
      dst[p + 3] = 255;
    }
  }

  normalCtx.putImageData(out, 0, 0);
}

/**
 * Writes a normalized [0..1] roughness field into a linear grayscale canvas.
 */
function writeGrayscaleCanvas(
  field: Float32Array,
  w: number,
  h: number,
  ctx: CanvasRenderingContext2D,
) {
  const out = ctx.createImageData(w, h);
  const dst = out.data;
  for (let i = 0; i < field.length; i++) {
    const v = clampByte(clamp01(field[i]) * 255);
    const p = i * 4;
    dst[p] = v;
    dst[p + 1] = v;
    dst[p + 2] = v;
    dst[p + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
}

function fillFlatNormal(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = 'rgb(128, 128, 255)';
  ctx.fillRect(0, 0, w, h);
}

function fillUniformRoughness(ctx: CanvasRenderingContext2D, w: number, h: number, roughness: number) {
  const v = clampByte(clamp01(roughness) * 255);
  ctx.fillStyle = `rgb(${v}, ${v}, ${v})`;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Generates high-resolution (1024x1024) Decospan Par-ky Pro Natural Oak PBR texture set:
 * - `map` (sRGB color) + `normalMap` (512x512 Sobel wood grain & beveled plank grooves)
 *   + `roughnessMap` (512x512 satin oiled fibers 0.38..0.48, matte pores 0.62..0.74, matte bevel seams 0.86)
 * Instant warm-oak canvas fill on frame 0 (zero synchronous CPU freeze), upgraded as soon as
 * `public/textures/parquet-natural-oak.webp` decodes.
 */
export function createParquetTexture(onLoaded?: () => void): PbrTextureSet {
  if (cachedParquet) {
    if (!cachedParquet.ready && onLoaded) {
      cachedParquet.listeners.add(onLoaded);
    }
    return cachedParquet.set;
  }

  const W = 1024;
  const H = 1024;
  const PW = 256;
  const PH = 256;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = W;
  colorCanvas.height = H;
  const colorCtx = colorCanvas.getContext('2d')!;

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = PW;
  normalCanvas.height = PH;
  const normalCtx = normalCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = PW;
  roughCanvas.height = PH;
  const roughCtx = roughCanvas.getContext('2d')!;

  // Instant clean warm honey-oak placeholder before image decodes (< 1 ms)
  const fallbackTones = ['#C99E67', '#C2955E', '#D1A871', '#BC8E57'];
  for (let r = 0; r < 8; r++) {
    colorCtx.fillStyle = fallbackTones[r % fallbackTones.length];
    colorCtx.fillRect(0, r * 128, W, 128);
  }
  colorCtx.strokeStyle = 'rgba(110, 78, 42, 0.32)';
  colorCtx.lineWidth = 1.5;
  for (let r = 0; r < 8; r++) {
    colorCtx.beginPath();
    colorCtx.moveTo(0, r * 128);
    colorCtx.lineTo(W, r * 128);
    colorCtx.stroke();
  }
  fillFlatNormal(normalCtx, PW, PH);
  fillUniformRoughness(roughCtx, PW, PH, 0.54);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  // 1 texture repeat = 1.90 m along planks x 1.52 m across planks (8 planks of 19.0 cm)
  map.repeat.set(1 / 1.9, 1 / 1.52);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(1 / 1.9, 1 / 1.52);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1 / 1.9, 1 / 1.52);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;

  const entry: CachedAsyncPbr = {
    set: { map, normalMap, roughnessMap },
    ready: false,
    listeners: new Set(onLoaded ? [onLoaded] : []),
  };
  cachedParquet = entry;

  void loadSharedImage(`${import.meta.env.BASE_URL}textures/parquet-natural-oak.webp`)
    .then((photoImg) => {

      colorCtx.save();
      colorCtx.clearRect(0, 0, W, H);

      const drawRotatedTile = (
        destX: number,
        destY: number,
        destW: number,
        destH: number,
        flipX: boolean,
      ) => {
        colorCtx.save();
        colorCtx.translate(destX + destW / 2, destY + destH / 2);
        if (flipX) colorCtx.scale(-1, 1);
        colorCtx.rotate(Math.PI / 2);
        colorCtx.drawImage(photoImg, -destH / 2, -destW / 2, destH, destW);
        colorCtx.restore();
      };

      // Top 4 rows (y = 0..512 -> 76 cm): left tile + horizontally mirrored right tile
      drawRotatedTile(0, 0, 512, 512, false);
      drawRotatedTile(512, 0, 512, 512, true);
      // Bottom 4 rows (y = 512..1024 -> 76 cm): staggered by 256 px for natural alternating joints
      drawRotatedTile(-256, 512, 512, 512, true);
      drawRotatedTile(256, 512, 512, 512, false);
      drawRotatedTile(768, 512, 512, 512, true);

      // Subtle micro-bevel plank seam lines every 128 px (19 cm)
      colorCtx.strokeStyle = 'rgba(110, 78, 42, 0.35)';
      colorCtx.lineWidth = 1.5;
      for (let r = 0; r < 8; r++) {
        const ry = r * 128;
        colorCtx.beginPath();
        colorCtx.moveTo(0, ry);
        colorCtx.lineTo(W, ry);
        colorCtx.stroke();
      }
      colorCtx.restore();

      // Downsample color canvas to 512x512 to derive crisp PBR normal & roughness maps
      const sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = PW;
      sampleCanvas.height = PH;
      const sampleCtx = sampleCanvas.getContext('2d')!;
      sampleCtx.drawImage(colorCanvas, 0, 0, PW, PH);
      const src = sampleCtx.getImageData(0, 0, PW, PH).data;

      const heightField = new Float32Array(PW * PH);
      const roughField = new Float32Array(PW * PH);
      const plankH = PH / 8; // 64 px per 19 cm plank

      for (let y = 0; y < PH; y++) {
        const yInPlank = y % plankH;
        const distToHorizSeam = Math.min(yInPlank, plankH - yInPlank);
        const plankRow = Math.floor(y / plankH);
        const buttX = plankRow < 4 ? PW * 0.5 : PW * 0.25;
        const buttX2 = plankRow < 4 ? 0 : PW * 0.75;

        // Subtle plank-to-plank satin sheen variation
        const plankSheenOffset = ((plankRow * 37) % 7 - 3) * 0.012;

        for (let x = 0; x < PW; x++) {
          const idx = y * PW + x;
          const p = idx * 4;
          const lum = (src[p] * 0.3 + src[p + 1] * 0.59 + src[p + 2] * 0.11) / 255;

          // Natural matte brushed oak parquet (~0.62..0.74, soft diffused window sheen, no mirror glare)
          const grainNorm = clamp01((lum - 0.36) / 0.42);
          let hVal = 0.62 + grainNorm * 0.24;
          let rVal = 0.74 - grainNorm * 0.12 + plankSheenOffset * 0.5;

          // Physical V-bevel groove along horizontal plank joints
          if (distToHorizSeam < 1.1) {
            const bevel = distToHorizSeam / 1.1;
            hVal *= 0.4 + 0.6 * bevel;
            rVal = Math.max(rVal, 0.86 - bevel * 0.08);
          }

          // Subtle staggered plank butt-end joints
          const distButt = Math.min(
            Math.abs(x - buttX),
            Math.abs(x - buttX2),
            PW - Math.abs(x - buttX2),
          );
          if (distButt < 0.8) {
            const bT = distButt / 0.8;
            hVal *= 0.58 + 0.42 * bT;
            rVal = Math.max(rVal, 0.84 - bT * 0.06);
          }

          heightField[idx] = clamp01(hVal);
          roughField[idx] = clamp01(rVal);
        }
      }

      writeSobelNormalCanvas(heightField, PW, PH, 2.4, normalCtx);
      writeGrayscaleCanvas(roughField, PW, PH, roughCtx);

      map.needsUpdate = true;
      normalMap.needsUpdate = true;
      roughnessMap.needsUpdate = true;
      entry.ready = true;
      entry.listeners.forEach((cb) => cb());
      entry.listeners.clear();
    })
    .catch(() => {
      // Keep warm-oak fallback if image fails to load
    });

  return entry.set;
}

/**
 * Generates realistic Tuscania Eterea Avorio porcelain stoneware PBR texture set:
 * - Hallway floor: 610 x 610 mm squares (0.61 x 0.61 m)
 * - Bathroom floor: 600 x 600 mm squares (0.60 x 0.60 m)
 * - Bathroom walls: 600 x 1200 mm VERTICAL slabs (0.60 m wide x 1.20 m tall)
 * Shares one decoded `eterea-avorio.webp` image across all 3 variants + Sobel recessed-grout
 * `normalMap` and mineral-vs-grout `roughnessMap` (tile face 0.32..0.44, matte grout 0.92).
 */
export function createStoneTileTexture(
  tileHex: string,
  _groutHex: string,
  tileWidthM: number,
  tileHeightM: number,
  variant: 'hallway' | 'bath-floor' | 'bath-wall',
  onLoaded?: () => void,
): PbrTextureSet {
  const cacheKey = `${variant}:${tileHex}:${tileWidthM.toFixed(3)}x${tileHeightM.toFixed(3)}`;
  const existing = cachedStoneTiles.get(cacheKey);
  if (existing) {
    if (!existing.ready && onLoaded) {
      existing.listeners.add(onLoaded);
    }
    return existing.set;
  }

  const W = 1024;
  const H = variant === 'bath-wall' ? 2048 : 1024;
  const PW = 256;
  const PH = variant === 'bath-wall' ? 512 : 256;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = W;
  colorCanvas.height = H;
  const colorCtx = colorCanvas.getContext('2d')!;

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = PW;
  normalCanvas.height = PH;
  const normalCtx = normalCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = PW;
  roughCanvas.height = PH;
  const roughCtx = roughCanvas.getContext('2d')!;

  const tilesX = 2;
  const tilesY = 2;
  const tilePxW = W / tilesX;
  const tilePxH = H / tilesY;

  colorCtx.fillStyle = tileHex;
  colorCtx.fillRect(0, 0, W, H);
  fillFlatNormal(normalCtx, PW, PH);
  fillUniformRoughness(roughCtx, PW, PH, 0.4);

  const drawDelicateWhiteGrout = (ctx: CanvasRenderingContext2D) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 248, 243, 0.85)';
    ctx.lineWidth = 2.4;
    for (let tx = 0; tx < tilesX; tx++) {
      const x = tx * tilePxW;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let ty = 0; ty < tilesY; ty++) {
      const y = ty * tilePxH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();
  };

  drawDelicateWhiteGrout(colorCtx);

  const repeatW = tileWidthM * tilesX;
  const repeatH = tileHeightM * tilesY;

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1 / repeatW, 1 / repeatH);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(1 / repeatW, 1 / repeatH);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1 / repeatW, 1 / repeatH);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;

  const entry: CachedAsyncPbr = {
    set: { map, normalMap, roughnessMap },
    ready: false,
    listeners: new Set(onLoaded ? [onLoaded] : []),
  };
  cachedStoneTiles.set(cacheKey, entry);

  void loadSharedImage(`${import.meta.env.BASE_URL}textures/eterea-avorio.webp`)
    .then((photoImg) => {

      colorCtx.clearRect(0, 0, W, H);

      const drawOrientedSquare = (
        targetCtx: CanvasRenderingContext2D,
        dx: number,
        dy: number,
        size: number,
        rotQuadrants: number,
        flipX: boolean,
      ) => {
        targetCtx.save();
        targetCtx.translate(dx + size / 2, dy + size / 2);
        if (flipX) targetCtx.scale(-1, 1);
        targetCtx.rotate((rotQuadrants * Math.PI) / 2);
        targetCtx.drawImage(photoImg, -size / 2, -size / 2, size, size);
        targetCtx.restore();
      };

      if (variant !== 'bath-wall') {
        drawOrientedSquare(colorCtx, 0, 0, 512, 0, false);
        drawOrientedSquare(colorCtx, 512, 0, 512, 1, true);
        drawOrientedSquare(colorCtx, 0, 512, 512, 2, true);
        drawOrientedSquare(colorCtx, 512, 512, 512, 3, false);
      } else {
        const configs = [
          { x: 0, y: 0, r1: 0, r2: 2, flip: false },
          { x: 512, y: 0, r1: 1, r2: 3, flip: true },
          { x: 0, y: 1024, r1: 3, r2: 1, flip: true },
          { x: 512, y: 1024, r1: 2, r2: 0, flip: false },
        ];
        for (const cfg of configs) {
          drawOrientedSquare(colorCtx, cfg.x, cfg.y, 512, cfg.r1, cfg.flip);
          drawOrientedSquare(colorCtx, cfg.x, cfg.y + 512, 512, cfg.r2, !cfg.flip);
        }
      }

      drawDelicateWhiteGrout(colorCtx);

      // Derive half-res Sobel normal map (recessed grout + subtle honed stone relief) & roughness map
      const sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = PW;
      sampleCanvas.height = PH;
      const sampleCtx = sampleCanvas.getContext('2d')!;
      sampleCtx.drawImage(colorCanvas, 0, 0, PW, PH);
      const src = sampleCtx.getImageData(0, 0, PW, PH).data;

      const heightField = new Float32Array(PW * PH);
      const roughField = new Float32Array(PW * PH);
      const halfTileW = PW / tilesX;
      const halfTileH = PH / tilesY;
      // Floor: R10 matte natural limestone (~0.58..0.68); Wall: soft satin stoneware (~0.48..0.56)
      const baseTileRough = variant === 'bath-wall' ? 0.52 : 0.63;

      for (let y = 0; y < PH; y++) {
        const yInTile = y % halfTileH;
        const distY = Math.min(yInTile, halfTileH - yInTile);

        for (let x = 0; x < PW; x++) {
          const xInTile = x % halfTileW;
          const distX = Math.min(xInTile, halfTileW - xInTile);
          const distGrout = Math.min(distX, distY);

          const idx = y * PW + x;
          const p = idx * 4;
          const lum = (src[p] * 0.3 + src[p + 1] * 0.59 + src[p + 2] * 0.11) / 255;

          // Subtle honed Tuscania limestone micro-relief & natural matte finish
          const stoneNorm = clamp01((lum - 0.65) / 0.28);
          let hVal = 0.85 + stoneNorm * 0.09;
          let rVal = baseTileRough + 0.05 - stoneNorm * 0.09;

          // Physically recessed matte grout channel scaled for 256-wide PBR map
          if (distGrout < 1.4) {
            const t = clamp01((distGrout - 0.5) / 0.9);
            hVal = 0.24 + (hVal - 0.24) * t;
            rVal = 0.86 - (0.86 - rVal) * t;
          }

          heightField[idx] = clamp01(hVal);
          roughField[idx] = clamp01(rVal);
        }
      }

      writeSobelNormalCanvas(heightField, PW, PH, 2.1, normalCtx);
      writeGrayscaleCanvas(roughField, PW, PH, roughCtx);

      map.needsUpdate = true;
      normalMap.needsUpdate = true;
      roughnessMap.needsUpdate = true;
      entry.ready = true;
      entry.listeners.forEach((cb) => cb());
      entry.listeners.clear();
    })
    .catch(() => {
      // Keep warm ivory fallback if image fails to load
    });

  return entry.set;
}

/**
 * Generates a 512x512 seamless PBR texture set (`map` + Sobel `normalMap` + `roughnessMap`)
 * for IKEA RUNNEN 605.184.86 outdoor acacia floor decking (`30x30 cm` click tiles):
 * - Covers `2x2` tiles (`60x60 cm` world repeat) = 16 alternating `15x15 cm` basketweave quadrants
 *   (48 unique solid-acacia slats) to eliminate visible repetition across the 1.5x3.5 m balcony.
 * - Each `15x15 cm` quadrant has 3 wide beveled acacia slats (~4.6 cm wide) over dark drainage
 *   gaps showing the charcoal polypropylene interlocking base grid.
 */
export function createBalconyDeckTexture(): PbrTextureSet {
  if (cachedBalconyDeck) return cachedBalconyDeck;
  const S = 512;
  const QUADS = 4; // 4x4 quadrants across 60x60 cm (= 2x2 tiles of 30x30 cm)
  const QUAD_PX = S / QUADS; // 128 px per 15x15 cm quadrant
  const SLATS_PER_QUAD = 3; // Official IKEA RUNNEN 605.184.86: 3 wide slats per 15x15 cm sub-square
  const SLAT_PITCH = QUAD_PX / SLATS_PER_QUAD; // 42.667 px (~5.0 cm pitch)

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = S;
  colorCanvas.height = S;
  const colorCtx = colorCanvas.getContext('2d')!;

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = S;
  normalCanvas.height = S;
  const normalCtx = normalCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = S;
  roughCanvas.height = S;
  const roughCtx = roughCanvas.getContext('2d')!;

  const colorImg = colorCtx.createImageData(S, S);
  const cDst = colorImg.data;
  const heightField = new Float32Array(S * S);
  const roughField = new Float32Array(S * S);

  // Authentic stained acacia palette sampled from official IKEA RUNNEN 605.184.86 photography
  const acaciaTones: ReadonlyArray<readonly [number, number, number]> = [
    [146, 102, 60], // warm medium acacia
    [164, 118, 69], // golden honey acacia
    [130, 90, 53],  // deeper toasted acacia
    [154, 109, 64], // balanced walnut-acacia
    [173, 127, 74], // sunlit amber-acacia highlight slat
    [138, 96, 56],  // rich reddish-brown acacia
    [159, 113, 66], // warm caramel acacia
    [124, 85, 49],  // dark heartwood acacia
  ];

  for (let y = 0; y < S; y++) {
    const qy = Math.floor(y / QUAD_PX);
    const ly = y - qy * QUAD_PX;

    for (let x = 0; x < S; x++) {
      const qx = Math.floor(x / QUAD_PX);
      const lx = x - qx * QUAD_PX;
      const idx = y * S + x;

      // Basketweave alternation: even quadrants run horizontal (along X), odd run vertical (along Y)
      const isHorizontal = (qx + qy) % 2 === 0;
      const alongPx = isHorizontal ? lx : ly;
      const acrossPx = isHorizontal ? ly : lx;

      const slatIdx = Math.min(SLATS_PER_QUAD - 1, Math.floor(acrossPx / SLAT_PITCH));
      const acrossInSlat = acrossPx - slatIdx * SLAT_PITCH;

      // Exact gap dimensions (512 px = 60 cm => 1 px ≈ 1.17 mm):
      // - 3.5 mm drainage gap between slats (~1.6 px half-gap on each side)
      // - 4.0 mm drainage gap at quadrant/tile boundaries (~2.0 px inset on ends)
      const sideGap = 1.8;
      const endGap = 2.0;
      const bevelW = 2.6;

      const distSide = Math.min(acrossInSlat, SLAT_PITCH - acrossInSlat);
      const distEnd = Math.min(alongPx, QUAD_PX - alongPx);
      const insideSide = distSide - sideGap;
      const insideEnd = distEnd - endGap;
      const minEdge = Math.min(insideSide, insideEnd);

      let r: number;
      let g: number;
      let b: number;
      let hVal: number;
      let rVal: number;

      if (minEdge <= 0) {
        // Dark polypropylene click-grid base visible through drainage channels
        const ribGrid = (x % 8 < 2 || y % 8 < 2) ? 1 : 0;
        const baseGrey = ribGrid ? 38 : 26;
        r = baseGrey;
        g = baseGrey;
        b = baseGrey + 2;
        hVal = ribGrid ? 0.14 : 0.06;
        rVal = 0.94;
      } else {
        // Deterministic per-slat seed across all 48 slats
        const slatId = (qy * QUADS + qx) * SLATS_PER_QUAD + slatIdx;
        const seedHash = hash2D(slatId, qx * 4 + qy, 48, 16, 193);
        const toneIdx = Math.floor(seedHash * acaciaTones.length) % acaciaTones.length;
        const [baseR, baseG, baseB] = acaciaTones[toneIdx];

        // Subtle per-slat micro-shift so even slats sharing a palette entry feel distinct
        const slatShift = (hash2D(slatId, 11, 48, 16, 71) - 0.5) * 14;

        // Directional acacia grain strictly along slat length
        const uAlong = alongPx / QUAD_PX;
        const vAcross = acrossInSlat / SLAT_PITCH;
        const seedOffset = slatId * 17;

        const coarseGrain = tileValueNoise(uAlong, vAcross, 3, 14, 31 + seedOffset);
        const fineFibers = tileValueNoise(uAlong, vAcross, 6, 42, 83 + seedOffset);
        const cathedral = Math.sin(
          (vAcross * 11.5 + (coarseGrain - 0.5) * 3.8 + seedHash * 6.28),
        );
        const poreStreaks = tileValueNoise(uAlong, vAcross, 16, 64, 139 + seedOffset);

        // Warm natural longitudinal wood shading & delicate end-grain darkening near cut ends
        const grainDelta =
          (coarseGrain - 0.5) * 20 +
          (fineFibers - 0.5) * 12 +
          cathedral * 5.5 +
          (poreStreaks - 0.5) * 8;
        const endDarken = distEnd < 10 ? (1 - clamp01((distEnd - endGap) / 8)) * -10 : 0;

        // Smooth chamfered bevel at all 4 slat edges catches natural sun highlights
        const bevelFactor = clamp01(minEdge / bevelW);
        const bevelDarken = (1 - bevelFactor) * -22;

        r = baseR + slatShift + grainDelta * 1.05 + endDarken + bevelDarken;
        g = baseG + slatShift * 0.78 + grainDelta * 0.8 + endDarken * 0.85 + bevelDarken * 0.88;
        b = baseB + slatShift * 0.52 + grainDelta * 0.5 + endDarken * 0.7 + bevelDarken * 0.72;

        // Crisp bevel height profile + subtle wood fiber micro-relief
        const smoothBevel = bevelFactor * bevelFactor * (3 - 2 * bevelFactor);
        hVal = 0.28 + smoothBevel * 0.6 + (fineFibers - 0.5) * 0.045 + (poreStreaks - 0.5) * 0.03;

        // Satin-matte outdoor acrylic-stained acacia wood (0.56..0.70)
        rVal = 0.62 + (0.5 - fineFibers) * 0.06 + (0.5 - poreStreaks) * 0.05 + (1 - bevelFactor) * 0.08;
      }

      const p = idx * 4;
      cDst[p] = clampByte(r);
      cDst[p + 1] = clampByte(g);
      cDst[p + 2] = clampByte(b);
      cDst[p + 3] = 255;

      heightField[idx] = clamp01(hVal);
      roughField[idx] = clamp01(rVal);
    }
  }

  colorCtx.putImageData(colorImg, 0, 0);
  writeSobelNormalCanvas(heightField, S, S, 3.2, normalCtx);
  writeGrayscaleCanvas(roughField, S, S, roughCtx);

  // 1 texture repeat = 0.60 x 0.60 m (exact 2x2 tiles of 30x30 cm IKEA RUNNEN 605.184.86)
  const repeatScale = 1 / 0.6;

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatScale, repeatScale);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeatScale, repeatScale);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatScale, repeatScale);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;

  cachedBalconyDeck = { map, normalMap, roughnessMap };
  return cachedBalconyDeck;
}

/**
 * Generates a subtle seamless tileable 256x256 eggshell paint-roller plaster micro-texture
 * (`normalMap` + `roughnessMap` in 0.80..0.91) for interior drywall & ceilings (`NCS S 1002-Y`),
 * eliminating flat plastic CGI walls under raking window sunlight.
 */
export function createPlasterMicroTextures(): SurfaceMicroPbrSet {
  if (cachedPlasterMicro) return cachedPlasterMicro;
  const S = 256;
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = S;
  normalCanvas.height = S;
  const normalCtx = normalCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = S;
  roughCanvas.height = S;
  const roughCtx = roughCanvas.getContext('2d')!;

  const heightField = new Float32Array(S * S);
  const roughField = new Float32Array(S * S);

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = y * S + x;

      // Ultra-fine smooth Scandinavian roller-painted drywall finish (no lumpy broad stucco)
      const mid = tileValueNoise(u, v, 44, 44, 29);
      const fine = tileValueNoise(u, v, 112, 112, 71);

      const combined = mid * 0.45 + fine * 0.55;
      heightField[idx] = clamp01(combined);
      // Ultra-smooth matte architectural paint roughness 0.84..0.87
      roughField[idx] = clamp01(0.84 + (1 - combined) * 0.03);
    }
  }

  writeSobelNormalCanvas(heightField, S, S, 0.45, normalCtx);
  writeGrayscaleCanvas(roughField, S, S, roughCtx);

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  // 1 UV repeat = 0.65 m x 0.65 m in world meters (crisp micro-stipple without visible tiling)
  normalMap.repeat.set(1 / 0.65, 1 / 0.65);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1 / 0.65, 1 / 0.65);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;

  cachedPlasterMicro = { normalMap, roughnessMap };
  return cachedPlasterMicro;
}

/**
 * Generates a cached 512x256 equirectangular architectural studio reflection map dedicated
 * to polished chrome & brushed stainless fixtures (Grohe, Zehnder, hinges, door handles).
 * Decouples interior metal reflections from exterior sunset skyboxes and provides crisp
 * white softbox highlights + deep graphite horizon contrast for authentic European chrome.
 */
export function createChromeStudioEnvMap(): THREE.CanvasTexture {
  if (cachedChromeEnvMap) return cachedChromeEnvMap;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Smooth high-contrast studio vertical gradient (white ceiling -> graphite horizon -> neutral stone floor)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0.0, '#FFFFFF');
  bgGrad.addColorStop(0.16, '#F4F6F9');
  bgGrad.addColorStop(0.34, '#E5E7EB');
  bgGrad.addColorStop(0.45, '#59606B');
  bgGrad.addColorStop(0.51, '#262B32');
  bgGrad.addColorStop(0.57, '#464C56');
  bgGrad.addColorStop(0.68, '#B8B7B4');
  bgGrad.addColorStop(0.84, '#CFCBC4');
  bgGrad.addColorStop(1.0, '#96938D');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical neutral reflection panels (mirror / tiled walls breaking up the horizon band)
  const verticalPanels = [
    { cx: W * 0.18, w: W * 0.14, y: H * 0.24, h: H * 0.42, alpha: 0.72 },
    { cx: W * 0.52, w: W * 0.12, y: H * 0.26, h: H * 0.38, alpha: 0.58 },
    { cx: W * 0.82, w: W * 0.14, y: H * 0.24, h: H * 0.42, alpha: 0.68 },
  ];
  for (const p of verticalPanels) {
    const pGrad = ctx.createLinearGradient(p.cx - p.w / 2, 0, p.cx + p.w / 2, 0);
    pGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
    pGrad.addColorStop(0.22, `rgba(248, 250, 252, ${p.alpha})`);
    pGrad.addColorStop(0.78, `rgba(248, 250, 252, ${p.alpha})`);
    pGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = pGrad;
    ctx.fillRect(p.cx - p.w / 2, p.y, p.w, p.h);
  }

  // 4 crisp overhead LED ceiling softbox highlights spaced evenly around 360°
  const softboxes = [W * 0.12, W * 0.37, W * 0.62, W * 0.87];
  for (const sx of softboxes) {
    const rGrad = ctx.createRadialGradient(sx, H * 0.17, 4, sx, H * 0.17, 44);
    rGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    rGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.82)');
    rGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = rGrad;
    ctx.fillRect(sx - 44, H * 0.17 - 32, 88, 64);
  }

  // Thin crisp dark specular accent line right above horizon for razor-sharp chrome gleam
  ctx.fillStyle = 'rgba(20, 24, 30, 0.55)';
  ctx.fillRect(0, H * 0.485, W, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  cachedChromeEnvMap = tex;
  return tex;
}

/**
 * Generates a cached seamless PBR texture set (map + Sobel normalMap + matte roughnessMap)
 * for a heavy-duty ribbed charcoal-melange entrance doormat (ribs running along U / world X,
 * 24 ribs per 0.264 m tile = ~1.10 cm rib pitch, salt-and-pepper looped pile texture).
 */
export function createRibbedEntryMatTextures(): PbrTextureSet {
  if (cachedEntryMat) return cachedEntryMat;

  const W = 512;
  const H = 512;
  const PW = 256;
  const PH = 256;
  const ribCount = 24; // 24 ribs across 0.264 m -> 1.10 cm rib pitch
  const tileWorldM = 0.264;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = W;
  colorCanvas.height = H;
  const colorCtx = colorCanvas.getContext('2d')!;
  const colorImg = colorCtx.createImageData(W, H);
  const cData = colorImg.data;

  for (let y = 0; y < H; y++) {
    const ribPhase = ((y / H) * ribCount) % 1;
    const inValley = ribPhase < 0.22;
    const crownT = inValley ? 0 : Math.sin(((ribPhase - 0.22) / 0.78) * Math.PI);
    const ribProfile = Math.pow(crownT, 0.65);

    for (let x = 0; x < W; x++) {
      const tuftCellX = Math.floor(x / 2);
      const tuftCellY = Math.floor(y / 2);
      const nFine = hash2D(x, y, W, H, 13);
      const nTuft = hash2D(tuftCellX, tuftCellY, W / 2, H / 2, 47);
      const nStreak = hash2D(Math.floor(x / 4), tuftCellY, W / 4, H / 2, 113);

      // Base dark charcoal in valleys vs ribbed crown
      let lum = 18 + ribProfile * 34;

      // Salt-and-pepper silver-grey melange loop highlights concentrated on rib crowns
      if (!inValley) {
        if (nFine > 0.76 && nTuft > 0.35) {
          lum += (28 + nFine * 52) * (0.45 + 0.55 * ribProfile);
        } else if (nTuft > 0.62) {
          lum += (14 + nStreak * 20) * ribProfile;
        } else if (nFine < 0.24) {
          lum -= 10 * ribProfile;
        }
      } else {
        lum += (nFine - 0.5) * 10;
      }

      const v = clampByte(Math.round(lum));
      const idx = (y * W + x) * 4;
      // Cool neutral charcoal graphite tint
      cData[idx] = v;
      cData[idx + 1] = clampByte(v + 1);
      cData[idx + 2] = clampByte(v + 3);
      cData[idx + 3] = 255;
    }
  }
  colorCtx.putImageData(colorImg, 0, 0);

  // Build 256x256 height field -> Sobel normalMap + ultra-matte textile roughnessMap (0.88..0.97)
  const heightField = new Float32Array(PW * PH);
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = PW;
  roughCanvas.height = PH;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(PW, PH);
  const rData = roughImg.data;

  for (let y = 0; y < PH; y++) {
    const ribPhase = ((y / PH) * ribCount) % 1;
    const inValley = ribPhase < 0.22;
    const crownT = inValley ? 0 : Math.sin(((ribPhase - 0.22) / 0.78) * Math.PI);
    const ribProfile = Math.pow(crownT, 0.65);

    for (let x = 0; x < PW; x++) {
      const nLoop = hash2D(x, y, PW, PH, 89);
      heightField[y * PW + x] = clamp01(ribProfile * 0.8 + nLoop * 0.2);

      const rough = clampByte(Math.round((0.97 - ribProfile * 0.06 - nLoop * 0.03) * 255));
      const idx = (y * PW + x) * 4;
      rData[idx] = rough;
      rData[idx + 1] = rough;
      rData[idx + 2] = rough;
      rData[idx + 3] = 255;
    }
  }
  roughCtx.putImageData(roughImg, 0, 0);

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = PW;
  normalCanvas.height = PH;
  const normalCtx = normalCanvas.getContext('2d')!;
  writeSobelNormalCanvas(heightField, PW, PH, 2.8, normalCtx);

  const rep = 1 / tileWorldM;
  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(rep, rep);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(rep, rep);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 4;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(rep, rep);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  cachedEntryMat = { map, normalMap, roughnessMap };
  return cachedEntryMat;
}
