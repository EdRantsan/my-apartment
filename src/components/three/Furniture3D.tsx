import React, { useEffect, useMemo, useState } from 'react';
import { RoundedBox, useGLTF } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { FurnitureItem } from '../../types/floorplan';
import { CM_TO_M, createWorldUvBoxGeometry } from './sceneUtils';
import { createRibbedEntryMatTextures } from './textures3d';
import { LaundryTowerCabinet3D } from './fixtures/LaundryTowerCabinet3D';
import { ProJectDebutPro3D } from './fixtures/Turntable3D';
import { VinylRecordRack3D } from './fixtures/VinylRecordRack3D';
import { YuccaPlant3D } from './fixtures/YuccaPlant3D';
import { TrailingPothosPlant3D } from './fixtures/TrailingPothosPlant3D';
import { EketCubeBooks3D } from './fixtures/EketCubeBooks3D';
import { XboxSeriesX3D } from './fixtures/XboxSeriesX3D';
import { VulkkanoA5ArcMk23D } from './fixtures/VulkkanoA5ArcMk23D';
import { VollerslevRug3D } from './fixtures/VollerslevRug3D';
import { DenonSoundbar3D } from './fixtures/DenonSoundbar3D';
import { KivikSofaPillows3D } from './fixtures/KivikSofaPillows3D';
import { ArstidKallarhalsLamp3D } from './fixtures/ArstidKallarhalsLamp3D';
import { SteelMushroomLamp3D } from './fixtures/SteelMushroomLamp3D';
import { ConsoleShelfDecor3D } from './fixtures/ConsoleShelfDecor3D';
import { WallPainting3D } from './fixtures/WallPainting3D';
import { OrganicWallMirror3D } from './fixtures/OrganicWallMirror3D';

export const KIVIK_SOFA_GLB_URL = `${import.meta.env.BASE_URL}models/kivik-sofa.glb`;
export const KIVIK_OTTOMAN_GLB_URL = `${import.meta.env.BASE_URL}models/kivik-ottoman.glb`;
export const EKET_CUBE_35X35_GLB_URL = `${import.meta.env.BASE_URL}models/eket-cube-35x35.glb`;
export const EKET_DOOR_70_GLB_URL = `${import.meta.env.BASE_URL}models/eket-door-70.glb`;
export const DRACO_DECODER_PATH = `${import.meta.env.BASE_URL}draco/`;

// Module-level cache for color-matched KIVIK ottoman fabric texture so 2D<->3D toggles cost 0 ms
const ottomanFabricTextureCache = new Map<string, THREE.CanvasTexture>();

// Module-level cached walnut woodgrain textures extracted directly from official IKEA EKET door-70 GLB
let cachedEketWalnutHoriz: THREE.CanvasTexture | null = null;
let cachedEketWalnutVert: THREE.CanvasTexture | null = null;

function extractEketWalnutTextures(
  door70Scene: THREE.Object3D,
): { horiz: THREE.CanvasTexture; vert: THREE.CanvasTexture } | null {
  if (cachedEketWalnutHoriz && cachedEketWalnutVert) {
    return { horiz: cachedEketWalnutHoriz, vert: cachedEketWalnutVert };
  }

  let sourceImg: CanvasImageSource | null = null;
  let imgW = 0;
  let imgH = 0;

  door70Scene.traverse((child) => {
    if (sourceImg) return;
    if ((child as THREE.Mesh).isMesh) {
      const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (mat?.name === 'SimplygonCastMaterial' && mat.map?.image) {
        const img = mat.map.image as { width?: number; height?: number };
        if (img.width && img.height) {
          sourceImg = mat.map.image as CanvasImageSource;
          imgW = img.width;
          imgH = img.height;
        }
      }
    }
  });

  if (!sourceImg || imgW <= 0 || imgH <= 0) return null;

  // Clean unobstructed walnut door panel in SimplygonCastMaterial atlas: x=2..84%, y=61..98%
  const sx = Math.round(imgW * 0.02);
  const sy = Math.round(imgH * 0.61);
  const sw = Math.round(imgW * 0.82);
  const sh = Math.round(imgH * 0.37);

  // Horizontal grain canvas (for 220 cm top slab & apron)
  const hCanvas = document.createElement('canvas');
  hCanvas.width = 1024;
  hCanvas.height = 512;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.drawImage(sourceImg, sx, sy, sw, sh, 0, 0, 1024, 512);

  const horiz = new THREE.CanvasTexture(hCanvas);
  horiz.wrapS = THREE.MirroredRepeatWrapping;
  horiz.wrapT = THREE.MirroredRepeatWrapping;
  // 1 mirror tile ~ 0.95 m lengthwise x 0.42 m across depth -> rich natural book-matched walnut grain
  horiz.repeat.set(1 / 0.95, 1 / 0.42);
  horiz.colorSpace = THREE.SRGBColorSpace;
  horiz.anisotropy = 8;
  horiz.needsUpdate = true;

  // Vertical grain canvas (rotated 90 deg for monolithic 70 cm waterfall side legs)
  const vCanvas = document.createElement('canvas');
  vCanvas.width = 512;
  vCanvas.height = 1024;
  const vCtx = vCanvas.getContext('2d')!;
  vCtx.translate(256, 512);
  vCtx.rotate(Math.PI / 2);
  vCtx.drawImage(sourceImg, sx, sy, sw, sh, -512, -256, 1024, 512);

  const vert = new THREE.CanvasTexture(vCanvas);
  vert.wrapS = THREE.MirroredRepeatWrapping;
  vert.wrapT = THREE.MirroredRepeatWrapping;
  vert.repeat.set(1 / 0.42, 1 / 0.95);
  vert.colorSpace = THREE.SRGBColorSpace;
  vert.anisotropy = 8;
  vert.needsUpdate = true;

  cachedEketWalnutHoriz = horiz;
  cachedEketWalnutVert = vert;
  return { horiz, vert };
}

/**
 * Behind-the-sofa walnut console table (220 x 21 x 70 cm) clad in the real official IKEA EKET
 * walnut photo texture (`eket-door-70.glb`), with an overhanging 3.4 cm top slab (2.0 cm front lip,
 * 1.5 cm side overhangs) over monolithic 3.0 cm side legs notched cleanly around the wall baseboard.
 */
