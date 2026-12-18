import React, { useEffect, useMemo } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { createChromeStudioEnvMap } from '../textures3d';

let cachedMeteoraTexture: THREE.Texture | null = null;
let cachedDaftPunkTexture: THREE.Texture | null = null;

/**
 * Loads and caches the real Daft Punk "Random Access Memories" 600x600 album art texture
 * for the outermost right LP sleeve facing the bedroom A1-3 doorway.
 */
function getDaftPunkCoverTexture(onLoaded?: () => void): THREE.Texture {
  if (cachedDaftPunkTexture) {
    return cachedDaftPunkTexture;
  }
  const url = `${import.meta.env.BASE_URL}textures/daft-punk-ram.webp`;
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url, () => {
    tex.needsUpdate = true;
    onLoaded?.();
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedDaftPunkTexture = tex;
  return tex;
}

/**
 * Loads and caches the real Linkin Park "Meteora" 600x600 album art texture
 * for the outermost left LP sleeve facing the Pro-Ject Debut PRO turntable.
 */
function getMeteoraCoverTexture(onLoaded?: () => void): THREE.Texture {
  if (cachedMeteoraTexture) {
    return cachedMeteoraTexture;
  }
  const url = `${import.meta.env.BASE_URL}textures/linkin-park-meteora.webp`;
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url, () => {
    tex.needsUpdate = true;
    onLoaded?.();
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedMeteoraTexture = tex;
  return tex;
}

interface VinylRecordSpec {
  xCenter: number;
  thickness: number;
  height: number;
  depth: number;
  zJitter: number;
  tiltZ: number;
  colorHex: string;
}

/**
 * Relaxed, natural collection of 7 12" vinyl LPs split across the two bays of the 12 cm
 * mirror-chrome rack with collision-free 4-5 deg resting lean:
 * - Left bay (3 LPs leaning casually toward center wire), outer left: Linkin Park "Meteora"
 * - Right bay (4 LPs leaning casually toward right chrome frame), outer right: Daft Punk "RAM"
 */
function buildVinylRecordSpecs(): VinylRecordSpec[] {
  return [
    // Left bay (x in [-0.052, -0.003], parallel -4.7 deg lean)
    {
      xCenter: -0.0345,
      thickness: 0.007,
      height: 0.316,
      depth: 0.316,
      zJitter: 0.003,
      tiltZ: -0.082,
      colorHex: '#1A1714', // Linkin Park - Meteora
    },
    {
      xCenter: -0.0265,
      thickness: 0.0052,
      height: 0.314,
      depth: 0.314,
      zJitter: -0.003,
      tiltZ: -0.082,
      colorHex: '#EAE2D3',
    },
    {
      xCenter: -0.0185,
      thickness: 0.0056,
      height: 0.315,
      depth: 0.315,
      zJitter: 0.001,
      tiltZ: -0.082,
      colorHex: '#C45C3E',
    },
    // Right bay (x in [+0.003, +0.052], parallel -4.1 deg lean)
    {
      xCenter: 0.0168,
      thickness: 0.0052,
      height: 0.314,
      depth: 0.314,
      zJitter: -0.002,
      tiltZ: -0.072,
      colorHex: '#2B3A35',
    },
    {
      xCenter: 0.0235,
      thickness: 0.005,
      height: 0.315,
      depth: 0.313,
      zJitter: 0.004,
      tiltZ: -0.072,
      colorHex: '#D49A45',
    },
    {
      xCenter: 0.0305,
      thickness: 0.0056,
      height: 0.314,
      depth: 0.315,
      zJitter: -0.001,
      tiltZ: -0.072,
      colorHex: '#CBB99F',
    },
    {
      xCenter: 0.0375,
      thickness: 0.0075,
      height: 0.316,
      depth: 0.316,
      zJitter: 0.002,
      tiltZ: -0.072,
      colorHex: '#101215', // Daft Punk - Random Access Memories
    },
  ];
}

/**
 * Compact Mid-Century mirror-chrome wire desktop vinyl storage rack (12.0 x 32.0 x 32.5 cm)
 * sitting flush on the EKET TV bench right next to the Pro-Ject Debut PRO:
 * - Mirror-polished European chrome welded steel rods (studio envMap) with 1 central divider loop
 * - Populated with 7 relaxed, gently leaning 12" LP sleeves showcasing Linkin Park "Meteora"
 *   on the left face and Daft Punk "Random Access Memories" on the right face
 */
export const VinylRecordRack3D = React.memo(function VinylRecordRack3D({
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

  const recordSpecs = useMemo(() => buildVinylRecordSpecs(), []);

  const {
    chromeMat,
    padMat,
    sideFrameGeo,
    dividerGeo,
    recordMaterials,
    leftCoverMat,
    rightCoverMat,
  } = useMemo(() => {
    const onCoverLoaded = () => {
      gl.shadowMap.needsUpdate = true;
      invalidate();
    };
    const meteoraCover = getMeteoraCoverTexture(onCoverLoaded);
    const daftPunkCover = getDaftPunkCoverTexture(onCoverLoaded);
    const chromeEnvMap = createChromeStudioEnvMap();

    const chrome = new THREE.MeshStandardMaterial({
      color: '#F2F5F8',
      roughness: 0.08,
      metalness: 0.96,
      envMap: chromeEnvMap,
      envMapIntensity: 1.35,
    });
    const pad = new THREE.MeshStandardMaterial({
      color: '#101114',
      roughness: 0.9,
      metalness: 0.05,
    });

    // Smooth bent minimalist chrome side bookend frame (open architectural U-trapezoid in YZ plane)
    const halfD = d / 2 - 0.01;
    const baseY = 0.007;
    const frameTopY = 0.215;
    const sidePath = new THREE.CurvePath<THREE.Vector3>();
    const p0 = new THREE.Vector3(0, baseY, -halfD);
    const p1 = new THREE.Vector3(0, frameTopY, -halfD + 0.018);
    const p2 = new THREE.Vector3(0, frameTopY, halfD - 0.055);
    const p3 = new THREE.Vector3(0, baseY + 0.052, halfD);
    const p4 = new THREE.Vector3(0, baseY, halfD);
    sidePath.add(new THREE.LineCurve3(p0, p1));
    sidePath.add(new THREE.LineCurve3(p1, p2));
    sidePath.add(new THREE.LineCurve3(p2, p3));
    sidePath.add(new THREE.LineCurve3(p3, p4));
    const sGeo = new THREE.TubeGeometry(sidePath, 24, 0.0034, 12, false);

    // Central slim chrome divider wire loop
    const divPath = new THREE.CurvePath<THREE.Vector3>();
    const d0 = new THREE.Vector3(0, baseY, -halfD + 0.012);
    const d1 = new THREE.Vector3(0, 0.175, -halfD + 0.025);
    const d2 = new THREE.Vector3(0, 0.175, halfD - 0.07);
    const d3 = new THREE.Vector3(0, baseY, halfD - 0.015);
    divPath.add(new THREE.LineCurve3(d0, d1));
    divPath.add(new THREE.LineCurve3(d1, d2));
    divPath.add(new THREE.LineCurve3(d2, d3));
    const dGeo = new THREE.TubeGeometry(divPath, 18, 0.0022, 10, false);

    const recMats = recordSpecs.map(
      (rec) =>
        new THREE.MeshStandardMaterial({
          color: rec.colorHex,
          roughness: 0.72,
          metalness: 0.02,
          envMapIntensity: 0.4,
        }),
    );

    const lCover = new THREE.MeshStandardMaterial({
      map: meteoraCover,
      roughness: 0.58,
      metalness: 0.03,
      envMapIntensity: 0.48,
    });
    const rCover = new THREE.MeshStandardMaterial({
      map: daftPunkCover,
      roughness: 0.56,
      metalness: 0.04,
      envMapIntensity: 0.5,
    });

    return {
      chromeMat: chrome,
      padMat: pad,
      sideFrameGeo: sGeo,
      dividerGeo: dGeo,
      recordMaterials: recMats,
      leftCoverMat: lCover,
      rightCoverMat: rCover,
    };
  }, [d, recordSpecs, gl, invalidate]);

  useEffect(() => {
    return () => {
      chromeMat.dispose();
      padMat.dispose();
      sideFrameGeo.dispose();
      dividerGeo.dispose();
      recordMaterials.forEach((m) => m.dispose());
      leftCoverMat.dispose();
      rightCoverMat.dispose();
    };
  }, [chromeMat, padMat, sideFrameGeo, dividerGeo, recordMaterials, leftCoverMat, rightCoverMat]);

  useEffect(() => {
    chromeMat.emissive.set(isSelected ? '#D97706' : '#000000');
    chromeMat.emissiveIntensity = isSelected ? 0.18 : 0;
    invalidate();
  }, [chromeMat, isSelected, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  const halfW = w / 2 - 0.004;
  const halfD = d / 2 - 0.01;
  const baseBarY = 0.007;
  const recordRestY = baseBarY + 0.0038;

  const footPositions: Array<[number, number]> = [
    [-halfW, -halfD + 0.012],
    [halfW, -halfD + 0.012],
    [-halfW, halfD - 0.012],
    [halfW, halfD - 0.012],
  ];

  return (
    <group onClick={onSelect}>
      {/* 1. Four low-profile silicone protective pads under the chrome base */}
      {footPositions.map(([fx, fz], idx) => (
        <mesh key={`pad-${idx}`} position={[fx, 0.0015, fz]} material={padMat} receiveShadow>
          <cylinderGeometry args={[0.005, 0.005, 0.003, 12]} />
        </mesh>
      ))}

      {/* 2. Welded Mirror-Chrome Base Frame (front/rear/center support rods + side runners) */}
      {[-halfD, 0, halfD].map((rz, idx) => (
        <mesh
          key={`xbar-${idx}`}
          position={[0, baseBarY, rz]}
          rotation={[0, 0, Math.PI / 2]}
          material={chromeMat}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.0034, 0.0034, w - 0.008, 12]} />
        </mesh>
      ))}
      {[-halfW, halfW].map((rx, idx) => (
        <mesh
          key={`zbar-${idx}`}
          position={[rx, baseBarY, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          material={chromeMat}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.0036, 0.0036, d - 0.02, 12]} />
        </mesh>
      ))}

      {/* 3. Open Minimalist Bent Chrome Side Bookends & Rear Retaining Rails */}
      <mesh
        position={[-halfW, 0, 0]}
        geometry={sideFrameGeo}
        material={chromeMat}
        castShadow
        receiveShadow
      />
      <mesh
        position={[halfW, 0, 0]}
        geometry={sideFrameGeo}
        material={chromeMat}
        castShadow
        receiveShadow
      />
      {/* Upper rear chrome tie-bar */}
      <mesh
        position={[0, 0.215, -halfD + 0.018]}
        rotation={[0, 0, Math.PI / 2]}
        material={chromeMat}
        castShadow
      >
        <cylinderGeometry args={[0.0032, 0.0032, w - 0.008, 12]} />
      </mesh>
      {/* Mid-rear horizontal chrome brace */}
      <mesh
        position={[0, 0.112, -halfD + 0.009]}
        rotation={[0, 0, Math.PI / 2]}
        material={chromeMat}
        castShadow
      >
        <cylinderGeometry args={[0.0026, 0.0026, w - 0.008, 10]} />
      </mesh>

      {/* 4. Single Central Chrome Divider Wire Loop */}
      <mesh position={[0, 0, 0]} geometry={dividerGeo} material={chromeMat} castShadow />

      {/* 5. Curated Collection of 10 12" Vinyl LPs + 1 Box-Set (Daft Punk RAM on right outer face) */}
      {recordSpecs.map((rec, idx) => {
        const baseMat = recordMaterials[idx];
        const isFirst = idx === 0;
        const isLast = idx === recordSpecs.length - 1;
        // BoxGeometry face order: [+X (right), -X (left), +Y, -Y, +Z (front spine), -Z]
        const meshMat = isLast
          ? [rightCoverMat, baseMat, baseMat, baseMat, baseMat, baseMat]
          : isFirst
            ? [baseMat, leftCoverMat, baseMat, baseMat, baseMat, baseMat]
            : baseMat;

        return (
          <mesh
            key={`lp-${idx}`}
            position={[rec.xCenter, recordRestY + rec.height / 2, rec.zJitter]}
            rotation={[0, 0, rec.tiltZ]}
            material={meshMat}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[rec.thickness, rec.height, rec.depth]} />
          </mesh>
        );
      })}
    </group>
  );
});
