import React, { useEffect, useMemo } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';

let cachedPaintingMap: THREE.Texture | null = null;
let cachedImpastoNormal: THREE.CanvasTexture | null = null;
let cachedSideWrapTex: THREE.CanvasTexture | null = null;
const paintingListeners = new Set<() => void>();

/**
 * Derives a subtle tangent-space Sobel normal map from the seascape oil painting so
 * the ocean wave brushwork and woven linen tooth catch grazing window light softly
 * while keeping the cerulean sky and wispy clouds silky and smooth.
 */
function buildSeascapeNormalMap(img: CanvasImageSource, w: number, h: number): THREE.CanvasTexture {
  const Sx = 512;
  const Sy = 256;
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = Sx;
  srcCanvas.height = Sy;
  const sCtx = srcCanvas.getContext('2d')!;
  sCtx.drawImage(img, 0, 0, w, h, 0, 0, Sx, Sy);
  const src = sCtx.getImageData(0, 0, Sx, Sy).data;

  const height = new Float32Array(Sx * Sy);
  for (let i = 0; i < Sx * Sy; i++) {
    const p = i * 4;
    const x = i % Sx;
    const y = (i / Sx) | 0;
    const r = src[p] / 255;
    const g = src[p + 1] / 255;
    const b = src[p + 2] / 255;
    // Lower half (y > Sy * 0.5) has tactile oil ocean waves; upper half (sky) stays smoother
    const isOcean = y > Sy * 0.5;
    const isBrightSail = r > 0.6 && g > 0.6 && b > 0.6 && Math.abs(x - Sx * 0.5) < Sx * 0.08;
    const lum = b * 0.55 + g * 0.3 + r * 0.15;
    const brushRelief = isBrightSail ? 0.5 : isOcean ? lum * 0.85 : lum * 0.32;
    const canvasWeave = ((x & 1) === 0 ? 0.014 : -0.014) + ((y & 1) === 0 ? 0.014 : -0.014);
    height[i] = brushRelief + canvasWeave;
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Sx;
  outCanvas.height = Sy;
  const oCtx = outCanvas.getContext('2d')!;
  const outImg = oCtx.createImageData(Sx, Sy);
  const dst = outImg.data;
  const strength = 1.5;

  const sample = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(Sx - 1, x));
    const cy = Math.max(0, Math.min(Sy - 1, y));
    return height[cy * Sx + cx];
  };

  for (let y = 0; y < Sy; y++) {
    for (let x = 0; x < Sx; x++) {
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
      const p = (y * Sx + x) * 4;
      dst[p] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      dst[p + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst[p + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      dst[p + 3] = 255;
    }
  }
  oCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a vertical sky-to-horizon-to-deep-ocean gradient canvas texture for the
 * left & right gallery-wrapped stretcher sides (`+X / -X`) so the frameless canvas
 * edges match the seascape horizon seamlessly from every viewing angle.
 */
function getSideWrapTexture(): THREE.CanvasTexture {
  if (cachedSideWrapTex) return cachedSideWrapTex;

  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#16589E'); // upper cerulean sky
  grad.addColorStop(0.36, '#2E78BC'); // mid sky
  grad.addColorStop(0.495, '#68A4D2'); // airy horizon haze
  grad.addColorStop(0.508, '#13529B'); // ocean horizon line
  grad.addColorStop(0.76, '#0B3E82'); // mid ocean waves
  grad.addColorStop(1.0, '#072B63'); // deep foreground ocean
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  cachedSideWrapTex = tex;
  return tex;
}

function getPaintingTextures(onReady?: () => void): {
  map: THREE.Texture;
  normalMap: THREE.CanvasTexture | null;
} {
  if (onReady) paintingListeners.add(onReady);
  if (cachedPaintingMap) {
    return { map: cachedPaintingMap, normalMap: cachedImpastoNormal };
  }

  const url = `${import.meta.env.BASE_URL}textures/sofa-painting-seascape-slim.webp`;
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url, (loaded) => {
    loaded.needsUpdate = true;
    const img = loaded.image as { width?: number; height?: number } | undefined;
    if (img && img.width && img.height && !cachedImpastoNormal) {
      try {
        cachedImpastoNormal = buildSeascapeNormalMap(img as CanvasImageSource, img.width, img.height);
      } catch {
        cachedImpastoNormal = null;
      }
    }
    paintingListeners.forEach((cb) => cb());
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedPaintingMap = tex;
  return { map: tex, normalMap: cachedImpastoNormal };
}

/**
 * Frameless gallery-wrapped stretched oil seascape (`140 × 70 × 3.2 cm` on deep wooden
 * stretcher bar with subtle 4 mm recessed wall shadow gap): cerulean sky & deep ocean
 * waves with solitary white sailboat, matching sky-to-ocean wrapped canvas sides, and
 * subtle Sobel oil-brushstroke & linen normal relief.
 */
export const WallPainting3D = React.memo(function WallPainting3D({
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

  const { frontMat, sideWrapMat, topWrapMat, bottomWrapMat, backMat, stretcherMat } = useMemo(() => {
    const { map, normalMap } = getPaintingTextures();
    const sideWrapTex = getSideWrapTexture();

    return {
      // Satin oil-varnish canvas front surface
      frontMat: new THREE.MeshPhysicalMaterial({
        map,
        normalMap,
        normalScale: new THREE.Vector2(0.32, 0.32),
        roughness: 0.48,
        metalness: 0.0,
        clearcoat: 0.14,
        clearcoatRoughness: 0.44,
        envMapIntensity: 0.52,
      }),
      // Left & right wrapped stretcher edges matching sky -> horizon -> ocean gradient
      sideWrapMat: new THREE.MeshStandardMaterial({
        map: sideWrapTex,
        roughness: 0.56,
        metalness: 0.0,
        envMapIntensity: 0.45,
      }),
      // Top wrapped canvas edge matching upper cerulean sky
      topWrapMat: new THREE.MeshStandardMaterial({
        color: '#175AA0',
        roughness: 0.56,
        metalness: 0.0,
        envMapIntensity: 0.45,
      }),
      // Bottom wrapped canvas edge matching deep ocean foreground
      bottomWrapMat: new THREE.MeshStandardMaterial({
        color: '#072C64',
        roughness: 0.56,
        metalness: 0.0,
        envMapIntensity: 0.45,
      }),
      // Raw stretched linen back facing wall
      backMat: new THREE.MeshStandardMaterial({
        color: '#D8CFC0',
        roughness: 0.9,
        metalness: 0.0,
      }),
      // Recessed rear wooden stretcher cleat (creates crisp 4 mm shadow gap on wall)
      stretcherMat: new THREE.MeshStandardMaterial({
        color: '#8C765C',
        roughness: 0.85,
        metalness: 0.0,
      }),
    };
  }, []);

  useEffect(() => {
    const handleReady = () => {
      if (cachedImpastoNormal && frontMat.normalMap !== cachedImpastoNormal) {
        frontMat.normalMap = cachedImpastoNormal;
      }
      frontMat.needsUpdate = true;
      invalidate();
    };
    const { normalMap } = getPaintingTextures(handleReady);
    if (normalMap && frontMat.normalMap !== normalMap) {
      frontMat.normalMap = normalMap;
      frontMat.needsUpdate = true;
    }
    return () => {
      paintingListeners.delete(handleReady);
    };
  }, [frontMat, invalidate]);

  useEffect(() => {
    return () => {
      frontMat.dispose();
      sideWrapMat.dispose();
      topWrapMat.dispose();
      bottomWrapMat.dispose();
      backMat.dispose();
      stretcherMat.dispose();
    };
  }, [frontMat, sideWrapMat, topWrapMat, bottomWrapMat, backMat, stretcherMat]);

  useEffect(() => {
    const em = isSelected ? '#D97706' : '#000000';
    const ei = isSelected ? 0.14 : 0;
    sideWrapMat.emissive.set(em);
    sideWrapMat.emissiveIntensity = ei;
    topWrapMat.emissive.set(em);
    topWrapMat.emissiveIntensity = ei;
    bottomWrapMat.emissive.set(em);
    bottomWrapMat.emissiveIntensity = ei;
    invalidate();
  }, [sideWrapMat, topWrapMat, bottomWrapMat, isSelected, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  const wallGap = 0.004; // 4 mm crisp gallery wall shadow gap
  const canvasDepth = Math.max(0.022, d - wallGap);

  // BoxGeometry material slots: [+X, -X, +Y (top), -Y (bottom), +Z (back/wall), -Z (front/living room)]
  const boxMaterials = useMemo(
    () => [sideWrapMat, sideWrapMat, topWrapMat, bottomWrapMat, backMat, frontMat],
    [sideWrapMat, topWrapMat, bottomWrapMat, backMat, frontMat],
  );

  return (
    <group onClick={onSelect}>
      {/* Concealed recessed rear stretcher cleat sitting flush against wall (+Z = +d/2) */}
      <mesh position={[0, 0, d / 2 - wallGap / 2]} material={stretcherMat} castShadow>
        <boxGeometry args={[w - 0.08, h - 0.08, wallGap]} />
      </mesh>

      {/* Main frameless gallery-wrapped canvas (140 × 70 × 3.2 cm) */}
      <mesh
        position={[0, 0, -wallGap / 2]}
        material={boxMaterials}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[w, h, canvasDepth]} />
      </mesh>
    </group>
  );
});
