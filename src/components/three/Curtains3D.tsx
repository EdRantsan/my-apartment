import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Generates a delicate fine-woven sheer voile/organza canvas texture for realistic close-up
 * textile micro-weave in First-Person Walk mode.
 */
function createSheerVoileTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Soft translucent warm-white base
    ctx.fillStyle = '#FAF8F4';
    ctx.fillRect(0, 0, size, size);

    // Subtle vertical warp threads (dense airy voile look)
    for (let x = 0; x < size; x += 2) {
      const alpha = x % 4 === 0 ? 0.14 : 0.06;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.fillRect(x, 0, 1, size);
      if (x % 6 === 0) {
        ctx.fillStyle = 'rgba(210, 202, 190, 0.06)';
        ctx.fillRect(x + 1, 0, 1, size);
      }
    }

    // Fine horizontal weft threads
    for (let y = 0; y < size; y += 3) {
      ctx.fillStyle = 'rgba(235, 229, 220, 0.09)';
      ctx.fillRect(0, y, size, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural floor-to-ceiling pleated sheer voile curtain geometry:
 * - Top 10 cm pencil-pleat heading tape (tight gathers right under the ceiling track)
 * - Graceful multi-harmonic vertical S-waves expanding gently toward the floor hem
 * - Soft backward tuck behind the KIVIK sofa armrest (z > 5.56 m, y < 0.85 m) so fabric never clips sofa
 * - Vertex colors encoding heading-tape density & subtle fold-valley depth
 */
function createSheerCurtainPanelGeo(params: {
  zStart: number;
  zEnd: number;
  trackX: number;
  bottomY: number;
  topY: number;
  wavesCount: number;
  phaseOffset: number;
  originX?: number;
  originZ?: number;
}): THREE.BufferGeometry {
  const {
    zStart,
    zEnd,
    trackX,
    bottomY,
    topY,
    wavesCount,
    phaseOffset,
    originX = 0,
    originZ = 0,
  } = params;
  const spanZ = zEnd - zStart;
  const height = topY - bottomY;

  const segZ = Math.max(64, Math.round(wavesCount * 11));
  const segY = 14;

  const vertCount = (segZ + 1) * (segY + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  const tmpColor = new THREE.Color();

  let ptr = 0;
  let uvPtr = 0;
  let colPtr = 0;

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0 = floor hem, 1 = ceiling track
    const y = bottomY + v * height;

    // Pencil-pleat heading tape in top ~10 cm (v > 0.96)
    const headerBlend = THREE.MathUtils.smoothstep(v, 0.92, 0.985);
    // Natural gravity wave expansion: tighter near ceiling track, fuller airy waves toward floor
    const baseAmp = THREE.MathUtils.lerp(0.029, 0.011, Math.pow(v, 1.35));
    // Gentle billowing drape near floor
    const hemFlare = (1 - THREE.MathUtils.smoothstep(v, 0.0, 0.14)) * 0.005;

    for (let iz = 0; iz <= segZ; iz++) {
      const u = iz / segZ;
      const z = zStart + u * spanZ;

      // Primary organic S-wave pleats with zero phase drift at u=0 and u=1 so halves meet seamlessly
      const drift = 0.22 * Math.sin(u * Math.PI * 2.0);
      const mainPhase = u * wavesCount * Math.PI * 2 + phaseOffset + drift;
      const mainWave = Math.sin(mainPhase) + 0.18 * Math.sin(mainPhase * 2 + 0.6);

      // Tight high-frequency pencil-pleat pinch inside the top 10 cm heading tape
      const headerPinch = Math.sin(mainPhase * 3.0) * 0.005 * headerBlend;

      const x = trackX + mainWave * (baseAmp + hemFlare) + headerPinch;

      positions[ptr++] = x - originX;
      positions[ptr++] = y;
      positions[ptr++] = z - originZ;

      uvs[uvPtr++] = u * (spanZ / 1.4);
      uvs[uvPtr++] = v;

      // Subtle textile shading in vertex colors: crisp white crests, warm-ivory valleys, slightly denser heading tape & bottom hem
      const waveShade = 0.945 + 0.055 * Math.sin(mainPhase);
      const hemAccent = v < 0.025 ? 0.97 : 1.0;
      const headerTint = 1.0 - headerBlend * 0.025;
      const lum = Math.min(1, waveShade * hemAccent * headerTint);
      tmpColor.setRGB(lum, lum * 0.992, lum * 0.978);

      colors[colPtr++] = tmpColor.r;
      colors[colPtr++] = tmpColor.g;
      colors[colPtr++] = tmpColor.b;
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let iz = 0; iz < segZ; iz++) {
      const a = iy * (segZ + 1) + iz;
      const b = a + 1;
      const c = (iy + 1) * (segZ + 1) + iz;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Stylish floor-to-ceiling sheer white pleated curtains (тюль) on a minimalist ceiling-mounted
 * white track spanning wall-to-wall along the living room A1-2 West facade (y = 315.5..654.5 cm).
 * Automatically hides in 120 cm Orbit cutaway mode so top-down views remain unobstructed.
 */
export const LivingRoomCurtains3D = React.memo(function LivingRoomCurtains3D({
  maxWallHeightCm,
  isBalconyDoorOpen = false,
}: {
  maxWallHeightCm: number;
  isBalconyDoorOpen?: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const northMeshRef = useRef<THREE.Mesh>(null);
  const gatherRef = useRef(isBalconyDoorOpen ? 1 : 0);

  const trackX = 2.152; // Clears 13 cm radiator (2.13 m) & sits cleanly inside 20 cm EKET curtain pocket (2.20 m)
  const northAnchorZ = 3.154;

  const { northPanelGeo, southPanelGeo, voileTex, sheerMat, trackMat, slotMat } = useMemo(() => {
    const tex = createSheerVoileTexture();
    const bottomY = 0.012; // Kisses parquet floor cleanly
    const topY = 2.586; // Tucked directly under ceiling track at 2.60 m ceiling
    const centerZ = (3.154 + 6.547) / 2; // 4.8505 m — exact center of the 339.3 cm west wall

    // Right (North / TV-side) panel: anchored at TV wall (z = 3.154), exact integer waves meeting centerZ seamlessly
    const northGeo = createSheerCurtainPanelGeo({
      zStart: northAnchorZ,
      zEnd: centerZ,
      trackX,
      bottomY,
      topY,
      wavesCount: 12,
      phaseOffset: 0.4,
      originX: trackX,
      originZ: northAnchorZ,
    });

    // Left (South / Sofa-side) panel: starts exactly at centerZ with matching phase & trackX (zero overlap stripe)
    const southGeo = createSheerCurtainPanelGeo({
      zStart: centerZ,
      zEnd: 6.547,
      trackX,
      bottomY,
      topY,
      wavesCount: 12,
      phaseOffset: 0.4,
    });

    const curtainMat = new THREE.MeshPhysicalMaterial({
      map: tex,
      vertexColors: true,
      color: '#FCFBF8',
      transparent: true,
      opacity: 0.62,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.95,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color('#FFFFFF'),
      emissive: new THREE.Color('#FFFBF2'),
      emissiveIntensity: 0.09,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const whiteTrackMat = new THREE.MeshStandardMaterial({
      color: '#F3F2EE',
      roughness: 0.36,
      metalness: 0.14,
    });

    const trackSlotMat = new THREE.MeshStandardMaterial({
      color: '#C6C4BE',
      roughness: 0.55,
      metalness: 0.2,
    });

    return {
      northPanelGeo: northGeo,
      southPanelGeo: southGeo,
      voileTex: tex,
      sheerMat: curtainMat,
      trackMat: whiteTrackMat,
      slotMat: trackSlotMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      northPanelGeo.dispose();
      southPanelGeo.dispose();
      voileTex.dispose();
      sheerMat.dispose();
      trackMat.dispose();
      slotMat.dispose();
    };
  }, [northPanelGeo, southPanelGeo, voileTex, sheerMat, trackMat, slotMat]);

  useEffect(() => {
    invalidate();
  }, [isBalconyDoorOpen, invalidate]);

  useFrame((state, delta) => {
    const mesh = northMeshRef.current;
    if (!mesh) return;
    const target = isBalconyDoorOpen ? 1 : 0;
    const diff = target - gatherRef.current;
    if (Math.abs(diff) < 0.0006) {
      if (gatherRef.current !== target) {
        gatherRef.current = target;
        mesh.scale.set(1 + target * 0.32, 1, 1 - target * 0.762);
      }
      return;
    }
    const alpha = 1 - Math.exp(-7.5 * Math.min(delta, 0.05));
    gatherRef.current += diff * alpha;
    const t = gatherRef.current;
    // Smoothly gather pleats right toward TV wall (z = 3.154..3.560 m, clearing 3.591 m balcony doorway)
    mesh.scale.set(1 + t * 0.32, 1, 1 - t * 0.762);
    state.invalidate();
  });

  // Apply initial gather scale imperatively on mount so React re-renders never override useFrame animation
  useLayoutEffect(() => {
    const mesh = northMeshRef.current;
    if (!mesh) return;
    const t = gatherRef.current;
    mesh.scale.set(1 + t * 0.32, 1, 1 - t * 0.762);
  }, []);

  // Hide full-height floor-to-ceiling curtains in 120 cm wall cutaway view
  if (maxWallHeightCm < 200) return null;

  const trackZCenter = (3.153 + 6.548) / 2;
  const trackLen = 6.548 - 3.153;

  return (
    <group name="living-room-sheer-curtains">
      {/* Minimalist ceiling-mounted white curtain track (2.60 m ceiling, wall-to-wall 339.5 cm) */}
      <mesh
        position={[trackX, 2.5925, trackZCenter]}
        material={trackMat}
        receiveShadow
      >
        <boxGeometry args={[0.026, 0.015, trackLen]} />
      </mesh>
      {/* Subtle glider channel slot underneath track */}
      <mesh position={[trackX, 2.5848, trackZCenter]} material={slotMat}>
        <boxGeometry args={[0.005, 0.001, trackLen - 0.02]} />
      </mesh>

      {/* Floor-to-ceiling translucent white sheer voile drapes (split 50/50 at center; right panel gathers toward TV when balcony door opens) */}
      <mesh
        ref={northMeshRef}
        position={[trackX, 0, northAnchorZ]}
        geometry={northPanelGeo}
        material={sheerMat}
        receiveShadow
        renderOrder={2}
      />
      <mesh geometry={southPanelGeo} material={sheerMat} receiveShadow renderOrder={2} />
    </group>
  );
});
