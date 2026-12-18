import React, { useEffect, useMemo } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';

interface CachedRugPbr {
  map: THREE.Texture;
  normalMap: THREE.CanvasTexture;
}

let cachedRugPbr: CachedRugPbr | null = null;
const rugLoadListeners = new Set<() => void>();
let cachedShagAlphaMap: THREE.CanvasTexture | null = null;

function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Loads the real seamless dark-blue VOLLERSLEV shag pile photograph (`public/textures/vollerslev-navy.webp`)
 * and computes a deep tangent-space Sobel normal map once (module-cached for instant 2D<->3D toggles).
 */
function getVollerslevRugPbr(onLoaded?: () => void): CachedRugPbr {
  if (onLoaded) rugLoadListeners.add(onLoaded);
  if (cachedRugPbr) return cachedRugPbr;

  const N = 256;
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

  const url = `${import.meta.env.BASE_URL}textures/vollerslev-navy.webp`;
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
      const strength = 3.8;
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
    rugLoadListeners.forEach((cb) => cb());
  });

  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  cachedRugPbr = { map, normalMap };
  return cachedRugPbr;
}

/**
 * Generates a tileable 256x256 organic height/density alpha map of tangled VOLLERSLEV yarn tufts
 * (varied thick & fine loops) for realistic multi-layer 3D shell-fur rendering.
 */
function getShagShellAlphaMap(): THREE.CanvasTexture {
  if (cachedShagAlphaMap) return cachedShagAlphaMap;

  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, S, S);

  // Paint ~1,800 varied tangled yarn strands & tufted loop tips wrapped seamlessly across edges
  const tuftCount = 1850;
  for (let i = 0; i < tuftCount; i++) {
    const cx = hash2(i, 1, 31) * S;
    const cy = hash2(i, 2, 67) * S;
    const angle = hash2(i, 3, 109) * Math.PI * 2;
    const len = 4.5 + hash2(i, 4, 157) * 9.5;
    const thick = 1.6 + hash2(i, 5, 211) * 3.0;
    const heightVal = Math.round(95 + hash2(i, 6, 263) * 160);
    const col = `rgb(${heightVal},${heightVal},${heightVal})`;

    const dx = Math.cos(angle) * len;
    const dy = Math.sin(angle) * len;
    const bendX = -Math.sin(angle) * (hash2(i, 7, 317) - 0.5) * 6;
    const bendY = Math.cos(angle) * (hash2(i, 8, 373) - 0.5) * 6;

    ctx.strokeStyle = col;
    ctx.lineWidth = thick;
    ctx.lineCap = 'round';

    // Wrap across all 9 periodic neighbor offsets for 100% seamless tiling
    for (let ox = -S; ox <= S; ox += S) {
      for (let oy = -S; oy <= S; oy += S) {
        const sx = cx + ox;
        const sy = cy + oy;
        if (sx < -16 || sx > S + 16 || sy < -16 || sy > S + 16) continue;
        ctx.beginPath();
        ctx.moveTo(sx - dx * 0.5, sy - dy * 0.5);
        ctx.quadraticCurveTo(sx + bendX, sy + bendY, sx + dx * 0.5, sy + dy * 0.5);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  cachedShagAlphaMap = tex;
  return tex;
}

/**
 * Builds an organically feathered rounded-rectangle shape for the plush VOLLERSLEV rug
 * so its edges read like soft shaggy yarn fringes rather than a razor-sharp rigid slab.
 */
function buildOrganicRugShape(w: number, d: number, jitterAmp: number, seed: number): THREE.Shape {
  const hw = w / 2;
  const hd = d / 2;
  const cornerR = 0.024;
  const pts: THREE.Vector2[] = [];

  const pushJittered = (x: number, y: number, nx: number, ny: number, idx: number) => {
    const j = (hash2(idx, seed, 419) - 0.5) * 2 * jitterAmp;
    pts.push(new THREE.Vector2(x + nx * j, y + ny * j));
  };

  let idx = 0;
  const segX = 44;
  const segY = 30;
  const segC = 5;

  // Bottom edge (-hw+r -> +hw-r, y = -hd)
  for (let i = 0; i <= segX; i++) {
    const t = i / segX;
    pushJittered(-hw + cornerR + (w - 2 * cornerR) * t, -hd, 0, -1, idx++);
  }
  // Bottom-right corner
  for (let i = 1; i < segC; i++) {
    const a = -Math.PI / 2 + (Math.PI / 2) * (i / segC);
    pushJittered(hw - cornerR + Math.cos(a) * cornerR, -hd + cornerR + Math.sin(a) * cornerR, Math.cos(a), Math.sin(a), idx++);
  }
  // Right edge (+hw, -hd+r -> +hd-r)
  for (let i = 0; i <= segY; i++) {
    const t = i / segY;
    pushJittered(hw, -hd + cornerR + (d - 2 * cornerR) * t, 1, 0, idx++);
  }
  // Top-right corner
  for (let i = 1; i < segC; i++) {
    const a = (Math.PI / 2) * (i / segC);
    pushJittered(hw - cornerR + Math.cos(a) * cornerR, hd - cornerR + Math.sin(a) * cornerR, Math.cos(a), Math.sin(a), idx++);
  }
  // Top edge (+hw-r -> -hw+r, y = +hd)
  for (let i = 0; i <= segX; i++) {
    const t = i / segX;
    pushJittered(hw - cornerR - (w - 2 * cornerR) * t, hd, 0, 1, idx++);
  }
  // Top-left corner
  for (let i = 1; i < segC; i++) {
    const a = Math.PI / 2 + (Math.PI / 2) * (i / segC);
    pushJittered(-hw + cornerR + Math.cos(a) * cornerR, hd - cornerR + Math.sin(a) * cornerR, Math.cos(a), Math.sin(a), idx++);
  }
  // Left edge (-hw, +hd-r -> -hd+r)
  for (let i = 0; i <= segY; i++) {
    const t = i / segY;
    pushJittered(-hw, hd - cornerR - (d - 2 * cornerR) * t, -1, 0, idx++);
  }
  // Bottom-left corner
  for (let i = 1; i < segC; i++) {
    const a = Math.PI + (Math.PI / 2) * (i / segC);
    pushJittered(-hw + cornerR + Math.cos(a) * cornerR, -hd + cornerR + Math.sin(a) * cornerR, Math.cos(a), Math.sin(a), idx++);
  }

  const shape = new THREE.Shape(pts);
  shape.closePath();
  return shape;
}

function applyWorldRugUVs(geo: THREE.BufferGeometry, tileSizeM: number, uOff = 0, vOff = 0): void {
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / tileSizeM + uOff, pos.getY(i) / tileSizeM + vOff);
  }
  uv.needsUpdate = true;
}

