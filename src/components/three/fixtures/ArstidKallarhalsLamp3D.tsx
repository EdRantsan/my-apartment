import React, { useEffect, useMemo, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { createChromeStudioEnvMap } from '../textures3d';

export const IKEA_ARSTID_NICKEL_GLB_URL = `${import.meta.env.BASE_URL}models/ikea-arstid-nickel.glb`;
export const IKEA_KALLARHALS_ORANGE_GLB_URL = `${import.meta.env.BASE_URL}models/ikea-kallarhals-orange.glb`;
const DRACO_DECODER_PATH = `${import.meta.env.BASE_URL}draco/`;

useGLTF.preload(IKEA_ARSTID_NICKEL_GLB_URL, DRACO_DECODER_PATH);
useGLTF.preload(IKEA_KALLARHALS_ORANGE_GLB_URL, DRACO_DECODER_PATH);

let cachedVaseGlowTex: THREE.CanvasTexture | null = null;

function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Generates an organic vertical internal-bulb emissive gradient texture for the inverted
 * IKEA KÄLLARHALS orange glass vase (`v = 0` narrow neck at socket -> `v = 1` flat top):
 * radiant warm amber-gold core around the E27 bulb inside the 2nd-3rd bubbles transitioning
 * into rich fiery tangerine-orange along the upper & lower glass lobes, with subtle
 * hand-blown glass thickness marbling.
 */
function getVaseGlowTexture(): THREE.CanvasTexture {
  if (cachedVaseGlowTex) return cachedVaseGlowTex;

  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  const dst = img.data;

  for (let y = 0; y < S; y++) {
    // flipY = true -> y=0 is v=1 (top of inverted vase), y=S-1 is v=0 (neck at socket)
    const v = 1 - y / (S - 1);
    // Warm filament core centered around the middle-lower wide bubble (v ≈ 0.38)
    const bulbCore = Math.exp(-Math.pow((v - 0.38) / 0.24, 2));
    const upperGlow = Math.exp(-Math.pow((v - 0.68) / 0.34, 2));
    // Subtle darkening right inside the narrow pinched neck & very top rim
    const neckShadow = 0.72 + 0.28 * Math.min(1, v / 0.14);

    for (let x = 0; x < S; x++) {
      const u = x / S;
      // Seamless subtle hand-blown glass marbling (periodic in u)
      const marble =
        Math.sin(u * Math.PI * 2 * 3 + Math.sin(v * 7.5) * 0.7) * 0.045 +
        Math.cos(u * Math.PI * 2 * 5 - v * 9.0) * 0.032 +
        (hash2(x >> 2, y >> 2, 71) - 0.5) * 0.04;

      // Rich deep tangerine base (#D82E00) boosted toward golden amber (#FFC638) at bulb core
      const intensity = Math.max(0.45, Math.min(1.25, (0.52 + bulbCore * 0.62 + upperGlow * 0.16 + marble) * neckShadow));
      const r = Math.min(255, Math.round((224 + bulbCore * 31) * Math.min(1.12, intensity)));
      const g = Math.min(255, Math.round((46 + bulbCore * 148 + upperGlow * 22 + marble * 65) * intensity));
      const b = Math.min(255, Math.round((4 + bulbCore * 36) * intensity));

      const p = (y * S + x) * 4;
      dst[p] = Math.max(0, r);
      dst[p + 1] = Math.max(0, g);
      dst[p + 2] = Math.max(0, b);
      dst[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  cachedVaseGlowTex = tex;
  return tex;
}

/**
 * Surgically strips the white pleated fabric shade, upper harp spokes, and top finial
 * from the official IKEA ÅRSTID 70280634 GLB mesh while preserving 100% of the brushed
 * nickel domed pedestal base (y=0..10 cm, r<=9.7 cm), vertical stem, pull-chain with
 * metal ball (y=16..34 cm, r=2.3..3.7 cm), and brushed nickel socket cup (y=32..36.8 cm).
 */
function stripShadeFromArstidGeometry(sourceGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = sourceGeo.clone();
  const posAttr = geo.getAttribute('position');
  const idxAttr = geo.getIndex();

  const isKeepVertex = (vi: number): boolean => {
    const x = posAttr.getX(vi);
    const y = posAttr.getY(vi);
    const z = posAttr.getZ(vi);
    if (y > 0.368) return false;
    if (y > 0.105 && Math.hypot(x, z) > 0.044) return false;
    return true;
  };

  if (idxAttr) {
    const kept: number[] = [];
    for (let i = 0; i < idxAttr.count; i += 3) {
      const a = idxAttr.getX(i);
      const b = idxAttr.getX(i + 1);
      const c = idxAttr.getX(i + 2);
      if (isKeepVertex(a) && isKeepVertex(b) && isKeepVertex(c)) {
        kept.push(a, b, c);
      }
    }
    geo.setIndex(kept);
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Prepares the official IKEA KÄLLARHALS 50583712 orange glass vase geometry flipped upside down
 * (`y=0` narrow mouth seated on the ÅRSTID socket cup -> `y=0.26 m` flat top) with clean
 * cylindrical UVs `(u, v)` so the internal bulb glow gradient maps seamlessly around all 4 lobes.
 */
function buildInvertedKallarhalsGeometry(sourceGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = sourceGeo.clone();
  // Flip upside down around X and shift so narrow mouth rim rests cleanly at local y = 0
  geo.rotateX(Math.PI);
  geo.computeBoundingBox();
  const bbox = geo.boundingBox!;
  const minY = bbox.min.y;
  const maxY = bbox.max.y;
  const height = Math.max(0.01, maxY - minY);
  geo.translate(0, -minY, 0);

  const posAttr = geo.getAttribute('position');
  const uvs = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const u = Math.atan2(z, x) / (Math.PI * 2) + 0.5;
    const v = Math.max(0, Math.min(1, y / height));
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Viral IKEA DIY Lamp combining two official IKEA 3D models:
 * - Base: IKEA ÅRSTID 70280634 (brushed nickel table lamp with shade removed, keeping pull-chain & socket)
 * - Shade: IKEA KÄLLARHALS 50583712 (26 cm orange blown glass vase inverted over the socket)
 * Clicking toggles the warm internal orange bulb glow + local ambient wall/curtain light.
 */
export const ArstidKallarhalsLamp3D = React.memo(function ArstidKallarhalsLamp3D({
  onSelect,
}: {
  isSelected?: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const arstidGltf = useGLTF(IKEA_ARSTID_NICKEL_GLB_URL, DRACO_DECODER_PATH);
  const kallarhalsGltf = useGLTF(IKEA_KALLARHALS_ORANGE_GLB_URL, DRACO_DECODER_PATH);
  const { gl, invalidate } = useThree();
  const [isLit, setIsLit] = useState(false);

  const { baseGeo, vaseGeo, baseMat, vaseMat } = useMemo(() => {
    let arstidMesh: THREE.Mesh | null = null;
    arstidGltf.scene.traverse((c) => {
      if (!arstidMesh && (c as THREE.Mesh).isMesh) arstidMesh = c as THREE.Mesh;
    });

    let vaseMesh: THREE.Mesh | null = null;
    kallarhalsGltf.scene.traverse((c) => {
      if (!vaseMesh && (c as THREE.Mesh).isMesh) vaseMesh = c as THREE.Mesh;
    });

    const aMesh = arstidMesh as THREE.Mesh | null;
    const vMesh = vaseMesh as THREE.Mesh | null;

    const strippedBaseGeo = aMesh
      ? stripShadeFromArstidGeometry(aMesh.geometry)
      : new THREE.CylinderGeometry(0.01, 0.095, 0.36, 24);

    const invertedVaseGeo = vMesh
      ? buildInvertedKallarhalsGeometry(vMesh.geometry)
      : new THREE.CylinderGeometry(0.05, 0.032, 0.26, 24);

    const glowTex = getVaseGlowTexture();
    const chromeEnvMap = createChromeStudioEnvMap();

    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#B8C0CA',
      metalness: 0.92,
      roughness: 0.22,
      envMap: chromeEnvMap,
      envMapIntensity: 0.78,
    });

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#E83A06',
      emissive: new THREE.Color('#FFFFFF'),
      emissiveMap: glowTex,
      emissiveIntensity: 0.0,
      roughness: 0.11,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      reflectivity: 0.9,
      envMapIntensity: 1.05,
    });

    return {
      baseGeo: strippedBaseGeo,
      vaseGeo: invertedVaseGeo,
      baseMat: chromeMat,
      vaseMat: glassMat,
    };
  }, [arstidGltf.scene, kallarhalsGltf.scene]);

  useEffect(() => {
    return () => {
      baseGeo.dispose();
      vaseGeo.dispose();
      baseMat.dispose();
      vaseMat.dispose();
    };
  }, [baseGeo, vaseGeo, baseMat, vaseMat]);

  useEffect(() => {
    vaseMat.emissiveIntensity = isLit ? 1.25 : 0.0;
    vaseMat.color.set(isLit ? '#F4480A' : '#E83A06');
    vaseMat.needsUpdate = true;
    invalidate();
  }, [isLit, vaseMat, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [baseGeo, vaseGeo, gl, invalidate]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta <= 5) {
      setIsLit((prev) => !prev);
    }
    onSelect(e);
  };

  // Seat inverted KÄLLARHALS narrow neck (y=0) cleanly 6 mm over the top of ÅRSTID nickel socket (y=0.368)
  const vaseSeatY = 0.362;

  return (
    <group onClick={handleClick} rotation={[0, Math.PI * 0.72, 0]}>
      {/* 1. Official IKEA ÅRSTID 70280634 brushed nickel base, stem, pull-chain & socket cup */}
      <mesh geometry={baseGeo} material={baseMat} castShadow receiveShadow />

      {/* 2. Official IKEA KÄLLARHALS 50583712 orange blown-glass vase inverted as sculptural shade */}
      <mesh
        position={[0, vaseSeatY, 0]}
        geometry={vaseGeo}
        material={vaseMat}
        castShadow
        receiveShadow
      />

      {/* 3. Subtle warm amber ambient wash illuminating the sheer curtain, wall & nickel pedestal */}
      {isLit && (
        <pointLight
          position={[0, vaseSeatY + 0.11, 0]}
          color="#FF8630"
          intensity={1.35}
          distance={2.6}
          decay={2}
        />
      )}
    </group>
  );
});