const WalnutSofaConsole3D = React.memo(function WalnutSofaConsole3D({
  w,
  d,
  h,
  isSelected,
}: {
  w: number;
  d: number;
  h: number;
  isSelected: boolean;
}) {
  const door70Gltf = useGLTF(EKET_DOOR_70_GLB_URL, DRACO_DECODER_PATH);
  const { gl, invalidate } = useThree();

  const topT = 0.034; // 3.4 cm overhanging solid walnut top slab
  const legT = 0.03; // 3.0 cm vertical side legs
  const frontOverhang = 0.04; // 4.0 cm front lip overhang toward sofa
  const sideOverhang = 0.0; // Flush with left & right ends of top slab
  const legH = h - topT; // 66.6 cm monolithic leg height from floor to underside of top slab

  const frontPanelT = 0.022; // 2.2 cm front walnut fascia flush with legs (under 4 cm top overhang)
  const frontPanelBottomY = 0.45; // Drops 9 cm below KIVIK armrests (~54 cm) while leaving lower outlet access
  const frontPanelH = Math.max(0.1, legH - frontPanelBottomY);

  const { topGeo, legGeo, frontPanelGeo, apronGeo, topMat, legMat } = useMemo(() => {
    const walnut = extractEketWalnutTextures(door70Gltf.scene);

    // Single continuous monolithic L-profile leg with exact 1.6 x 7.2 cm rear baseboard cutout
    // Local Z spans [-d/2 + frontOverhang .. +d/2] so leg is recessed 2 cm behind top slab's front edge
    const legFrontZ = -d / 2 + frontOverhang;
    const legBackZ = d / 2;
    const notchD = 0.016;
    const notchH = 0.072;
    const legShape = new THREE.Shape();
    legShape.moveTo(legFrontZ, 0);
    legShape.lineTo(legBackZ - notchD, 0);
    legShape.lineTo(legBackZ - notchD, notchH);
    legShape.lineTo(legBackZ, notchH);
    legShape.lineTo(legBackZ, legH);
    legShape.lineTo(legFrontZ, legH);
    legShape.closePath();

    const extrudedLeg = new THREE.ExtrudeGeometry(legShape, {
      depth: legT,
      bevelEnabled: false,
    });
    extrudedLeg.translate(0, 0, -legT / 2);
    extrudedLeg.rotateY(-Math.PI / 2);
    extrudedLeg.computeVertexNormals();

    // Exact 1:1 world-meter triplanar UV projection so vertical walnut grain runs cleanly on every face
    const posAttr = extrudedLeg.getAttribute('position');
    const normAttr = extrudedLeg.getAttribute('normal');
    const uvAttr = extrudedLeg.getAttribute('uv');
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      const pz = posAttr.getZ(i);
      const ax = Math.abs(normAttr.getX(i));
      const az = Math.abs(normAttr.getZ(i));
      if (ax > 0.5) {
        uvAttr.setXY(i, pz - legFrontZ, py);
      } else if (az > 0.5) {
        uvAttr.setXY(i, px + legT / 2, py);
      } else {
        uvAttr.setXY(i, px + legT / 2, pz - legFrontZ);
      }
    }
    uvAttr.needsUpdate = true;

    const innerSpan = w - (sideOverhang + legT) * 2;
    return {
      topGeo: createWorldUvBoxGeometry(w, topT, d),
      legGeo: extrudedLeg,
      frontPanelGeo: createWorldUvBoxGeometry(innerSpan, frontPanelH, frontPanelT),
      apronGeo: createWorldUvBoxGeometry(innerSpan, 0.065, 0.022),
      topMat: new THREE.MeshStandardMaterial({
        map: walnut?.horiz ?? null,
        color: walnut ? '#FFFFFF' : '#6A4F3A',
        roughness: 0.52,
        metalness: 0.02,
        envMapIntensity: 0.65,
      }),
      legMat: new THREE.MeshStandardMaterial({
        map: walnut?.vert ?? null,
        color: walnut ? '#FFFFFF' : '#6A4F3A',
        roughness: 0.54,
        metalness: 0.02,
        envMapIntensity: 0.6,
      }),
    };
  }, [door70Gltf.scene, w, d, legH, frontPanelH]);

  useEffect(() => {
    return () => {
      topGeo.dispose();
      legGeo.dispose();
      frontPanelGeo.dispose();
      apronGeo.dispose();
      topMat.dispose();
      legMat.dispose();
    };
  }, [topGeo, legGeo, frontPanelGeo, apronGeo, topMat, legMat]);

  useEffect(() => {
    const em = isSelected ? '#D97706' : '#000000';
    const ei = isSelected ? 0.16 : 0;
    topMat.emissive.set(em);
    topMat.emissiveIntensity = ei;
    legMat.emissive.set(em);
    legMat.emissiveIntensity = ei;
    invalidate();
  }, [topMat, legMat, isSelected, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  const leftLegX = -w / 2 + sideOverhang + legT / 2;
  const rightLegX = w / 2 - sideOverhang - legT / 2;

  return (
    <group>
      {/* Full-width overhanging top walnut slab (220 x 21 x 3.4 cm) with official EKET walnut grain */}
      <mesh
        position={[0, h - topT / 2, 0]}
        geometry={topGeo}
        material={topMat}
        castShadow
        receiveShadow
      />

      {/* Left & right monolithic side legs inset 1.5 cm from ends & 2 cm behind front lip, with baseboard cutout */}
      <mesh
        position={[leftLegX, 0, 0]}
        geometry={legGeo}
        material={legMat}
        castShadow
        receiveShadow
      />
      <mesh
        position={[rightLegX, 0, 0]}
        geometry={legGeo}
        material={legMat}
        castShadow
        receiveShadow
      />

      {/* Front walnut fascia flush with legs (under 4 cm top overhang, y = 45..70.1 cm) closing gap above armrests */}
      <mesh
        position={[0, frontPanelBottomY + frontPanelH / 2, -d / 2 + frontOverhang + frontPanelT / 2]}
        geometry={frontPanelGeo}
        material={topMat}
        castShadow
        receiveShadow
      />

      {/* Recessed structural rear apron rail right under top slab for span rigidity */}
      <mesh
        position={[0, h - topT - 0.0325, d / 2 - 0.011]}
        geometry={apronGeo}
        material={topMat}
        castShadow
        receiveShadow
      />
    </group>
  );
});

/**
 * Custom-cut heavy-duty ribbed charcoal-melange hallway entrance mat (125.1 x 123.55 x 0.6 cm):
 * - Flush with bathroom doorway right line (x = 717.0 cm), hallway wardrobe front (y = 656.6 cm),
 *   south bathroom baseboard (y = 780.15 cm), and east baseboards/casings (x = 840.55 cm)
 * - Cleanly notched into the entry door clear threshold (x = 842.1 cm, y = 671.2..769.2 cm)
 * - 6 mm low-profile pile with 1.2 mm soft edge bevel clearing the 7.5 mm entry door bottom gap
 */
const HallwayEntryMat3D = React.memo(function HallwayEntryMat3D({
  w,
  d,
  h,
  isSelected,
}: {
  w: number;
  d: number;
  h: number;
  isSelected: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);

  const { matGeo, topMat, edgeMat } = useMemo(() => {
    const pbr = createRibbedEntryMatTextures();
    const xLeft = -w / 2;
    const xBaseboard = w / 2 - 0.0155; // Flush against 1.55 cm white baseboards & door casings
    const xThreshold = w / 2; // Wrapped right into the entry door stainless threshold
    const zNorth = -d / 2; // Flush with hallway wardrobe front (y = 656.6)
    const zSouth = d / 2; // Flush with south bathroom wall baseboard (y = 780.15)
    // Entry door clear opening between 5.8 cm jambs: y = 672.5..767.9 cm relative to center 718.375 cm
    const zDoorNorth = -0.45875;
    const zDoorSouth = 0.49525;

    const shape = new THREE.Shape();
    shape.moveTo(xLeft, zNorth);
    shape.lineTo(xBaseboard, zNorth);
    shape.lineTo(xBaseboard, zDoorNorth);
    shape.lineTo(xThreshold, zDoorNorth);
    shape.lineTo(xThreshold, zDoorSouth);
    shape.lineTo(xBaseboard, zDoorSouth);
    shape.lineTo(xBaseboard, zSouth);
    shape.lineTo(xLeft, zSouth);
    shape.closePath();

    const bevelThick = 0.0006;
    const coreDepth = Math.max(0.002, h - bevelThick * 2);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: coreDepth,
      bevelEnabled: true,
      bevelThickness: bevelThick,
      bevelSize: 0.0012,
      bevelSegments: 2,
      curveSegments: 1,
    });
    // Rotate shape (x, y) -> world (+X, +Z) and shift bottom cleanly above floor (+0.5 mm)
    geo.rotateX(Math.PI / 2);
    geo.translate(0, coreDepth + bevelThick + 0.0005, 0);
    geo.computeVertexNormals();

    const pileMaterial = new THREE.MeshStandardMaterial({
      map: pbr.map,
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.28,
    });

    const backingMaterial = new THREE.MeshStandardMaterial({
      color: '#1D1F22',
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.2,
    });

    return { matGeo: geo, topMat: pileMaterial, edgeMat: backingMaterial };
  }, [w, d, h]);

  useEffect(() => {
    return () => {
      matGeo.dispose();
      topMat.dispose();
      edgeMat.dispose();
    };
  }, [matGeo, topMat, edgeMat]);

  useEffect(() => {
    topMat.emissive.set(isSelected ? '#D97706' : '#000000');
    topMat.emissiveIntensity = isSelected ? 0.16 : 0;
    edgeMat.emissive.set(isSelected ? '#D97706' : '#000000');
    edgeMat.emissiveIntensity = isSelected ? 0.16 : 0;
    invalidate();
  }, [topMat, edgeMat, isSelected, invalidate]);

  return (
    <mesh
      geometry={matGeo}
      material={[topMat, edgeMat]}
      receiveShadow
      castShadow
    />
  );
});