const SHELL_LAYERS: ReadonlyArray<{
  yOffset: number;
  alphaTest: number;
  tint: string;
  expand: number;
  uvShift: number;
}> = [
  { yOffset: 0.0155, alphaTest: 0.24, tint: '#94A2B8', expand: 0.008, uvShift: 0.03 },
  { yOffset: 0.0185, alphaTest: 0.40, tint: '#ACBACF', expand: 0.011, uvShift: 0.07 },
  { yOffset: 0.0215, alphaTest: 0.56, tint: '#C4D1E4', expand: 0.012, uvShift: 0.11 },
  { yOffset: 0.0245, alphaTest: 0.70, tint: '#DCE5F2', expand: 0.010, uvShift: 0.16 },
  { yOffset: 0.0272, alphaTest: 0.82, tint: '#F5F8FC', expand: 0.006, uvShift: 0.21 },
];

/**
 * Photorealistic 1:1 3D model of IKEA VOLLERSLEV Dark Blue high-pile shaggy rug (904.925.74, 195 x 133 x 2.8 cm):
 * - Real seamless shag photograph extracted from the user's own living room (`vollerslev-navy.webp`)
 * - Softly beveled organically-fringed base pile cushion (0..1.5 cm) over dark non-slip latex backing
 * - 5 stacked alpha-cutout 3D shell-fur pile layers (1.55..2.72 cm) with AO depth shading and
 *   fluffy irregular shag edges — looks plush in real-time WebGL and 4K WebGPU Path-Tracing
 */
