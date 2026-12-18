import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildIsolatedRenderScene, type PhotoRenderSunInfo } from './photoRenderScene';

const SAMPLE_SUN: PhotoRenderSunInfo = {
  sunPos: [10, 12, 8],
  sunColor: '#FFE9C8',
  sunIntensity: 2.05,
  ambientIntensity: 0.34,
  ambientColor: '#FFF9F0',
  hemiSky: '#FFF3E2',
  hemiGround: '#EFE8DC',
  horizonHex: '#EBE2D6',
  bgHex: '#EFECE4',
};

describe('buildIsolatedRenderScene for GPU Path-Tracer', () => {
  it('merges uniform-color InstancedMesh into ONE single world-space BufferGeometry for fast BVH build', () => {
    const src = new THREE.Scene();
    const parent = new THREE.Group();
    parent.position.set(1, 0, 2);

    const geo = new THREE.BoxGeometry(0.1, 1.0, 0.1);
    const mat = new THREE.MeshStandardMaterial({ color: '#2B3036' });
    const inst = new THREE.InstancedMesh(geo, mat, 4);

    const dummy = new THREE.Object3D();
    [0, 1, 2, 3].forEach((i) => {
      dummy.position.set(i * 0.5, 0.5, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;

    parent.add(inst);
    src.add(parent);

    const { scene, disposableMaterials, disposableGeometries } = buildIsolatedRenderScene(
      src,
      SAMPLE_SUN,
      null,
      true,
    );

    const meshes = scene.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);
    expect(meshes.length).toBe(1);
    expect(disposableGeometries.length).toBe(1);
    // 4 box instances * 24 vertices per BoxGeometry = 96 vertices total
    expect(meshes[0].geometry.getAttribute('position').count).toBe(geo.getAttribute('position').count * 4);
    meshes[0].geometry.computeBoundingBox();
    expect(meshes[0].geometry.boundingBox!.min.x).toBeCloseTo(0.95, 2);
    expect(meshes[0].geometry.boundingBox!.max.x).toBeCloseTo(2.55, 2);

    disposableMaterials.forEach((m) => m.dispose());
    disposableGeometries.forEach((g) => g.dispose());
    geo.dispose();
    mat.dispose();
  });

  it('expands per-instance colored InstancedMesh into individual tinted meshes', () => {
    const src = new THREE.Scene();
    const parent = new THREE.Group();
    parent.position.set(1, 0, 2);

    const geo = new THREE.BoxGeometry(0.1, 1.0, 0.1);
    const mat = new THREE.MeshStandardMaterial({ color: '#FFFFFF' });
    const inst = new THREE.InstancedMesh(geo, mat, 3);

    const dummy = new THREE.Object3D();
    [0, 1, 2].forEach((i) => {
      dummy.position.set(i * 0.5, 0.5, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, new THREE.Color(i === 0 ? '#FF0000' : '#00FF00'));
    });
    inst.instanceMatrix.needsUpdate = true;

    parent.add(inst);
    src.add(parent);

    const { scene, disposableMaterials, disposableGeometries } = buildIsolatedRenderScene(
      src,
      SAMPLE_SUN,
      null,
      true,
    );

    const meshes = scene.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);
    expect(meshes.length).toBe(3);
    expect(meshes.map((m) => Number(m.position.x.toFixed(2)))).toEqual([1, 1.5, 2]);
    expect(meshes.every((m) => Math.abs(m.position.z - 2) < 1e-4)).toBe(true);

    disposableMaterials.forEach((m) => m.dispose());
    disposableGeometries.forEach((g) => g.dispose());
    geo.dispose();
    mat.dispose();
  });

  it('clones visible interior PointLights and skips hidden ones', () => {
    const src = new THREE.Scene();
    const visibleLight = new THREE.PointLight('#FFF5E4', 1.4, 8, 2);
    visibleLight.position.set(6.5, 2.25, 8.8);
    src.add(visibleLight);

    const hiddenGroup = new THREE.Group();
    hiddenGroup.visible = false;
    const hiddenLight = new THREE.PointLight('#FFFFFF', 2.0, 5, 2);
    hiddenGroup.add(hiddenLight);
    src.add(hiddenGroup);

    const { scene } = buildIsolatedRenderScene(src, SAMPLE_SUN, null, true);
    const pointLights = scene.children.filter(
      (c): c is THREE.PointLight => c instanceof THREE.PointLight,
    );
    expect(pointLights.length).toBe(1);
    expect(pointLights[0].position.x).toBeCloseTo(6.5, 3);
    expect(pointLights[0].intensity).toBeCloseTo(1.4, 3);
  });

  it('marks transparent window glass with visibleToShadowRays = false so sunlight passes through', () => {
    const src = new THREE.Scene();
    const geo = new THREE.PlaneGeometry(1.5, 1.8);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#DCEAF2',
      transparent: true,
      opacity: 0.34,
    });
    const glassMesh = new THREE.Mesh(geo, glassMat);
    src.add(glassMesh);

    const { scene, disposableMaterials } = buildIsolatedRenderScene(src, SAMPLE_SUN, null, true);
    const clonedGlass = scene.children.find((c): c is THREE.Mesh => c instanceof THREE.Mesh) as
      | (THREE.Mesh & { visibleToShadowRays?: boolean })
      | undefined;

    expect(clonedGlass).toBeDefined();
    expect(clonedGlass?.visibleToShadowRays).toBe(false);

    disposableMaterials.forEach((m) => m.dispose());
    geo.dispose();
    glassMat.dispose();
  });

  it('adds a soft circular solar disc + 3 inward-facing window portals for WebGPU Path-Tracer', () => {
    const src = new THREE.Scene();
    const envTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);

    const { scene: ptScene } = buildIsolatedRenderScene(src, SAMPLE_SUN, envTex, true);
    const areaLights = ptScene.children.filter(
      (c): c is THREE.RectAreaLight & { isCircular?: boolean; visibleToCameraRays?: boolean } =>
        c instanceof THREE.RectAreaLight,
    );
    const sunDiscs = areaLights.filter((l) => l.isCircular);
    const portals = areaLights.filter((l) => !l.isCircular);

    expect(sunDiscs.length).toBe(1);
    expect(sunDiscs[0].visibleToCameraRays).toBe(false);
    expect(portals.length).toBe(3);

    // Every window portal must be invisible to camera rays and orient cross(u, v) toward -X so it emits inward (+X)
    const u = new THREE.Vector3();
    const v = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const q = new THREE.Quaternion();
    for (const p of portals) {
      expect(p.visibleToCameraRays).toBe(false);
      p.getWorldQuaternion(q);
      u.set(p.width, 0, 0).applyQuaternion(q);
      v.set(0, p.height, 0).applyQuaternion(q);
      normal.crossVectors(u, v).normalize();
      expect(normal.x).toBeCloseTo(-1, 4);
      expect(Math.abs(normal.y)).toBeLessThan(1e-4);
      expect(Math.abs(normal.z)).toBeLessThan(1e-4);
    }

    // WebGL fallback (envTexture === null) should use DirectionalLight instead of RectAreaLights
    const { scene: glScene } = buildIsolatedRenderScene(src, SAMPLE_SUN, null, true);
    const fallbackAreaLights = glScene.children.filter((c) => c instanceof THREE.RectAreaLight);
    const fallbackDirLights = glScene.children.filter((c) => c instanceof THREE.DirectionalLight);
    expect(fallbackAreaLights.length).toBe(0);
    expect(fallbackDirLights.length).toBe(1);

    envTex.dispose();
  });

  it('clones BufferGeometries and strips custom WebGL envMaps so Path-Tracer never mutates the live R3F scene', () => {
    const src = new THREE.Scene();
    const srcGeo = new THREE.BoxGeometry(1, 1, 1);
    const chromeEnv = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const srcMat = new THREE.MeshStandardMaterial({
      color: '#DCE0E6',
      metalness: 0.95,
      envMap: chromeEnv,
    });
    const meshA = new THREE.Mesh(srcGeo, srcMat);
    const meshB = new THREE.Mesh(srcGeo, srcMat);
    src.add(meshA, meshB);

    const { scene, disposableMaterials, disposableGeometries } = buildIsolatedRenderScene(
      src,
      SAMPLE_SUN,
      null,
      true,
    );

    const clonedMeshes = scene.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);
    expect(clonedMeshes.length).toBe(2);
    // Cloned geometry must be distinct from live R3F geometry, yet deduplicated across identical source geometries
    expect(clonedMeshes[0].geometry).not.toBe(srcGeo);
    expect(clonedMeshes[0].geometry).toBe(clonedMeshes[1].geometry);
    expect(disposableGeometries).toContain(clonedMeshes[0].geometry);

    // Mutating the isolated geometry (like WebGPUPathTracer.setCommonAttributes) must never affect live R3F geometry
    clonedMeshes[0].geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(96), 4));
    expect(srcGeo.getAttribute('color')).toBeUndefined();

    // Custom WebGL envMap must be stripped so WebGPURenderer never crosses graphics contexts
    const clonedMat = clonedMeshes[0].material as THREE.MeshStandardMaterial;
    expect(clonedMat.envMap).toBeNull();
    expect(srcMat.envMap).toBe(chromeEnv);

    // Live planar MeshReflectorMaterial must be sanitized into a pure physical mirror for WebGPU Path-Tracer
    const mirrorSrc = new THREE.Scene();
    const mirrorGeo = new THREE.PlaneGeometry(0.36, 0.56);
    const fakeReflector = new THREE.MeshStandardMaterial({ color: '#DDE4EC' }) as THREE.MeshStandardMaterial & {
      _tDiffuse?: unknown;
    };
    fakeReflector._tDiffuse = { value: null };
    mirrorSrc.add(new THREE.Mesh(mirrorGeo, fakeReflector));
    const {
      scene: mirrorPtScene,
      disposableMaterials: mirrorMats,
      disposableGeometries: mirrorGeos,
    } = buildIsolatedRenderScene(mirrorSrc, SAMPLE_SUN, null, true);
    const clonedMirrorMesh = mirrorPtScene.children.find((c): c is THREE.Mesh => c instanceof THREE.Mesh);
    const clonedMirrorMat = clonedMirrorMesh?.material as THREE.MeshPhysicalMaterial;
    expect(clonedMirrorMat).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect(clonedMirrorMat.metalness).toBeGreaterThanOrEqual(0.98);
    expect(clonedMirrorMat.roughness).toBeLessThanOrEqual(0.03);

    mirrorMats.forEach((m) => m.dispose());
    mirrorGeos.forEach((g) => g.dispose());
    mirrorGeo.dispose();
    fakeReflector.dispose();

    disposableMaterials.forEach((m) => m.dispose());
    disposableGeometries.forEach((g) => g.dispose());
    srcGeo.dispose();
    srcMat.dispose();
    chromeEnv.dispose();
  });
});
