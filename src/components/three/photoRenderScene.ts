import * as THREE from 'three';

export interface PhotoRenderSunInfo {
  sunPos: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  ambientIntensity: number;
  ambientColor: string;
  hemiSky: string;
  hemiGround: string;
  horizonHex: string;
  bgHex: string;
}

export function isObjectEffectivelyVisible(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function sanitizeMaterialForClone(mat: THREE.Material): THREE.Material | null {
  // Live planar MeshReflectorMaterial uses WebGL FBO shader uniforms -> convert cleanly
  // into a pure ray-traced physical silvered mirror for WebGPU Path-Tracing
  const maybeReflector = mat as THREE.Material & { _tDiffuse?: unknown; tDiffuse?: unknown };
  if (
    mat.type === 'MeshReflectorMaterial' ||
    maybeReflector._tDiffuse !== undefined ||
    maybeReflector.tDiffuse !== undefined
  ) {
    return new THREE.MeshPhysicalMaterial({
      color: '#ECF1F6',
      metalness: 0.99,
      roughness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
    });
  }

  if (
    !(mat instanceof THREE.MeshStandardMaterial) &&
    !(mat instanceof THREE.MeshPhysicalMaterial)
  ) {
    return null;
  }

  const cloned = mat.clone();
  // Strip any WebGL RenderTarget textures AND custom WebGL envMaps so a separate WebGPU/WebGL
  // renderer never crosses contexts or reads a foreign PMREM/CanvasTexture envMap
  cloned.envMap = null;
  const texKeys = [
    'map',
    'normalMap',
    'bumpMap',
    'roughnessMap',
    'metalnessMap',
    'aoMap',
    'emissiveMap',
    'alphaMap',
  ] as const;

  for (const key of texKeys) {
    const tex = cloned[key] as (THREE.Texture & { isRenderTargetTexture?: boolean }) | null;
    if (tex && tex.isRenderTargetTexture) {
      (cloned as unknown as Record<string, unknown>)[key] = null;
    }
  }

  cloned.needsUpdate = true;
  return cloned;
}

function isThinTransparentGlazing(mat: THREE.Material | THREE.Material[]): boolean {
  const list = Array.isArray(mat) ? mat : [mat];
  return list.some(
    (m) =>
      (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) &&
      m.transparent &&
      m.opacity < 0.75,
  );
}

/**
 * Merges a uniform-color THREE.InstancedMesh into ONE single world-space BufferGeometry so
 * hundreds of instanced balcony pickets, baseboards, towel-warmer rungs, and facade elements
 * build as 1 BVH mesh instead of ~760 separate meshes (~10x faster Path-Tracer startup).
 */
function mergeUniformInstancedMeshGeometry(
  instMesh: THREE.InstancedMesh,
): THREE.BufferGeometry | null {
  const srcGeo = instMesh.geometry;
  const posAttr = srcGeo.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return null;

  const normAttr = srcGeo.getAttribute('normal');
  const uvAttr = srcGeo.getAttribute('uv');
  const srcIndex = srcGeo.getIndex();

  const vertCount = posAttr.count;
  const idxPerInst = srcIndex ? srcIndex.count : vertCount;

  // Collect active non-zero-scale instance matrices first
  const activeMatrices: THREE.Matrix4[] = [];
  const instMat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  for (let i = 0; i < instMesh.count; i++) {
    instMesh.getMatrixAt(i, instMat4);
    const combined = new THREE.Matrix4().multiplyMatrices(instMesh.matrixWorld, instMat4);
    combined.decompose(pos, quat, scale);
    if (scale.x === 0 && scale.y === 0 && scale.z === 0) continue;
    activeMatrices.push(combined);
  }

  if (activeMatrices.length === 0) return null;

  const totalVerts = activeMatrices.length * vertCount;
  const totalIndices = activeMatrices.length * idxPerInst;

  const positions = new Float32Array(totalVerts * 3);
  const normals = normAttr ? new Float32Array(totalVerts * 3) : null;
  const uvs = uvAttr ? new Float32Array(totalVerts * 2) : null;
  const indices = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

  const tmpPos = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();
  const normalMat3 = new THREE.Matrix3();

  for (let m = 0; m < activeMatrices.length; m++) {
    const mat4 = activeMatrices[m];
    const vBase = m * vertCount;
    const iBase = m * idxPerInst;

    if (normals && normAttr) {
      normalMat3.getNormalMatrix(mat4);
    }

    for (let v = 0; v < vertCount; v++) {
      tmpPos.fromBufferAttribute(posAttr, v).applyMatrix4(mat4);
      const pOff = (vBase + v) * 3;
      positions[pOff] = tmpPos.x;
      positions[pOff + 1] = tmpPos.y;
      positions[pOff + 2] = tmpPos.z;

      if (normals && normAttr) {
        tmpNorm.fromBufferAttribute(normAttr, v).applyMatrix3(normalMat3).normalize();
        normals[pOff] = tmpNorm.x;
        normals[pOff + 1] = tmpNorm.y;
        normals[pOff + 2] = tmpNorm.z;
      }

      if (uvs && uvAttr) {
        const uOff = (vBase + v) * 2;
        uvs[uOff] = uvAttr.getX(v);
        uvs[uOff + 1] = uvAttr.getY(v);
      }
    }

    if (srcIndex) {
      for (let k = 0; k < idxPerInst; k++) {
        indices[iBase + k] = vBase + srcIndex.getX(k);
      }
    } else {
      for (let k = 0; k < idxPerInst; k++) {
        indices[iBase + k] = vBase + k;
      }
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (normals) {
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  } else {
    merged.computeVertexNormals();
  }
  if (uvs) {
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds a clean, context-isolated THREE.Scene from the live R3F scene for WebGPU Path-Tracing
 * or high-resolution offline WebGL rendering:
 * - Merges uniform-color THREE.InstancedMesh (baseboards, 54+760 balcony pickets, towel-warmer
 *   rungs, facade) into 1 BufferGeometry per instanced batch (~10x faster BVH build).
 * - Expands per-instance colored InstancedMeshes individually so instanceColor is preserved.
 * - Clones visible interior PointLights so windowless rooms (bathroom A1-4, hallway A1-1) stay lit.
 * - Marks transparent window glazing with `visibleToShadowRays = false` so direct sunlight enters cleanly.
 * - Never mutates or disposes geometries/textures owned by the live R3F scene.
 */
export function buildIsolatedRenderScene(
  sourceScene: THREE.Scene,
  sunInfo: PhotoRenderSunInfo,
  envTexture: THREE.Texture | null,
  isWalkMode: boolean,
): {
  scene: THREE.Scene;
  disposableMaterials: THREE.Material[];
  disposableGeometries: THREE.BufferGeometry[];
} {
  const ptScene = new THREE.Scene();
  const disposableMaterials: THREE.Material[] = [];
  const disposableGeometries: THREE.BufferGeometry[] = [];
  const clonedGeometryMap = new Map<string, THREE.BufferGeometry>();

  const getIsolatedGeometry = (srcGeo: THREE.BufferGeometry): THREE.BufferGeometry => {
    const existing = clonedGeometryMap.get(srcGeo.uuid);
    if (existing) return existing;
    const copy = srcGeo.clone();
    clonedGeometryMap.set(srcGeo.uuid, copy);
    disposableGeometries.push(copy);
    return copy;
  };

  if (envTexture) {
    ptScene.environment = envTexture;
    ptScene.environmentIntensity = 1.0;
  }
  ptScene.background = isWalkMode && envTexture ? envTexture : new THREE.Color(sunInfo.bgHex);

  const apartmentCenter = new THREE.Vector3(4.7, 1.3, 5.2);
  const sunDir = new THREE.Vector3(
    sunInfo.sunPos[0] - apartmentCenter.x,
    sunInfo.sunPos[1] - apartmentCenter.y,
    sunInfo.sunPos[2] - apartmentCenter.z,
  ).normalize();

  if (envTexture) {
    // WebGPU Path-Tracer: physical finite circular solar disc (~1.53 deg angular diameter)
    // for natural soft architectural penumbra on floor & sofa shadows (replaces razor-sharp 0 deg sun)
    const sunDistM = 60;
    const sunDiamM = 1.6;
    const sunAreaM2 = Math.PI * (sunDiamM / 2) * (sunDiamM / 2);
    const equivSunIrradiance = sunInfo.sunIntensity * 1.25;
    const discRadiance = equivSunIrradiance * ((sunDistM * sunDistM) / sunAreaM2);

    const sunDisc = new THREE.RectAreaLight(sunInfo.sunColor, discRadiance, sunDiamM, sunDiamM);
    sunDisc.position.copy(apartmentCenter).addScaledVector(sunDir, sunDistM);
    // Orient local +Z = cross(u, v) along +sunDir so dot(toLight=+sunDir, lightNormal) = +1
    sunDisc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), sunDir);
    const sunDiscExt = sunDisc as THREE.RectAreaLight & {
      isCircular?: boolean;
      visibleToCameraRays?: boolean;
    };
    sunDiscExt.isCircular = true;
    sunDiscExt.visibleToCameraRays = false;
    sunDisc.updateMatrixWorld(true);
    ptScene.add(sunDisc);

    // Physical invisible-to-camera RectAreaLight sky portals in all 3 exterior window glass planes.
    // Living room portal sits behind the sheer curtain (x=1.96) so shadow rays pass cleanly through
    // the curtain while glossy TV reflections see the real pleated curtain instead of a white rectangle.
    const isLowWarmSun = sunInfo.sunPos[1] <= 5.5;
    const portalColor = isLowWarmSun
      ? new THREE.Color(sunInfo.hemiSky).lerp(new THREE.Color('#FFF2E2'), 0.35)
      : new THREE.Color(sunInfo.hemiSky).lerp(new THREE.Color('#D6EAFF'), 0.48);
    const daylightFactor = Math.max(0.55, Math.min(1.2, sunInfo.sunIntensity / 2.2));
    const portalSpecs = [
      // Living room A1-2 panoramic window + balcony door (behind sheer curtain plane x=2.15)
      { x: 1.96, y: 1.48, z: 4.865, w: 2.5, h: 1.7, intensity: 1.55 * daylightFactor },
      // Bedroom A1-3 exterior window
      { x: 1.98, y: 1.6, z: 1.565, w: 1.6, h: 1.46, intensity: 1.5 * daylightFactor },
      // Bedroom A1-5 exterior window
      { x: 1.98, y: 1.6, z: 8.366, w: 1.6, h: 1.46, intensity: 1.5 * daylightFactor },
    ];
    for (const p of portalSpecs) {
      const portal = new THREE.RectAreaLight(portalColor, p.intensity, p.w, p.h);
      portal.position.set(p.x, p.y, p.z);
      // Local cross(u, v) = +Z; rotateY(-PI/2) sets lightNormal = (-1, 0, 0) so light emits inward (+X)
      portal.rotation.set(0, -Math.PI / 2, 0);
      (portal as THREE.RectAreaLight & { visibleToCameraRays?: boolean }).visibleToCameraRays =
        false;
      portal.updateMatrixWorld(true);
      ptScene.add(portal);
    }
  } else {
    // Offline WebGL fallback: 4096px soft directional sun
    const sunTarget = new THREE.Object3D();
    sunTarget.position.set(4.7, 0, 5.2);
    ptScene.add(sunTarget);

    const sunLight = new THREE.DirectionalLight(sunInfo.sunColor, sunInfo.sunIntensity * 1.25);
    sunLight.position.set(...sunInfo.sunPos);
    sunLight.target = sunTarget;
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(4096, 4096);
    sunLight.shadow.camera.left = -10;
    sunLight.shadow.camera.right = 10;
    sunLight.shadow.camera.top = 10;
    sunLight.shadow.camera.bottom = -10;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 36;
    sunLight.shadow.bias = -0.0003;
    sunLight.shadow.normalBias = 0.02;
    ptScene.add(sunLight);
  }

  sourceScene.updateMatrixWorld(true);

  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const instMat4 = new THREE.Matrix4();
  const combinedMat4 = new THREE.Matrix4();
  const tmpColor = new THREE.Color();

  sourceScene.traverse((obj) => {
    if (!isObjectEffectivelyVisible(obj)) return;

    // 1. Preserve interior PointLights (bathroom A1-4, hallway A1-1, living fill)
    if (obj instanceof THREE.PointLight) {
      obj.matrixWorld.decompose(pos, quat, scale);
      const ptLight = new THREE.PointLight(
        obj.color.clone(),
        obj.intensity,
        obj.distance,
        obj.decay,
      );
      ptLight.position.copy(pos);
      ptLight.updateMatrixWorld(true);
      ptScene.add(ptLight);
      return;
    }

    if (!(obj instanceof THREE.Mesh)) return;
    if (!obj.geometry || !obj.geometry.attributes?.position) return;

    let clonedMat: THREE.Material | THREE.Material[] | null = null;
    if (Array.isArray(obj.material)) {
      const mats = obj.material
        .map((m) => sanitizeMaterialForClone(m))
        .filter((m): m is THREE.Material => m !== null);
      if (mats.length !== obj.material.length) return;
      disposableMaterials.push(...mats);
      clonedMat = mats;
    } else {
      const m = sanitizeMaterialForClone(obj.material);
      if (!m) return;
      disposableMaterials.push(m);
      clonedMat = m;
    }

    const disableShadowRays = isThinTransparentGlazing(clonedMat);

    // 2. InstancedMesh handling
    if (obj instanceof THREE.InstancedMesh) {
      // Fast path: uniform-color InstancedMesh -> 1 merged BufferGeometry (massive BVH speedup!)
      if (!obj.instanceColor && !Array.isArray(clonedMat)) {
        const mergedGeo = mergeUniformInstancedMeshGeometry(obj);
        if (mergedGeo) {
          disposableGeometries.push(mergedGeo);
          const mergedMesh = new THREE.Mesh(mergedGeo, clonedMat);
          mergedMesh.castShadow = obj.castShadow;
          mergedMesh.receiveShadow = obj.receiveShadow;
          if (disableShadowRays) {
            (mergedMesh as THREE.Object3D & { visibleToShadowRays?: boolean }).visibleToShadowRays =
              false;
          }
          mergedMesh.updateMatrixWorld(true);
          ptScene.add(mergedMesh);
        }
        return;
      }

      // Per-instance colored InstancedMesh -> individual tinted meshes sharing one isolated geometry clone
      const isolatedInstGeo = getIsolatedGeometry(obj.geometry);
      const hasInstColor = Boolean(obj.instanceColor);
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, instMat4);
        combinedMat4.multiplyMatrices(obj.matrixWorld, instMat4);
        combinedMat4.decompose(pos, quat, scale);
        if (scale.x === 0 && scale.y === 0 && scale.z === 0) continue;

        let instanceMat = clonedMat;
        if (
          hasInstColor &&
          !Array.isArray(clonedMat) &&
          (clonedMat instanceof THREE.MeshStandardMaterial ||
            clonedMat instanceof THREE.MeshPhysicalMaterial)
        ) {
          obj.getColorAt(i, tmpColor);
          const tinted = clonedMat.clone();
          tinted.color.multiply(tmpColor);
          disposableMaterials.push(tinted);
          instanceMat = tinted;
        }

        const instCopy = new THREE.Mesh(isolatedInstGeo, instanceMat);
        instCopy.position.copy(pos);
        instCopy.quaternion.copy(quat);
        instCopy.scale.copy(scale);
        instCopy.castShadow = obj.castShadow;
        instCopy.receiveShadow = obj.receiveShadow;
        if (disableShadowRays) {
          (instCopy as THREE.Object3D & { visibleToShadowRays?: boolean }).visibleToShadowRays =
            false;
        }
        instCopy.updateMatrixWorld(true);
        ptScene.add(instCopy);
      }
      return;
    }

    // 3. Regular THREE.Mesh (clones geometry so WebGPUPathTracer.setCommonAttributes never mutates live R3F VAOs)
    const meshCopy = new THREE.Mesh(getIsolatedGeometry(obj.geometry), clonedMat);
    obj.matrixWorld.decompose(pos, quat, scale);
    meshCopy.position.copy(pos);
    meshCopy.quaternion.copy(quat);
    meshCopy.scale.copy(scale);
    meshCopy.castShadow = obj.castShadow;
    meshCopy.receiveShadow = obj.receiveShadow;
    if (disableShadowRays) {
      (meshCopy as THREE.Object3D & { visibleToShadowRays?: boolean }).visibleToShadowRays = false;
    }
    meshCopy.updateMatrixWorld(true);
    ptScene.add(meshCopy);
  });

  return { scene: ptScene, disposableMaterials, disposableGeometries };
}