useGLTF.preload(KIVIK_SOFA_GLB_URL, DRACO_DECODER_PATH);
useGLTF.preload(KIVIK_OTTOMAN_GLB_URL, DRACO_DECODER_PATH);
useGLTF.preload(EKET_CUBE_35X35_GLB_URL, DRACO_DECODER_PATH);
useGLTF.preload(EKET_DOOR_70_GLB_URL, DRACO_DECODER_PATH);

/**
 * Official IKEA KIVIK 3-seat sofa (SKU s89482830, Tresund gaisa smilskrasa).
 * Clones scene & materials ONCE and disposes them cleanly on unmount; updates
 * selection emissive in place with zero GPU leaks.
 */
const IkeaKivikSofaGLTF = React.memo(function IkeaKivikSofaGLTF({
  isSelected,
}: {
  isSelected: boolean;
}) {
  const gltf = useGLTF(KIVIK_SOFA_GLB_URL, DRACO_DECODER_PATH);
  const { gl, invalidate } = useThree();

  const { sofaScene, fabricMats } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const mats: THREE.MeshStandardMaterial[] = [];
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const origMat = mesh.material as THREE.MeshStandardMaterial | undefined;
        const isShadowPlane = Boolean(origMat?.transparent);
        mesh.castShadow = !isShadowPlane;
        mesh.receiveShadow = true;
        if (origMat) {
          const mat = origMat.clone();
          if (!isShadowPlane) {
            mats.push(mat);
          }
          mesh.material = mat;
        }
      }
    });
    return { sofaScene: clone, fabricMats: mats };
  }, [gltf.scene]);

  useEffect(() => {
    return () => {
      sofaScene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = (child as THREE.Mesh).material;
          if (Array.isArray(m)) m.forEach((item) => item.dispose());
          else m?.dispose();
        }
      });
    };
  }, [sofaScene]);

  useEffect(() => {
    for (const mat of fabricMats) {
      mat.emissive.set(isSelected ? '#D97706' : '#000000');
      mat.emissiveIntensity = isSelected ? 0.16 : 0;
    }
    invalidate();
  }, [fabricMats, isSelected, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [sofaScene, gl, invalidate]);

  return <primitive object={sofaScene} rotation={[0, Math.PI, 0]} />;
});

/**
 * Official IKEA KIVIK storage ottoman (70x90x43 cm) color-matched 1:1 to the sofa's
 * Tresund fabric RGB. Clones materials once & disposes both texture and materials cleanly.
 */
