import React, { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface SculptedPillowSpec {
  id: string;
  /** Width, height, and plush center thickness (meters). */
  width: number;
  height: number;
  thickness: number;
  /** Center position in KIVIK sofa local coordinates (meters). */
  position: [number, number, number];
  /** Diagonal corner yaw around Y (rad), gentle casual roll around Z (rad), backward lean (rad). */
  yaw: number;
  roll: number;
  leanRad: number;
  /** Visible flat stitched perimeter flange border (like the real front slate pillow). */
  hasFlange: boolean;
  colorHex: string;
  sheenHex: string;
  sheen: number;
  sheenRoughness: number;
  roughness: number;
  fabricStyle: 'matte-navy' | 'washed-chenille';
  /** Unique phase seed so all 4 cushions have organic, non-cloned creases. */
  seed: number;
}

/**
 * 4 clean, plump, un-warped square corner cushions (48x48 watertight manifold per face)
 * placed diagonally across both corners of the IKEA KIVIK sofa (`yaw = +-32..38 deg`,
 * bridging armrest `|x|=0.893 m` and backrest `z=+0.16 m`, bottom edge resting snugly on
 * the sloped `y=0.415 m` seat cushion):
 * - Rear pair: matte deep midnight-navy cotton (`#152036`, 42x42 cm) nestled deep in the corner.
 * - Front pair: soft washed slate-blue chenille (`#4C5A68`, 39x39 cm) with a subtle 1.0 cm
 *   stitched perimeter flange border, angled cleanly toward the center of the living room.
 */
const KIVIK_PILLOW_SPECS: SculptedPillowSpec[] = [
  {
    id: 'pillow-left-rear-navy',
    width: 0.42,
    height: 0.42,
    thickness: 0.135,
    position: [-0.715, 0.598, 0.045],
    yaw: -0.58,
    roll: 0.14,
    leanRad: 0.34,
    hasFlange: false,
    colorHex: '#152036',
    sheenHex: '#344A6E',
    sheen: 0.26,
    sheenRoughness: 0.78,
    roughness: 0.93,
    fabricStyle: 'matte-navy',
    seed: 0.42,
  },
  {
    id: 'pillow-left-front-slate',
    width: 0.39,
    height: 0.39,
    thickness: 0.128,
    position: [-0.612, 0.592, -0.042],
    yaw: -0.66,
    roll: 0.1,
    leanRad: 0.36,
    hasFlange: true,
    colorHex: '#4C5A68',
    sheenHex: '#8493A3',
    sheen: 0.55,
    sheenRoughness: 0.64,
    roughness: 0.87,
    fabricStyle: 'washed-chenille',
    seed: 1.55,
  },
  {
    id: 'pillow-right-rear-navy',
    width: 0.42,
    height: 0.42,
    thickness: 0.135,
    position: [0.715, 0.598, 0.045],
    yaw: 0.56,
    roll: -0.13,
    leanRad: 0.34,
    hasFlange: false,
    colorHex: '#152036',
    sheenHex: '#344A6E',
    sheen: 0.26,
    sheenRoughness: 0.78,
    roughness: 0.93,
    fabricStyle: 'matte-navy',
    seed: 2.31,
  },
  {
    id: 'pillow-right-front-slate',
    width: 0.39,
    height: 0.39,
    thickness: 0.128,
    position: [0.612, 0.592, -0.042],
    yaw: 0.64,
    roll: -0.09,
    leanRad: 0.36,
    hasFlange: true,
    colorHex: '#4C5A68',
    sheenHex: '#8493A3',
    sheen: 0.55,
    sheenRoughness: 0.64,
    roughness: 0.87,
    fabricStyle: 'washed-chenille',
    seed: 3.19,
  },
];

interface CachedFabricPbr {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

const plainFabricCache = new Map<string, CachedFabricPbr>();

function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function smoothNoise(x: number, y: number, size: number, gridCount: number, seed: number): number {
  const gx = (x / size) * gridCount;
  const gy = (y / size) * gridCount;
  const x0 = Math.floor(gx) % gridCount;
  const y0 = Math.floor(gy) % gridCount;
  const fx = gx - Math.floor(gx);
  const fy = gy - Math.floor(gy);
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const x1 = (x0 + 1) % gridCount;
  const y1 = (y0 + 1) % gridCount;
  const n00 = hash2(x0, y0, seed);
  const n10 = hash2(x1, y0, seed);
  const n01 = hash2(x0, y1, seed);
  const n11 = hash2(x1, y1, seed);
  return (n00 * (1 - ux) + n10 * ux) * (1 - uy) + (n01 * (1 - ux) + n11 * ux) * uy;
}

function buildClothNormalMap(heightField: Float32Array, size: number, strength: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const dst = img.data;

  const sample = (x: number, y: number) =>
    heightField[(((y % size) + size) % size) * size + (((x % size) + size) % size)];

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
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates clean, unpatterned fine woven cotton (`matte-navy`) and soft brushed chenille
 * (`washed-chenille`) textures matching the real solid cushions on the user's KIVIK sofa.
 */
function getPlainFabricPbr(
  colorHex: string,
  style: 'matte-navy' | 'washed-chenille',
): CachedFabricPbr {
  const key = `${style}-${colorHex}-v3`;
  const existing = plainFabricCache.get(key);
  if (existing) return existing;

  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(S, S);
  const data = imgData.data;
  const hField = new Float32Array(S * S);

  const tmp = new THREE.Color(colorHex).convertLinearToSRGB();
  const tr = tmp.r * 255;
  const tg = tmp.g * 255;
  const tb = tmp.b * 255;

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = y * S + x;
      const warp = (x & 1) === 0 ? 0.022 : -0.022;
      const weft = (y & 1) === 0 ? 0.018 : -0.018;
      const slub = (hash2(x >> 2, y, style === 'matte-navy' ? 19 : 53) - 0.5) * 0.042;
      const fineGrain = (hash2(x, y, style === 'matte-navy' ? 41 : 89) - 0.5) * 0.085;
      const softNap =
        style === 'washed-chenille'
          ? (smoothNoise(x, y, S, 5, 131) - 0.5) * 0.095 + (smoothNoise(x, y, S, 11, 211) - 0.5) * 0.055
          : (smoothNoise(x, y, S, 5, 67) - 0.5) * 0.045;

      const shade = Math.max(0.74, Math.min(1.24, 1.0 + warp + weft + slub + fineGrain + softNap));
      const p = idx * 4;
      data[p] = Math.max(0, Math.min(255, Math.round(tr * shade)));
      data[p + 1] = Math.max(0, Math.min(255, Math.round(tg * shade)));
      data[p + 2] = Math.max(0, Math.min(255, Math.round(tb * shade)));
      data[p + 3] = 255;

      hField[idx] = 0.5 + warp * 1.6 + weft * 1.6 + slub * 0.9 + fineGrain * 0.5;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const normalMap = buildClothNormalMap(hField, S, style === 'washed-chenille' ? 1.55 : 1.2);
  const result = { map, normalMap };
  plainFabricCache.set(key, result);
  return result;
}

/**
 * Builds a clean, balanced, 100% watertight square throw pillow (48x48 per face, welded seam
 * perimeter) with plush double-convex down fullness, gently rounded soft corners (no sharp
 * spikes or trapezoid warping), subtle stitched flange hem, and delicate radial corner creases.
 */
function buildSculptedPillowGeometry(spec: SculptedPillowSpec): THREE.BufferGeometry {
  const N = 48;
  const gridCols = N + 1;
  const faceVerts = gridCols * gridCols;
  const totalVerts = faceVerts * 2;

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  const indices: number[] = [];

  const halfW = spec.width / 2;
  const halfH = spec.height / 2;
  const halfT = spec.thickness / 2;
  const flangeWidth = spec.hasFlange ? 0.056 : 0.016; // ~1.0 cm stitched flange on front slate pillow

  // Clean rigid placement matrix (position + diagonal corner yaw + gentle roll + backrest lean)
  const placeMat = new THREE.Matrix4();
  const tPos = new THREE.Matrix4().makeTranslation(spec.position[0], spec.position[1], spec.position[2]);
  const rOuter = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, spec.yaw, spec.roll, 'XYZ'));
  const rLean = new THREE.Matrix4().makeRotationX(spec.leanRad);
  placeMat.multiply(tPos).multiply(rOuter).multiply(rLean);

  const tmpVec = new THREE.Vector3();
  const corners: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];

  for (let face = 0; face < 2; face++) {
    const zSign = face === 0 ? -1 : 1; // face 0 faces -Z (living room), face 1 faces +Z (backrest)
    const baseIdx = face * faceVerts;

    for (let iy = 0; iy <= N; iy++) {
      const vRaw = (iy / N) * 2 - 1; // -1 bottom .. +1 top
      for (let ix = 0; ix <= N; ix++) {
        const uRaw = (ix / N) * 2 - 1; // -1 left .. +1 right
        const vi = baseIdx + iy * gridCols + ix;

        // 1. Clean plump square silhouette with softly rounded pillow corners (zero sharp spikes)
        const ax = Math.abs(uRaw);
        const ay = Math.abs(vRaw);
        const cornerCutoff = 0.84;
        const overX = Math.max(0, ax - cornerCutoff);
        const overY = Math.max(0, ay - cornerCutoff);
        const cornerR = Math.hypot(overX, overY);
        const maxR = 1 - cornerCutoff;
        let u = uRaw;
        let v = vRaw;
        if (cornerR > maxR) {
          const pull = (cornerR - maxR) / cornerR;
          u -= Math.sign(uRaw) * overX * pull * 0.72;
          v -= Math.sign(vRaw) * overY * pull * 0.72;
        }
        // Subtle inward fabric tension pinch along mid-edges (~3.2%)
        const pinchX = 1 - 0.032 * (1 - vRaw * vRaw);
        const pinchY = 1 - 0.032 * (1 - uRaw * uRaw);
        const px = u * halfW * pinchX;
        let py = v * halfH * pinchY;

        // 2. Plush double-convex dome + stitched perimeter flange border
        const edgeDist = Math.min(1 - ax, 1 - ay);
        const innerSpan = 1 - flangeWidth;
        const bodyU = Math.max(0, 1 - Math.pow(Math.min(1, ax / innerSpan), 2.1));
        const bodyV = Math.max(0, 1 - Math.pow(Math.min(1, ay / innerSpan), 2.1));
        const dome = Math.pow(bodyU * bodyV, 0.43);

        let flangeThickness = 0;
        let stitchGrooveAO = 1.0;
        if (edgeDist > 0) {
          if (spec.hasFlange) {
            const flangeT = Math.min(1, edgeDist / flangeWidth);
            flangeThickness = Math.sin(flangeT * Math.PI * 0.88) * 0.0042;
            const groove = Math.exp(-Math.pow((edgeDist - flangeWidth * 0.96) / 0.017, 2));
            flangeThickness -= groove * 0.002;
            stitchGrooveAO = 1.0 - groove * 0.15;
          } else {
            const seamT = Math.min(1, edgeDist / 0.04);
            flangeThickness = Math.sin(seamT * Math.PI * 0.5) * 0.0028;
            stitchGrooveAO = 1.0 - Math.exp(-edgeDist / 0.032) * 0.08;
          }
        }

        // Gentle gravity fullness slightly below center
        const gravityPuff = 1 + Math.exp(-Math.pow((vRaw + 0.25) / 0.6, 2)) * 0.1 - Math.max(0, vRaw) * 0.05;
        let localHalfT = (dome * halfT * gravityPuff + flangeThickness) * smoothstep(0, 0.016, edgeDist);

        // 3. Delicate radial corner tension creases (soft natural cloth, never lumpy)
        let creaseSum = 0;
        if (edgeDist > 0.03) {
          const interiorMask = smoothstep(0.03, 0.13, edgeDist);
          for (let c = 0; c < 4; c++) {
            const [cu, cv] = corners[c];
            const du = uRaw - cu;
            const dv = vRaw - cv;
            const dc = Math.hypot(du, dv);
            const ang = Math.atan2(dv, du);
            const env = Math.exp(-Math.pow((dc - 0.36) / 0.23, 2));
            const wave = Math.sin(ang * 6.0 + spec.seed * 2.7 + cu * 1.4 + cv * 2.1 + face * 0.6);
            creaseSum += env * wave * 0.0022;
          }
          const bottomEnv = Math.exp(-Math.pow((vRaw + 0.6) / 0.18, 2)) * (1 - ax * ax * 0.5);
          creaseSum += bottomEnv * Math.sin(vRaw * 14 + uRaw * 2.2 + spec.seed) * 0.0022;
          localHalfT = Math.max(0.001, localHalfT + creaseSum * interiorMask);
        }

        let pz = zSign * localHalfT;

        // Subtle natural C-curve & very gentle 6 mm top center relax (keeps clean square silhouette!)
        pz += Math.max(0, 1 - vRaw * vRaw) * 0.008;
        if (vRaw > 0) {
          py -= Math.pow(vRaw, 1.8) * Math.exp(-uRaw * uRaw * 2.2) * 0.006;
        }
        // Very delicate sewn edge ripple (~1.8 mm)
        const edgeBand = 1 - smoothstep(0.0, 0.16, edgeDist);
        pz += Math.sin(uRaw * 4.8 + vRaw * 4.2 + spec.seed * 2.9) * 0.0018 * edgeBand;

        // Place cleanly into KIVIK sofa space (NO destructive trapezoid warping!)
        tmpVec.set(px, py, pz).applyMatrix4(placeMat);

        positions[vi * 3] = tmpVec.x;
        positions[vi * 3 + 1] = tmpVec.y;
        positions[vi * 3 + 2] = tmpVec.z;

        uvs[vi * 2] = ix / N;
        uvs[vi * 2 + 1] = iy / N;

        const creaseAO = Math.max(0.9, Math.min(1.03, 1.0 + creaseSum * 11.0));
        const finalAO = Math.max(0.8, Math.min(1.03, stitchGrooveAO * creaseAO));
        colors[vi * 3] = finalAO;
        colors[vi * 3 + 1] = finalAO;
        colors[vi * 3 + 2] = finalAO;
      }
    }
  }

  for (let iy = 0; iy < N; iy++) {
    for (let ix = 0; ix < N; ix++) {
      const a0 = iy * gridCols + ix;
      const b0 = a0 + 1;
      const c0 = (iy + 1) * gridCols + ix;
      const d0 = c0 + 1;
      indices.push(a0, c0, b0);
      indices.push(b0, c0, d0);

      const a1 = faceVerts + a0;
      const b1 = faceVerts + b0;
      const c1 = faceVerts + c0;
      const d1 = faceVerts + d0;
      indices.push(a1, b1, c1);
      indices.push(b1, d1, c1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

interface PreparedPillowMesh {
  id: string;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshPhysicalMaterial;
}

/**
 * 4 clean, plump, diagonally angled sculpted square corner cushions on the IKEA KIVIK sofa:
 * matte dark navy (`#152036`) behind & washed slate-blue chenille with stitched flange (`#4C5A68`) in front.
 */
export const KivikSofaPillows3D = React.memo(function KivikSofaPillows3D({
  isSelected,
}: {
  isSelected: boolean;
}) {
  const { gl, invalidate } = useThree();

  const preparedPillows = useMemo(() => {
    return KIVIK_PILLOW_SPECS.map((spec): PreparedPillowMesh => {
      const fabric = getPlainFabricPbr(spec.colorHex, spec.fabricStyle);
      const geometry = buildSculptedPillowGeometry(spec);
      const material = new THREE.MeshPhysicalMaterial({
        map: fabric.map,
        normalMap: fabric.normalMap,
        normalScale: new THREE.Vector2(
          spec.fabricStyle === 'washed-chenille' ? 0.46 : 0.34,
          spec.fabricStyle === 'washed-chenille' ? 0.46 : 0.34,
        ),
        vertexColors: true,
        roughness: spec.roughness,
        metalness: 0.0,
        sheen: spec.sheen,
        sheenRoughness: spec.sheenRoughness,
        sheenColor: new THREE.Color(spec.sheenHex),
        envMapIntensity: 0.38,
      });
      return { id: spec.id, geometry, material };
    });
  }, []);

  useEffect(() => {
    return () => {
      preparedPillows.forEach(({ geometry, material }) => {
        geometry.dispose();
        material.dispose();
      });
    };
  }, [preparedPillows]);

  useEffect(() => {
    const em = isSelected ? '#D97706' : '#000000';
    const ei = isSelected ? 0.14 : 0;
    preparedPillows.forEach(({ material }) => {
      material.emissive.set(em);
      material.emissiveIntensity = ei;
    });
    invalidate();
  }, [preparedPillows, isSelected, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [preparedPillows, gl, invalidate]);

  return (
    <group name="kivik-blue-corner-pillows">
      {preparedPillows.map(({ id, geometry, material }) => (
        <mesh
          key={id}
          name={id}
          geometry={geometry}
          material={material}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
});