export const VollerslevRug3D = React.memo(function VollerslevRug3D({
  w,
  d,
  isSelected,
  onSelect,
}: {
  w: number;
  d: number;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const { gl, invalidate } = useThree();

  const { backingGeo, baseGeo, shellGeos, backingMat, baseMat, shellMats } = useMemo(() => {
    const pbr = getVollerslevRugPbr();
    const alphaMap = getShagShellAlphaMap();
    const tileSizeM = 0.48; // 48 x 48 cm per 512x512 photo tile -> matches real VOLLERSLEV yarn scale 1:1

    // 1. Thin synthetic latex non-slip backing (inset slightly under plush edges)
    const backShape = buildOrganicRugShape(w - 0.016, d - 0.016, 0.001, 11);
    const bGeo = new THREE.ExtrudeGeometry(backShape, {
      depth: 0.0025,
      bevelEnabled: false,
    });
    bGeo.rotateX(-Math.PI / 2);

    // 2. Thick softly-beveled plush base pile cushion (y = 0.002..0.015 m) with organic shag edge
    const baseShape = buildOrganicRugShape(w - 0.006, d - 0.006, 0.0065, 29);
    const cushionGeo = new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.007,
      bevelEnabled: true,
      bevelThickness: 0.0045,
      bevelSize: 0.006,
      bevelSegments: 3,
    });
    applyWorldRugUVs(cushionGeo, tileSizeM, 0, 0);
    cushionGeo.rotateX(-Math.PI / 2);
    cushionGeo.computeVertexNormals();

    // 3. Five stacked 3D shell-fur layers with slightly staggered organic silhouettes & yarn tuft cutouts
    const sGeos = SHELL_LAYERS.map((layer, idx) => {
      const sShape = buildOrganicRugShape(w + layer.expand, d + layer.expand, 0.009, 53 + idx * 17);
      const geo = new THREE.ShapeGeometry(sShape);
      applyWorldRugUVs(geo, tileSizeM, layer.uvShift, layer.uvShift * 0.73);
      geo.rotateX(-Math.PI / 2);
      return geo;
    });

    const bMat = new THREE.MeshStandardMaterial({
      color: '#12151B',
      roughness: 0.94,
      metalness: 0.0,
    });

    const cMat = new THREE.MeshPhysicalMaterial({
      map: pbr.map,
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.95,
      metalness: 0.0,
      sheen: 0.58,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color('#5A7198'),
      envMapIntensity: 0.38,
    });

    const sMats = SHELL_LAYERS.map(
      (layer) =>
        new THREE.MeshStandardMaterial({
          color: layer.tint,
          map: pbr.map,
          normalMap: pbr.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          alphaMap,
          alphaTest: layer.alphaTest,
          roughness: 0.96,
          metalness: 0.0,
          side: THREE.DoubleSide,
          envMapIntensity: 0.32,
        }),
    );

    return {
      backingGeo: bGeo,
      baseGeo: cushionGeo,
      shellGeos: sGeos,
      backingMat: bMat,
      baseMat: cMat,
      shellMats: sMats,
    };
  }, [w, d]);

  useEffect(() => {
    const onLoaded = () => {
      baseMat.needsUpdate = true;
      shellMats.forEach((m) => {
        m.needsUpdate = true;
      });
      invalidate();
    };
    getVollerslevRugPbr(onLoaded);
    return () => {
      rugLoadListeners.delete(onLoaded);
    };
  }, [baseMat, shellMats, invalidate]);

  useEffect(() => {
    return () => {
      backingGeo.dispose();
      baseGeo.dispose();
      shellGeos.forEach((g) => g.dispose());
      backingMat.dispose();
      baseMat.dispose();
      shellMats.forEach((m) => m.dispose());
    };
  }, [backingGeo, baseGeo, shellGeos, backingMat, baseMat, shellMats]);

  useEffect(() => {
    baseMat.emissive.set(isSelected ? '#D97706' : '#000000');
    baseMat.emissiveIntensity = isSelected ? 0.16 : 0;
    invalidate();
  }, [baseMat, isSelected, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  return (
    <group onClick={onSelect}>
      {/* 1. Non-slip latex backing sitting flush on oak parquet */}
      <mesh position={[0, 0.0005, 0]} geometry={backingGeo} material={backingMat} receiveShadow />

      {/* 2. Softly-beveled thick plush shag base body (0.3..1.5 cm) */}
      <mesh
        position={[0, 0.0065, 0]}
        geometry={baseGeo}
        material={baseMat}
        castShadow
        receiveShadow
      />

      {/* 3. Five stacked 3D shell-fur layers giving genuine 2.8 cm high-pile shag silhouette */}
      {SHELL_LAYERS.map((layer, idx) => (
        <mesh
          key={`shag-shell-${idx}`}
          position={[0, layer.yOffset, 0]}
          geometry={shellGeos[idx]}
          material={shellMats[idx]}
          receiveShadow
        />
      ))}
    </group>
  );
});