const IkeaKivikOttomanGLTF = React.memo(function IkeaKivikOttomanGLTF({
  isSelected,
}: {
  isSelected: boolean;
}) {
  const sofaGltf = useGLTF(KIVIK_SOFA_GLB_URL, DRACO_DECODER_PATH);
  const ottGltf = useGLTF(KIVIK_OTTOMAN_GLB_URL, DRACO_DECODER_PATH);
  const invalidate = useThree((s) => s.invalidate);

  const tresundOttomanMap = useMemo(() => {
    let targetR = 211;
    let targetG = 203;
    let targetB = 193;

    sofaGltf.scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
        const img = m?.map?.image as HTMLImageElement | ImageBitmap | undefined;
        if (img && !m.transparent && img.width > 0) {
          const c = document.createElement('canvas');
          c.width = 64;
          c.height = 64;
          const ctx = c.getContext('2d')!;
          ctx.drawImage(img as CanvasImageSource, 0, 0, 64, 64);
          const data = ctx.getImageData(16, 28, 32, 24).data;
          let rSum = 0;
          let gSum = 0;
          let bSum = 0;
          let count = 0;
          for (let i = 0; i < data.length; i += 4) {
            if (data[i] > 100) {
              rSum += data[i];
              gSum += data[i + 1];
              bSum += data[i + 2];
              count++;
            }
          }
          if (count > 0) {
            targetR = rSum / count;
            targetG = gSum / count;
            targetB = bSum / count;
          }
        }
      }
    });

    let ottOrigMap: THREE.Texture | null = null;
    ottGltf.scene.traverse((child) => {
      if (!ottOrigMap && (child as THREE.Mesh).isMesh) {
        const m = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
        if (m?.map) ottOrigMap = m.map;
      }
    });

    const ottImg = (ottOrigMap as THREE.Texture | null)?.image as
      | HTMLImageElement
      | ImageBitmap
      | undefined;
    if (!ottImg || !ottOrigMap) return null;

    const cacheKey = `${(ottOrigMap as THREE.Texture).uuid}:${Math.round(targetR)}-${Math.round(targetG)}-${Math.round(targetB)}`;
    const cached = ottomanFabricTextureCache.get(cacheKey);
    if (cached) return cached;

    // 512x512 preserves crisp Tresund fabric grain on a 70 cm ottoman while running 4x faster than 1024x1024
    const W = Math.min(512, ottImg.width || 512);
    const H = Math.min(512, ottImg.height || 512);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(ottImg as CanvasImageSource, 0, 0, W, H);
    const imgData = ctx.getImageData(0, 0, W, H);
    const d = imgData.data;

    let lumSum = 0;
    let lumCount = 0;
    for (let i = 0; i < d.length; i += 16) {
      const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
      if (lum > 55) {
        lumSum += lum;
        lumCount++;
      }
    }
    const avgLum = lumCount > 0 ? lumSum / lumCount : 138;

    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
      if (lum < 48) continue;
      const grainDelta = (lum - avgLum) * 0.48;
      d[i] = Math.max(0, Math.min(255, Math.round(targetR + grainDelta)));
      d[i + 1] = Math.max(0, Math.min(255, Math.round(targetG + grainDelta)));
      d[i + 2] = Math.max(0, Math.min(255, Math.round(targetB + grainDelta)));
    }
    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = (ottOrigMap as THREE.Texture).flipY;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = (ottOrigMap as THREE.Texture).wrapS;
    tex.wrapT = (ottOrigMap as THREE.Texture).wrapT;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    ottomanFabricTextureCache.set(cacheKey, tex);
    return tex;
  }, [sofaGltf.scene, ottGltf.scene]);

  const { ottomanScene, fabricMats } = useMemo(() => {
    const clone = ottGltf.scene.clone(true);
    const mats: THREE.MeshStandardMaterial[] = [];
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const origMat = mesh.material as THREE.MeshStandardMaterial | undefined;
        const isShadowPlane = Boolean(origMat?.transparent);
        mesh.castShadow = !isShadowPlane;
        mesh.receiveShadow = true;
        if (origMat) {
          const mat = origMat.clone();
          if (!isShadowPlane) {
            if (tresundOttomanMap) mat.map = tresundOttomanMap;
            mat.color.set('#FFFFFF');
            mat.roughness = 0.88;
            mat.metalness = 0.0;
            mat.needsUpdate = true;
            mats.push(mat);
          }
          mesh.material = mat;
        }
      }
    });
    return { ottomanScene: clone, fabricMats: mats };
  }, [ottGltf.scene, tresundOttomanMap]);

  useEffect(() => {
    return () => {
      ottomanScene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = (child as THREE.Mesh).material;
          if (Array.isArray(m)) m.forEach((item) => item.dispose());
          else m?.dispose();
        }
      });
    };
  }, [ottomanScene]);

  useEffect(() => {
    for (const mat of fabricMats) {
      mat.emissive.set(isSelected ? '#D97706' : '#000000');
      mat.emissiveIntensity = isSelected ? 0.16 : 0;
    }
    invalidate();
  }, [fabricMats, isSelected, invalidate]);

  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [ottomanScene, gl, invalidate]);

  return <primitive object={ottomanScene} rotation={[0, Math.PI / 2, 0]} />;
});

/**
 * Clones a BufferGeometry and surgically filters out triangles belonging to:
 * 1) Rear wall-mounting hooks so cabinets sit 1:1 flush on wallZ.
 * 2) Optional inner wall-mount grey plastic cover caps inside open EKET cubes.
 * Supports both LPT face-up GLBs (+Y = depth) and PS01 upright GLBs (+Y = height, +Z = front).
 */
function stripEketGeometry(
  sourceGeo: THREE.BufferGeometry,
  meshOffsetY: number,
  options: { stripInnerCaps: boolean; uprightPs01?: boolean },
): THREE.BufferGeometry {
  const geo = sourceGeo.clone();
  const pos = geo.getAttribute('position');
  if (!pos) return geo;

  const isDroppedVert = (vi: number): boolean => {
    const x = pos.getX(vi);
    const y = pos.getY(vi);
    const z = pos.getZ(vi);
    if (options.uprightPs01) {
      // PS01 upright cube (605.305.77): wood shell Z = -0.1684..+0.1816, hooks Z < -0.169, caps Z in -0.153..-0.135
      if (z < -0.169) return true;
      if (
        options.stripInnerCaps &&
        z > -0.153 &&
        z < -0.135 &&
        Math.abs(x) < 0.152 &&
        y > 0.24 &&
        y < 0.335
      ) {
        return true;
      }
      return false;
    }
    const yInModule = y + meshOffsetY;
    if (yInModule < 0.0165) return true;
    if (
      options.stripInnerCaps &&
      yInModule > 0.0355 &&
      yInModule < 0.05 &&
      Math.abs(x) < 0.152 &&
      Math.abs(z) < 0.152
    ) {
      return true;
    }
    return false;
  };

  const srcIdx = geo.getIndex();
  const newIndices: number[] = [];
  if (srcIdx) {
    const arr = srcIdx.array;
    for (let i = 0; i < arr.length; i += 3) {
      const a = arr[i];
      const b = arr[i + 1];
      const c = arr[i + 2];
      if (!isDroppedVert(a) && !isDroppedVert(b) && !isDroppedVert(c)) {
        newIndices.push(a, b, c);
      }
    }
  } else {
    for (let i = 0; i < pos.count; i += 3) {
      if (!isDroppedVert(i) && !isDroppedVert(i + 1) && !isDroppedVert(i + 2)) {
        newIndices.push(i, i + 1, i + 2);
      }
    }
  }
  geo.setIndex(newIndices);
  return geo;
}

