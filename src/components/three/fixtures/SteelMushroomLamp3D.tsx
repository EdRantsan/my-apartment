import React, { useEffect, useMemo, useState } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { createChromeStudioEnvMap } from '../textures3d';

/**
 * Builds the iconic Danish Mid-Century Panthella-inspired flared trumpet pedestal & slim stem
 * via smooth high-resolution LatheGeometry (height 0..24.5 cm, base Ø11.6 cm -> slim neck Ø1.7 cm).
 */
function buildTrumpetBaseGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.002),
    new THREE.Vector2(0.056, 0.002),
    new THREE.Vector2(0.058, 0.0045),
    new THREE.Vector2(0.058, 0.009),
    new THREE.Vector2(0.055, 0.015),
    new THREE.Vector2(0.046, 0.026),
    new THREE.Vector2(0.034, 0.042),
    new THREE.Vector2(0.023, 0.062),
    new THREE.Vector2(0.0155, 0.086),
    new THREE.Vector2(0.0112, 0.114),
    new THREE.Vector2(0.0092, 0.145),
    new THREE.Vector2(0.0086, 0.185),
    new THREE.Vector2(0.0086, 0.238),
    new THREE.Vector2(0.016, 0.244),
    new THREE.Vector2(0.0, 0.246),
  ];
  const geo = new THREE.LatheGeometry(pts, 48);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the smooth hemispherical spun stainless-steel mushroom dome (Ø18.5 cm, y = 16.4..29.0 cm)
 * with a clean rolled bottom lip and top crown seat for the chrome finial nut.
 */
function buildOuterDomeGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const R = 0.0925; // Ø18.5 cm
  const centerY = 0.194;
  const steps = 28;
  // Start at rolled lower lip
  pts.push(new THREE.Vector2(R - 0.0025, centerY - 0.028));
  pts.push(new THREE.Vector2(R, centerY - 0.024));
  // Smooth organic slightly flattened hemisphere up to crown
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const phi = -0.22 + t * (Math.PI / 2 + 0.22); // slightly below equator up to zenith
    const r = Math.max(0.008, Math.cos(phi) * R);
    const y = centerY + Math.sin(phi) * (R * 1.03);
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 56);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the inner satin-white reflective enamel dome surface so warm 2700K light
 * reflects downward cleanly across the trumpet stem and walnut console shelf.
 */
function buildInnerDomeGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const R = 0.0895;
  const centerY = 0.194;
  const steps = 22;
  // Reverse order (zenith -> bottom lip) so outward normals point INWARD toward the bulb/room
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const phi = -0.2 + t * (Math.PI / 2 + 0.2);
    const r = Math.max(0.006, Math.cos(phi) * R);
    const y = centerY + Math.sin(phi) * (R * 1.01);
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 48);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Designer brushed stainless-steel mushroom table lamp (Panthella 160-inspired silhouette,
 * Ø18.5 × 30.0 cm) for the right end of the walnut behind-the-sofa console shelf.
 * Starts OFF by default; clicking toggles warm 2700K downlight inside the enameled dome.
 */
export const SteelMushroomLamp3D = React.memo(function SteelMushroomLamp3D({
  onSelect,
}: {
  isSelected?: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const { gl, invalidate } = useThree();
  const [isLit, setIsLit] = useState(false);

  const {
    baseGeo,
    outerDomeGeo,
    innerDomeGeo,
    padGeo,
    diffuserGeo,
    finialGeo,
    steelMat,
    innerEnamelMat,
    diffuserMat,
    padMat,
  } = useMemo(() => {
    const chromeEnvMap = createChromeStudioEnvMap();

    return {
      baseGeo: buildTrumpetBaseGeometry(),
      outerDomeGeo: buildOuterDomeGeometry(),
      innerDomeGeo: buildInnerDomeGeometry(),
      padGeo: new THREE.CylinderGeometry(0.055, 0.055, 0.002, 36),
      diffuserGeo: new THREE.SphereGeometry(0.032, 24, 16),
      finialGeo: new THREE.SphereGeometry(0.0095, 24, 16),
      steelMat: new THREE.MeshStandardMaterial({
        color: '#BEC6D0',
        metalness: 0.93,
        roughness: 0.19,
        envMap: chromeEnvMap,
        envMapIntensity: 0.84,
      }),
      innerEnamelMat: new THREE.MeshStandardMaterial({
        color: '#F4F1EA',
        emissive: new THREE.Color('#FFBE6B'),
        emissiveIntensity: 0.0,
        roughness: 0.38,
        metalness: 0.04,
      }),
      diffuserMat: new THREE.MeshStandardMaterial({
        color: '#FAF7F0',
        emissive: new THREE.Color('#FFD996'),
        emissiveIntensity: 0.0,
        roughness: 0.25,
        metalness: 0.0,
      }),
      padMat: new THREE.MeshStandardMaterial({
        color: '#191B1F',
        roughness: 0.94,
        metalness: 0.0,
      }),
    };
  }, []);

  useEffect(() => {
    return () => {
      baseGeo.dispose();
      outerDomeGeo.dispose();
      innerDomeGeo.dispose();
      padGeo.dispose();
      diffuserGeo.dispose();
      finialGeo.dispose();
      steelMat.dispose();
      innerEnamelMat.dispose();
      diffuserMat.dispose();
      padMat.dispose();
    };
  }, [
    baseGeo,
    outerDomeGeo,
    innerDomeGeo,
    padGeo,
    diffuserGeo,
    finialGeo,
    steelMat,
    innerEnamelMat,
    diffuserMat,
    padMat,
  ]);

  useEffect(() => {
    innerEnamelMat.emissiveIntensity = isLit ? 0.95 : 0.0;
    diffuserMat.emissiveIntensity = isLit ? 1.55 : 0.0;
    innerEnamelMat.needsUpdate = true;
    diffuserMat.needsUpdate = true;
    invalidate();
  }, [isLit, innerEnamelMat, diffuserMat, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta <= 5) {
      setIsLit((prev) => !prev);
    }
    onSelect(e);
  };

  return (
    <group onClick={handleClick}>
      {/* Soft dark felt base pad */}
      <mesh position={[0, 0.001, 0]} geometry={padGeo} material={padMat} receiveShadow />

      {/* Flared brushed stainless-steel trumpet pedestal & slim stem */}
      <mesh geometry={baseGeo} material={steelMat} castShadow receiveShadow />

      {/* Smooth hemispherical stainless-steel mushroom dome (Ø18.5 cm) */}
      <mesh geometry={outerDomeGeo} material={steelMat} castShadow receiveShadow />

      {/* Reflective satin-white inner enamel dome */}
      <mesh geometry={innerDomeGeo} material={innerEnamelMat} />

      {/* Frosted opal bulb diffuser nestled under the dome */}
      <mesh position={[0, 0.214, 0]} scale={[1, 0.82, 1]} geometry={diffuserGeo} material={diffuserMat} />

      {/* Signature Panthella polished stainless-steel spherical crown nut at apex */}
      <mesh position={[0, 0.292, 0]} scale={[1, 0.85, 1]} geometry={finialGeo} material={steelMat} castShadow />

      {/* Warm 2700K localized downlight spilling down the trumpet stem & walnut shelf when ON */}
      {isLit && (
        <pointLight
          position={[0, 0.145, 0]}
          color="#FFC87A"
          intensity={1.15}
          distance={1.8}
          decay={2}
        />
      )}
    </group>
  );
});