/**
 * Flush inner walnut back panel for EKET open cubes mapped directly to a clean vertical walnut
 * UV patch of the module's own factory texture, hiding stripped wall-mount cap holes seamlessly.
 */
function createEketCubeCleanBackGeo(
  uvRect: { uMin: number; uMax: number; vMin: number; vMax: number },
  faceUpLpt: boolean,
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.322, 0.322);
  if (faceUpLpt) {
    geo.rotateX(-Math.PI / 2); // face +Y (toward front opening of LPT face-up cube)
  }
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(
      i,
      uvRect.uMin + u * (uvRect.uMax - uvRect.uMin),
      uvRect.vMin + v * (uvRect.vMax - uvRect.vMin),
    );
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Clones a loaded IKEA EKET GLB module cleanly, strips rear mounting hooks (and optional inner caps),
 * enables shadows, and collects cloned materials/geometries for leak-free disposal on unmount.
 */
function cloneEketModule(
  source: THREE.Object3D,
  outMats: THREE.MeshStandardMaterial[],
  outGeos: THREE.BufferGeometry[],
  options?: {
    stripInnerCaps?: boolean;
    uprightPs01?: boolean;
    cleanBackGeo?: THREE.BufferGeometry;
    cleanBackPos?: [number, number, number];
  },
): THREE.Object3D {
  const clone = source.clone(true);
  let primaryWalnutMat: THREE.MeshStandardMaterial | null = null;
  clone.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (mesh.geometry) {
        const cleaned = stripEketGeometry(mesh.geometry, mesh.position.y, {
          stripInnerCaps: Boolean(options?.stripInnerCaps),
          uprightPs01: options?.uprightPs01,
        });
        outGeos.push(cleaned);
        mesh.geometry = cleaned;
      }
      const orig = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (orig) {
        const mat = orig.clone();
        outMats.push(mat);
        if (!primaryWalnutMat) primaryWalnutMat = mat;
        mesh.material = mat;
      }
    }
  });
  if (options?.cleanBackGeo && primaryWalnutMat) {
    const backCover = new THREE.Mesh(options.cleanBackGeo, primaryWalnutMat);
    const [bx, by, bz] = options.cleanBackPos ?? [0, 0.0362, 0];
    backCover.position.set(bx, by, bz);
    backCover.receiveShadow = true;
    clone.add(backCover);
  }
  return clone;
}

/**
 * Official IKEA EKET Walnut Low TV Console (245.4 x 35.0 x 35.0 cm, flush on floor without feet) built from
 * downloaded IKEA factory Draco GLB models at true 1:1 CAD scale (19 cm curtain clearance on left,
 * flush with bedroom A1-3 door casing on right, 1.6 cm baseboard clearance behind):
 * L->R: 70 + 70 + 35 + 70 cm (all 35 cm deep, sitting directly on the oak parquet floor):
 * - 3x 005.745.88 (EKET single-door cabinet 35x35x70 cm rotated horizontally to 70x35x35 cm)
 * - 1x 605.305.77 (EKET open cube 35x35x35 cm, cap-free walnut back)
 */
const IkeaEketMediaWallGLTF = React.memo(function IkeaEketMediaWallGLTF({
  w,
  d,
  isSelected,
}: {
  w: number;
  d: number;
  isSelected: boolean;
}) {
  const cube35Gltf = useGLTF(EKET_CUBE_35X35_GLB_URL, DRACO_DECODER_PATH);
  const door70Gltf = useGLTF(EKET_DOOR_70_GLB_URL, DRACO_DECODER_PATH);
  const invalidate = useThree((s) => s.invalidate);

  const modH = 0.3504; // Flush directly on parquet floor (0 mm feet) -> total height 35.0 cm
  const baseCenterY = modH / 2;
  const wallZ = -d / 2;
  const lptRearHookOffset = 0.017; // 17 mm rear wall-rail hook setback in LPT GLBs
  const ps01BackOffset = 0.1684; // PS01 cube wood shell back sits at Z = -0.1684 (front at +0.1816)

  const { modules, mats, geos } = useMemo(() => {
    const collectedMats: THREE.MeshStandardMaterial[] = [];
    const collectedGeos: THREE.BufferGeometry[] = [];
    const cleanBack35Geo = createEketCubeCleanBackGeo(
      { uMin: 0.285, uMax: 0.525, vMin: 0.505, vMax: 0.745 },
      false,
    );
    collectedGeos.push(cleanBack35Geo);
    const x0 = -w / 2;

    const uprightPs01Rot: [number, number, number] = [0, 0, 0];
    // Horizontal rotation for 005.745.88 (35x35x70 -> 70 wide x 35 tall x 35 deep, horizontal woodgrain):
    // Rx(+90) * Ry(+90) maps local (x, y, z) -> world (+z, +x, +y)
    const lyingHorizRot: [number, number, number] = [Math.PI / 2, Math.PI / 2, 0];

    // Build 2 deduplicated EKET templates ONCE so all 4 placed modules share GPU geometries & materials
    const door70Template = cloneEketModule(door70Gltf.scene, collectedMats, collectedGeos);
    const cube35Template = cloneEketModule(cube35Gltf.scene, collectedMats, collectedGeos, {
      stripInnerCaps: true,
      uprightPs01: true,
      cleanBackGeo: cleanBack35Geo,
      cleanBackPos: [0, 0.175, -0.151],
    });

    const moduleSpecs: Array<{
      key: string;
      template: THREE.Object3D;
      x: number;
      y: number;
      z: number;
      rot: [number, number, number];
    }> = [
      // Low TV bench (depth 35 cm): 70 (lying) -> 70 (lying) -> 35 (open cube 605.305.77) -> 70 (lying)
      {
        key: 'door70-0',
        template: door70Template,
        x: x0 + 0.3509,
        y: baseCenterY,
        z: wallZ - lptRearHookOffset,
        rot: lyingHorizRot,
      },
      {
        key: 'door70-1',
        template: door70Template,
        x: x0 + 1.0518,
        y: baseCenterY,
        z: wallZ - lptRearHookOffset,
        rot: lyingHorizRot,
      },
      {
        key: 'cube35-0',
        template: cube35Template,
        x: x0 + 1.5782,
        y: 0,
        z: wallZ + ps01BackOffset,
        rot: uprightPs01Rot,
      },
      {
        key: 'door70-2',
        template: door70Template,
        x: x0 + 2.1045,
        y: baseCenterY,
        z: wallZ - lptRearHookOffset,
        rot: lyingHorizRot,
      },
    ];

    const built = moduleSpecs.map((spec) => ({
      key: spec.key,
      // Lightweight Object3D clone sharing the template's already-stripped GPU geometries & materials
      obj: spec.template.clone(true),
      x: spec.x,
      y: spec.y,
      z: spec.z,
      rot: spec.rot,
    }));

    return {
      modules: built,
      mats: collectedMats,
      geos: collectedGeos,
    };
  }, [cube35Gltf.scene, door70Gltf.scene, w, wallZ, baseCenterY]);

  useEffect(() => {
    return () => {
      mats.forEach((m) => m.dispose());
      geos.forEach((g) => g.dispose());
    };
  }, [mats, geos]);

  useEffect(() => {
    for (const m of mats) {
      m.emissive.set(isSelected ? '#D97706' : '#000000');
      m.emissiveIntensity = isSelected ? 0.14 : 0;
    }
    invalidate();
  }, [mats, isSelected, invalidate]);

  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [modules, gl, invalidate]);

  return (
    <group>
      {modules.map((m) => (
        <primitive
          key={m.key}
          object={m.obj}
          position={[m.x, m.y, m.z]}
          rotation={m.rot}
        />
      ))}
      {/* Five styled A5 hardcover books inside the open 35x35 walnut EKET cube (3 standing right + 2 stacked left) */}
      <EketCubeBooks3D position={[-w / 2 + 1.5782, 0.0172, 0]} />
    </group>
  );
});

// Module-level cached 16:9 fireplace image texture for interactive Xiaomi TV mode
let cachedTvFireplaceTex: THREE.Texture | null = null;
const tvFireplaceListeners = new Set<() => void>();

function getTvFireplaceTexture(onLoaded?: () => void): THREE.Texture {
  if (onLoaded) tvFireplaceListeners.add(onLoaded);
  if (cachedTvFireplaceTex) return cachedTvFireplaceTex;

  const loader = new THREE.TextureLoader();
  cachedTvFireplaceTex = loader.load(
    `${import.meta.env.BASE_URL}textures/tv-fireplace.webp`,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      tvFireplaceListeners.forEach((cb) => cb());
    },
  );
  cachedTvFireplaceTex.colorSpace = THREE.SRGBColorSpace;
  cachedTvFireplaceTex.anisotropy = 8;
  return cachedTvFireplaceTex;
}

/**
 * CAD-accurate 1:1 3D model of Xiaomi TV S Mini LED 55" (2025, L55MA-SPLEU) wall-mounted on VESA 300x300:
 * - Official dimensions without stand: 1226.3 x 716 x 85 mm (+ 25 mm slim wall bracket = 110 mm projection)
 * - Ultra-slim dark metallic bezel-less frame (#2C3238), 14 mm chin + center IR/sensor module
 * - Click toggles between switched-off deep obsidian anti-glare AR panel and glowing 16:9 fireplace mode
 */
const XiaomiTvSMiniLed55 = React.memo(function XiaomiTvSMiniLed55({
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
  const invalidate = useThree((s) => s.invalidate);
  const [isFireplaceOn, setIsFireplaceOn] = useState(false);

  const { frameMat, backChassisMat, bracketMat, screenMat, fireplaceMat, ledDotMat } = useMemo(() => {
    return {
      frameMat: new THREE.MeshStandardMaterial({
        color: '#2C3238',
        metalness: 0.76,
        roughness: 0.28,
        envMapIntensity: 1.45,
      }),
      backChassisMat: new THREE.MeshStandardMaterial({
        color: '#1A1D22',
        metalness: 0.18,
        roughness: 0.72,
      }),
      bracketMat: new THREE.MeshStandardMaterial({
        color: '#15181C',
        metalness: 0.65,
        roughness: 0.45,
      }),
      // Deep obsidian off-state anti-reflective QD-Mini LED glass (realistic low-glare AR coating)
      screenMat: new THREE.MeshPhysicalMaterial({
        color: '#050608',
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.26,
        clearcoatRoughness: 0.24,
        reflectivity: 0.3,
        envMapIntensity: 0.72,
      }),
      // Self-illuminated Mini-LED fireplace screen (matte high-roughness surface prevents specular self-glare)
      fireplaceMat: new THREE.MeshStandardMaterial({
        color: '#120C08',
        emissive: '#FFF2E2',
        emissiveIntensity: 0.95,
        roughness: 0.95,
        metalness: 0.0,
        envMapIntensity: 0.05,
      }),
      ledDotMat: new THREE.MeshStandardMaterial({
        color: '#CBD5E1',
        emissive: '#E2E8F0',
        emissiveIntensity: 0.55,
        roughness: 0.3,
      }),
    };
  }, []);

  useEffect(() => {
    return () => {
      frameMat.dispose();
      backChassisMat.dispose();
      bracketMat.dispose();
      screenMat.dispose();
      fireplaceMat.dispose();
      ledDotMat.dispose();
    };
  }, [frameMat, backChassisMat, bracketMat, screenMat, fireplaceMat, ledDotMat]);

  useEffect(() => {
    frameMat.emissive.set(isSelected ? '#D97706' : '#000000');
    frameMat.emissiveIntensity = isSelected ? 0.28 : 0;
    invalidate();
  }, [frameMat, isSelected, invalidate]);

  useEffect(() => {
    ledDotMat.emissiveIntensity = isFireplaceOn ? 0.0 : 0.55;
    ledDotMat.color.set(isFireplaceOn ? '#334155' : '#CBD5E1');
    if (isFireplaceOn) {
      const onLoaded = () => {
        fireplaceMat.needsUpdate = true;
        invalidate();
      };
      const tex = getTvFireplaceTexture(onLoaded);
      if (fireplaceMat.map !== tex || fireplaceMat.emissiveMap !== tex) {
        fireplaceMat.map = tex;
        fireplaceMat.emissiveMap = tex;
        fireplaceMat.needsUpdate = true;
      }
      invalidate();
      return () => {
        tvFireplaceListeners.delete(onLoaded);
      };
    }
    invalidate();
  }, [isFireplaceOn, fireplaceMat, ledDotMat, invalidate]);

  const handleTvClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta <= 5) {
      setIsFireplaceOn((prev) => !prev);
    }
    onSelect(e);
  };

  // Local Z runs from -d/2 (wall surface) to +d/2 (front screen plane)
  const wallZ = -d / 2;
  const bracketDepth = 0.025; // 25 mm slim wall mount
  const rearHousingDepth = 0.056; // 56 mm rear Mini-LED electronics box
  const bladeDepth = 0.024; // 24 mm ultra-slim outer metallic perimeter panel
  const bezelSide = 0.005; // 5 mm bezel-less left/right/top metallic border
  const chinH = 0.015; // 15 mm sleek metallic chin

  const screenW = w - bezelSide * 2;
  const screenH = h - bezelSide - chinH;
  const screenCenterY = (chinH - bezelSide) / 2;
  const frontBladeCenterZ = d / 2 - bladeDepth / 2 - 0.004;
  const rearHousingCenterZ = wallZ + bracketDepth + rearHousingDepth / 2;

  return (
    <group onClick={handleTvClick}>
      {/* 1. Slim VESA 300x300 Steel Wall Mount Bracket */}
      <mesh position={[0, 0, wallZ + 0.005]} material={bracketMat}>
        <boxGeometry args={[0.42, 0.14, 0.01]} />
      </mesh>
      {[-0.15, 0.15].map((vx, idx) => (
        <mesh
          key={`vesa-${idx}`}
          position={[vx, 0, wallZ + bracketDepth / 2 + 0.002]}
          material={bracketMat}
        >
          <boxGeometry args={[0.028, 0.34, bracketDepth]} />
        </mesh>
      ))}

      {/* 2. Stepped Rear Mini-LED Housing (inset from edges so side view shows thin blade) */}
      <RoundedBox
        args={[w - 0.13, h - 0.1, rearHousingDepth]}
        radius={0.012}
        smoothness={2}
        position={[0, -0.015, rearHousingCenterZ]}
        material={backChassisMat}
        castShadow
        receiveShadow
      />

      {/* 3. Full-Perimeter Brushed Dark-Metallic Blade Frame (1226.3 x 716 mm) */}
      <RoundedBox
        args={[w, h, bladeDepth]}
        radius={0.004}
        smoothness={2}
        position={[0, 0, frontBladeCenterZ]}
        material={frameMat}
        castShadow
        receiveShadow
      />

      {/* 4. Subtle Lower Metallic Chin Trim & Center IR / Standby Indicator Module */}
      <mesh position={[0, -h / 2 + chinH / 2, d / 2 - 0.003]} material={frameMat}>
        <boxGeometry args={[w - 0.002, chinH, 0.004]} />
      </mesh>
      <mesh position={[0, -h / 2 - 0.0045, d / 2 - 0.014]} material={backChassisMat}>
        <boxGeometry args={[0.068, 0.009, 0.016]} />
      </mesh>
      {/* Subtle tiny standby status dot under center chin */}
      <mesh position={[0, -h / 2 - 0.0045, d / 2 - 0.0055]} material={ledDotMat}>
        <boxGeometry args={[0.006, 0.0025, 0.002]} />
      </mesh>

      {/* 5. Switched-Off Anti-Glare QD-Mini LED Glass Panel */}
      <mesh position={[0, screenCenterY, d / 2 - 0.0025]} material={screenMat}>
        <boxGeometry args={[screenW, screenH, 0.003]} />
      </mesh>

      {/* 6. Interactive 16:9 Fireplace Display Plane (pure emissive, zero pointLight specular artifacts) */}
      {isFireplaceOn && (
        <mesh position={[0, screenCenterY, d / 2 - 0.0007]} material={fireplaceMat}>
          <planeGeometry args={[screenW, screenH]} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 3D Furniture Items:
 * - Built-in Wardrobes (A1-1 h=235 cm, A1-3 h=260 cm full wall, A1-5 h=250 cm)
 * - Official IKEA KIVIK 3-seat sofa `.glb` + storage ottoman `.glb`
 */
export const Furniture3D = React.memo(function Furniture3D({
  item,
  isSelected,
  maxWallHeightCm,
  brushedSilverMat,
  seamMat,
  onSelect,
}: {
  item: FurnitureItem;
  isSelected: boolean;
  maxWallHeightCm: number;
  brushedSilverMat: THREE.MeshStandardMaterial;
  seamMat: THREE.MeshStandardMaterial;
  onSelect: (id: string) => void;
}) {
  const w = item.widthCm * CM_TO_M;
  const d = item.depthCm * CM_TO_M;
  const effectiveHeightCm =
    item.kind === 'wardrobe' && maxWallHeightCm < 200
      ? Math.min(item.heightCm, maxWallHeightCm)
      : item.heightCm;
  const h = effectiveHeightCm * CM_TO_M;
  const cx = (item.x + item.widthCm / 2) * CM_TO_M;
  const cz = (item.y + item.depthCm / 2) * CM_TO_M;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(item.id);
  };

  if (item.kind === 'wardrobe') {
    const sections = item.sections ?? 3;
    const isFrontSouth = item.frontSide === 'south';
    const isFrontWest = item.frontSide === 'west';

    return (
      <group position={[cx, 0, cz]} onClick={handleClick}>
        <RoundedBox
          args={[w, h, d]}
          radius={0.008}
          smoothness={3}
          position={[0, h / 2, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color="#F2EFE8"
            roughness={0.55}
            emissive={isSelected ? '#D97706' : '#000000'}
            emissiveIntensity={isSelected ? 0.18 : 0}
          />
        </RoundedBox>

        {Array.from({ length: Math.max(0, sections - 1) }).map((_, i) => {
          const frac = (i + 1) / sections - 0.5;
          if (isFrontSouth) {
            return (
              <mesh key={i} position={[frac * w, h / 2, d / 2 + 0.002]} material={seamMat}>
                <boxGeometry args={[0.006, h - 0.04, 0.004]} />
              </mesh>
            );
          }
          if (isFrontWest) {
            return (
              <mesh key={i} position={[-w / 2 - 0.002, h / 2, frac * d]} material={seamMat}>
                <boxGeometry args={[0.004, h - 0.04, 0.006]} />
              </mesh>
            );
          }
          return null;
        })}

        {Array.from({ length: sections }).map((_, i) => {
          const centerFrac = (i + 0.5) / sections - 0.5;
          const handleH = Math.min(0.9, h * 0.45);
          const handleY = Math.min(1.05, h * 0.5);
          if (isFrontSouth) {
            return (
              <mesh
                key={`h-${i}`}
                position={[centerFrac * w + (i % 2 === 0 ? 0.18 : -0.18), handleY, d / 2 + 0.012]}
                material={brushedSilverMat}
              >
                <boxGeometry args={[0.014, handleH, 0.02]} />
              </mesh>
            );
          }
          if (isFrontWest) {
            return (
              <mesh
                key={`h-${i}`}
                position={[-w / 2 - 0.012, handleY, centerFrac * d + (i % 2 === 0 ? 0.18 : -0.18)]}
                material={brushedSilverMat}
              >
                <boxGeometry args={[0.02, handleH, 0.014]} />
              </mesh>
            );
          }
          return null;
        })}
      </group>
    );
  }

  if (item.kind === 'sofa') {
    return (
      <group position={[cx, 0, cz]} onClick={handleClick}>
        <IkeaKivikSofaGLTF isSelected={isSelected} />
        <KivikSofaPillows3D isSelected={isSelected} />
      </group>
    );
  }

  if (item.kind === 'ottoman') {
    return (
      <group position={[cx, 0, cz]} onClick={handleClick}>
        <IkeaKivikOttomanGLTF isSelected={isSelected} />
      </group>
    );
  }

  if (item.kind === 'media-wall') {
    return (
      <group position={[cx, 0, cz]} onClick={handleClick}>
        <IkeaEketMediaWallGLTF
          w={w}
          d={d}
          isSelected={isSelected}
        />
      </group>
    );
  }

  if (item.kind === 'console-shelf') {
    return (
      <group position={[cx, 0, cz]} onClick={handleClick}>
        <WalnutSofaConsole3D w={w} d={d} h={h} isSelected={isSelected} />
      </group>
    );
  }

  if (item.kind === 'rug') {
    return (
      <group position={[cx, 0, cz]}>
        <VollerslevRug3D w={w} d={d} isSelected={isSelected} onSelect={handleClick} />
      </group>
    );
  }

  if (item.kind === 'entry-mat') {
    return (
      <group position={[cx, 0, cz]} onClick={handleClick}>
        <HallwayEntryMat3D w={w} d={d} h={h} isSelected={isSelected} />
      </group>
    );
  }

  if (item.kind === 'turntable') {
    const elevM = (item.elevationCm ?? 35.0) * CM_TO_M;
    return (
      <group position={[cx, elevM, cz]}>
        <ProJectDebutPro3D
          w={w}
          d={d}
          isSelected={isSelected}
          onSelect={handleClick}
        />
      </group>
    );
  }

  if (item.kind === 'vinyl-rack') {
    const elevM = (item.elevationCm ?? 35.0) * CM_TO_M;
    return (
      <group position={[cx, elevM, cz]}>
        <VinylRecordRack3D
          w={w}
          d={d}
          isSelected={isSelected}
          onSelect={handleClick}
        />
      </group>
    );
  }

  if (item.kind === 'plant') {
    const elevM = (item.elevationCm ?? 35.0) * CM_TO_M;
    return (
      <group position={[cx, elevM, cz]}>
        {item.id.includes('pothos') ? (
          <TrailingPothosPlant3D isSelected={isSelected} onSelect={handleClick} />
        ) : (
          <YuccaPlant3D isSelected={isSelected} onSelect={handleClick} />
        )}
      </group>
    );
  }

  if (item.kind === 'xbox') {
    const elevM = (item.elevationCm ?? 35.0) * CM_TO_M;
    return (
      <group position={[cx, elevM, cz]}>
        <XboxSeriesX3D w={w} h={h} d={d} isSelected={isSelected} onSelect={handleClick} />
      </group>
    );
  }

  if (item.kind === 'speaker') {
    const elevM = (item.elevationCm ?? 35.0) * CM_TO_M;
    const role = item.id.endsWith('-left') ? 'left' : 'right';
    return (
      <group position={[cx, elevM, cz]}>
        <VulkkanoA5ArcMk23D
          w={w}
          h={h}
          d={d}
          role={role}
          isSelected={isSelected}
          onSelect={handleClick}
        />
      </group>
    );
  }

  if (item.kind === 'soundbar') {
    const elevCm = item.elevationCm ?? 35.0;
    const elevM = elevCm * CM_TO_M;
    return (
      <group position={[cx, elevM, cz]}>
        <DenonSoundbar3D
          w={w}
          h={h}
          d={d}
          wallMounted={elevCm > 40}
          isSelected={isSelected}
          onSelect={handleClick}
        />
      </group>
    );
  }

  if (item.kind === 'lamp') {
    const elevM = (item.elevationCm ?? 73.5) * CM_TO_M;
    return (
      <group position={[cx, elevM, cz]}>
        {item.id.includes('mushroom') ? (
          <SteelMushroomLamp3D isSelected={isSelected} onSelect={handleClick} />
        ) : (
          <ArstidKallarhalsLamp3D isSelected={isSelected} onSelect={handleClick} />
        )}
      </group>
    );
  }

  if (item.kind === 'decor') {
    const elevM = (item.elevationCm ?? 73.5) * CM_TO_M;
    return (
      <group position={[cx, elevM, cz]}>
        <ConsoleShelfDecor3D isSelected={isSelected} onSelect={handleClick} />
      </group>
    );
  }

  if (item.kind === 'painting') {
    const elevM = (item.elevationCm ?? 124.0) * CM_TO_M;
    return (
      <group position={[cx, elevM + h / 2, cz]}>
        <WallPainting3D w={w} h={h} d={d} isSelected={isSelected} onSelect={handleClick} />
      </group>
    );
  }

  if (item.kind === 'mirror') {
    const elevM = (item.elevationCm ?? 73.5) * CM_TO_M;
    return (
      <group position={[cx, elevM, cz]}>
        <OrganicWallMirror3D w={w} h={h} d={d} isSelected={isSelected} onSelect={handleClick} />
      </group>
    );
  }

  if (item.kind === 'laundry-cabinet') {
    return (
      <group position={[cx, 0, cz]}>
        <LaundryTowerCabinet3D
          w={w}
          d={d}
          h={item.heightCm * CM_TO_M}
          maxWallHeightCm={maxWallHeightCm}
          isSelected={isSelected}
          onSelect={handleClick}
        />
      </group>
    );
  }

  if (item.kind === 'tv') {
    const elevM = (item.elevationCm ?? 75) * CM_TO_M;
    const rotY =
      item.frontSide === 'north'
        ? Math.PI
        : item.frontSide === 'east'
          ? Math.PI / 2
          : item.frontSide === 'west'
            ? -Math.PI / 2
            : 0;
    return (
      <group position={[cx, elevM + h / 2, cz]} rotation={[0, rotY, 0]}>
        <XiaomiTvSMiniLed55 w={w} h={h} d={d} isSelected={isSelected} onSelect={handleClick} />
      </group>
    );
  }

  return null;
});
