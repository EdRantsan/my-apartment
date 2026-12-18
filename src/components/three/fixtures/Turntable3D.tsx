import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RoundedBox } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';

let cachedVinylTextures: {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} | null = null;

/**
 * Generates cached high-resolution concentric micro-groove PBR textures for a 12" vinyl LP
 * with track-divider specular bands and a minimalist terracotta-red audiophile center label.
 */
function getVinylRecordTextures() {
  if (cachedVinylTextures) return cachedVinylTextures;

  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size / 2;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Base jet-black vinyl & satin roughness
  cCtx.fillStyle = '#0B0C0E';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#383838';
  rCtx.fillRect(0, 0, size, size);

  // Fine concentric micro-grooves + shiny track-divider lead-out bands
  const dividerRadii = [0.965, 0.82, 0.67, 0.52, 0.405];
  for (let r = Math.round(maxR * 0.34); r < maxR; r++) {
    const rn = r / maxR;
    const isDivider = dividerRadii.some((d) => Math.abs(rn - d) < 0.011);
    const grooveWave = Math.sin(r * 2.15) * 0.5 + 0.5;

    const shade = isDivider ? 26 : Math.round(11 + grooveWave * 11);
    cCtx.strokeStyle = `rgb(${shade}, ${shade}, ${shade + 2})`;
    cCtx.lineWidth = 1.1;
    cCtx.beginPath();
    cCtx.arc(cx, cy, r, 0, Math.PI * 2);
    cCtx.stroke();

    // Dividers & deadwax are mirror-smooth (low roughness), audio grooves are satin-microgrooved
    const roughByte = isDivider ? 38 : Math.round(62 + grooveWave * 36);
    rCtx.strokeStyle = `rgb(${roughByte}, ${roughByte}, ${roughByte})`;
    rCtx.lineWidth = 1.1;
    rCtx.beginPath();
    rCtx.arc(cx, cy, r, 0, Math.PI * 2);
    rCtx.stroke();
  }

  // Subtle diagonal radial anisotropic light catch (authentic LP sheen under room lighting)
  for (let i = 0; i < 2; i++) {
    const angle = i * Math.PI + 0.65;
    const grad = cCtx.createLinearGradient(
      cx + Math.cos(angle) * maxR,
      cy + Math.sin(angle) * maxR,
      cx - Math.cos(angle) * maxR,
      cy - Math.sin(angle) * maxR,
    );
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.46, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.08)');
    grad.addColorStop(0.54, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    cCtx.fillStyle = grad;
    cCtx.beginPath();
    cCtx.arc(cx, cy, maxR * 0.98, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Minimalist warm terracotta-red center label (Ø100 mm -> 0.335 * maxR)
  const labelR = maxR * 0.335;
  cCtx.fillStyle = '#C93B2B';
  cCtx.beginPath();
  cCtx.arc(cx, cy, labelR, 0, Math.PI * 2);
  cCtx.fill();

  // Subtle matte paper roughness on label
  rCtx.fillStyle = '#D8D8D8';
  rCtx.beginPath();
  rCtx.arc(cx, cy, labelR, 0, Math.PI * 2);
  rCtx.fill();

  // Cream editorial inner ring & minimal typographic accents on label
  cCtx.strokeStyle = '#F2E9DC';
  cCtx.lineWidth = 2.2;
  cCtx.beginPath();
  cCtx.arc(cx, cy, labelR * 0.84, 0, Math.PI * 2);
  cCtx.stroke();

  cCtx.fillStyle = '#F2E9DC';
  cCtx.fillRect(cx - 24, cy - labelR * 0.62, 48, 3);
  cCtx.fillRect(cx - 16, cy + labelR * 0.56, 32, 2.5);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  cachedVinylTextures = { map, roughnessMap };
  return cachedVinylTextures;
}

/**
 * Museum-grade 1:1 CAD 3D model of Pro-Ject Debut PRO audiophile turntable (415 x 320 x 113 mm):
 * - 8-layer satin matte-black MDF plinth on 3 height-adjustable damped aluminum/TPE feet
 * - Die-cast Ø300 mm anodized platter with machined silver chamfer rim
 * - 12" micro-grooved vinyl LP with warm terracotta-red center label & signature brushed aluminum puck
 * - 8.6" one-piece carbon-aluminum tonearm with CNC nickel gimbal block, counterweight,
 *   anti-skating hanging weight, arm rest, angled slotted headshell & Pick it PRO cartridge
 * - Interactive click-to-play (33 1/3 RPM smooth platter rotation + animated tonearm swing & cue drop)
 */
export const ProJectDebutPro3D = React.memo(function ProJectDebutPro3D({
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
  const [isPlaying, setIsPlaying] = useState(false);

  const platterSpinRef = useRef<THREE.Group>(null);
  const armPivotRef = useRef<THREE.Group>(null);
  const armPitchRef = useRef<THREE.Group>(null);
  const toggleLeverRef = useRef<THREE.Mesh>(null);
  const playBlendRef = useRef(0);

  const materials = useMemo(() => {
    const vinylTex = getVinylRecordTextures();

    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#1C1E22',
      roughness: 0.42,
      metalness: 0.08,
      envMapIntensity: 0.65,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#121316',
      roughness: 0.86,
      metalness: 0.04,
    });
    const platterRimMat = new THREE.MeshStandardMaterial({
      color: '#181A1F',
      roughness: 0.34,
      metalness: 0.52,
      envMapIntensity: 0.9,
    });
    const brushedNickelMat = new THREE.MeshStandardMaterial({
      color: '#DCE0E6',
      roughness: 0.22,
      metalness: 0.92,
      envMapIntensity: 1.25,
    });
    const satinBrassMat = new THREE.MeshStandardMaterial({
      color: '#C9B38C',
      roughness: 0.28,
      metalness: 0.85,
      envMapIntensity: 1.1,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: '#22252A',
      roughness: 0.32,
      metalness: 0.38,
      envMapIntensity: 0.85,
    });
    const vinylMat = new THREE.MeshStandardMaterial({
      map: vinylTex.map,
      roughnessMap: vinylTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.08,
      envMapIntensity: 0.95,
    });
    const vinylEdgeMat = new THREE.MeshStandardMaterial({
      color: '#0D0E10',
      roughness: 0.28,
      metalness: 0.08,
    });
    const cartridgeMat = new THREE.MeshStandardMaterial({
      color: '#2B2F36',
      roughness: 0.36,
      metalness: 0.48,
    });

    return {
      plinthMat,
      rubberMat,
      platterRimMat,
      brushedNickelMat,
      satinBrassMat,
      carbonMat,
      vinylMat,
      vinylEdgeMat,
      cartridgeMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  useEffect(() => {
    materials.plinthMat.emissive.set(isSelected ? '#D97706' : '#000000');
    materials.plinthMat.emissiveIntensity = isSelected ? 0.14 : 0;
    invalidate();
  }, [materials, isSelected, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    onSelect(e);
    setIsPlaying((prev) => !prev);
    invalidate();
  };

  // Smooth 33 1/3 RPM rotation + tonearm swing & cue drop; 0 GPU frames when stopped & settled
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const target = isPlaying ? 1 : 0;
    const diff = target - playBlendRef.current;

    let dirty = false;
    if (Math.abs(diff) > 0.001) {
      playBlendRef.current += diff * Math.min(1, dt * 6.5);
      dirty = true;
    } else if (playBlendRef.current !== target) {
      playBlendRef.current = target;
      dirty = true;
    }

    const t = playBlendRef.current;
    if (armPivotRef.current) {
      // Rest angle = +0.03 rad (parked cleanly in cradle) -> Play angle = -0.45 rad (over vinyl mid-groove)
      armPivotRef.current.rotation.y = THREE.MathUtils.lerp(0.03, -0.45, t);
    }
    if (armPitchRef.current) {
      // Subtle cue lift while swinging, lowers cleanly onto record at t -> 1
      const liftArc = Math.sin(t * Math.PI) * 0.055;
      const dropPitch = THREE.MathUtils.lerp(0.0, 0.018, t) - liftArc;
      armPitchRef.current.rotation.x = dropPitch;
    }
    if (toggleLeverRef.current) {
      toggleLeverRef.current.rotation.x = THREE.MathUtils.lerp(0.0, 0.38, t);
    }

    if (platterSpinRef.current && (isPlaying || t > 0.02)) {
      // Authentic 33 1/3 RPM = 3.4906 rad/s clockwise (negative Y rotation from top view)
      platterSpinRef.current.rotation.y -= 3.4906 * t * dt;
      dirty = true;
    }

    if (dirty) {
      state.invalidate();
    }
  });

  // Key vertical elevation landmarks (meters)
  const footH = 0.017;
  const plinthH = 0.027;
  const plinthTopY = footH + plinthH; // 0.044 m
  const platterGap = 0.002;
  const platterH = 0.018;
  const platterCenterY = plinthTopY + platterGap + platterH / 2; // 0.055 m
  const platterTopY = plinthTopY + platterGap + platterH; // 0.064 m
  const vinylH = 0.0026;
  const vinylTopY = platterTopY + vinylH; // 0.0666 m

  // Horizontal layout (platter left of center, 8.6" tonearm right of center)
  const platterX = -0.046;
  const platterZ = 0.004;
  const armPivotX = 0.146;
  const armPivotZ = -0.072;

  const feetCoords: Array<[number, number]> = [
    [-w / 2 + 0.042, d / 2 - 0.045],
    [w / 2 - 0.042, d / 2 - 0.045],
    [0, -d / 2 + 0.042],
  ];

  return (
    <group onClick={handleClick}>
      {/* 1. Three Height-Adjustable Damped Aluminum/TPE Feet */}
      {feetCoords.map(([fx, fz], idx) => (
        <group key={`foot-${idx}`} position={[fx, 0, fz]}>
          {/* Bottom TPE rubber isolation pad */}
          <mesh position={[0, 0.0025, 0]} material={materials.rubberMat} castShadow receiveShadow>
            <cylinderGeometry args={[0.016, 0.0155, 0.005, 24]} />
          </mesh>
          {/* Satin brushed nickel tapered aluminum foot collar */}
          <mesh
            position={[0, 0.011, 0]}
            material={materials.brushedNickelMat}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.0145, 0.0175, 0.012, 24]} />
          </mesh>
        </group>
      ))}

      {/* 2. Satin Matte-Black 8-Layer MDF Plinth (415 x 320 x 27 mm) */}
      <RoundedBox
        args={[w, plinthH, d]}
        radius={0.0025}
        smoothness={2}
        position={[0, footH + plinthH / 2, 0]}
        material={materials.plinthMat}
        castShadow
        receiveShadow
      />

      {/* 3. Front-Left Machined Nickel Speed Toggle Switch (33 / 0 / 45) */}
      <group position={[-w / 2 + 0.032, plinthTopY, d / 2 - 0.032]}>
        <mesh position={[0, 0.0012, 0]} material={materials.brushedNickelMat} castShadow>
          <cylinderGeometry args={[0.0072, 0.0082, 0.0024, 20]} />
        </mesh>
        <mesh position={[0, 0.0028, 0]} material={materials.rubberMat}>
          <cylinderGeometry args={[0.0044, 0.0044, 0.0016, 16]} />
        </mesh>
        <mesh
          ref={toggleLeverRef}
          position={[0, 0.0078, 0]}
          material={materials.brushedNickelMat}
          castShadow
        >
          <cylinderGeometry args={[0.0017, 0.0024, 0.011, 12]} />
        </mesh>
      </group>

      {/* 4. Die-Cast Aluminum Platter (Ø300 mm) + Rotating 12" Vinyl LP + Brushed Aluminum Clamp Puck */}
      <group position={[platterX, 0, platterZ]}>
        {/* Recessed sub-platter drive spindle column */}
        <mesh position={[0, plinthTopY + platterGap / 2, 0]} material={materials.rubberMat}>
          <cylinderGeometry args={[0.055, 0.055, platterGap + 0.001, 24]} />
        </mesh>

        {/* Main anodized dark-graphite die-cast aluminum platter */}
        <mesh
          position={[0, platterCenterY, 0]}
          material={materials.platterRimMat}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.15, 0.15, platterH, 64]} />
        </mesh>

        {/* Precision machined silver bevel ring around upper platter perimeter */}
        <mesh
          position={[0, platterTopY - 0.0005, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          material={materials.brushedNickelMat}
        >
          <torusGeometry args={[0.1494, 0.0009, 8, 64]} />
        </mesh>

        {/* Rotating Vinyl LP + Signature Machined Brushed Aluminum Clamp Puck */}
        <group ref={platterSpinRef}>
          {/* 12" Vinyl LP with radial micro-grooves & terracotta-red center label */}
          <mesh
            position={[0, platterTopY + vinylH / 2, 0]}
            material={[materials.vinylEdgeMat, materials.vinylMat, materials.vinylEdgeMat]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.149, 0.149, vinylH, 64]} />
          </mesh>

          {/* Signature Pro-Ject Brushed Aluminum Record Clamp / Puck (Ø76 x 21 mm) */}
          <mesh
            position={[0, vinylTopY + 0.01, 0]}
            material={materials.brushedNickelMat}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.0375, 0.038, 0.02, 48]} />
          </mesh>
          <mesh
            position={[0, vinylTopY + 0.0205, 0]}
            material={materials.brushedNickelMat}
            castShadow
          >
            <cylinderGeometry args={[0.0358, 0.0375, 0.0014, 48]} />
          </mesh>
          {/* Central stainless spindle tip */}
          <mesh position={[0, vinylTopY + 0.0222, 0]} material={materials.brushedNickelMat}>
            <cylinderGeometry args={[0.0034, 0.0036, 0.0024, 16]} />
          </mesh>
        </group>
      </group>

      {/* 5. Precision 8.6" Carbon-Aluminum Tonearm Assembly */}
      <group position={[armPivotX, plinthTopY, armPivotZ]}>
        {/* Circular CNC nickel armboard flange */}
        <mesh position={[0, 0.0025, 0]} material={materials.brushedNickelMat} castShadow receiveShadow>
          <cylinderGeometry args={[0.027, 0.0285, 0.005, 32]} />
        </mesh>
        {/* Subtle brass VTA collar accent */}
        <mesh position={[0, 0.006, 0]} material={materials.satinBrassMat}>
          <cylinderGeometry args={[0.017, 0.018, 0.003, 24]} />
        </mesh>

        {/* Arm rest post & curved cueing cradle forward of pivot */}
        <group position={[0.006, 0, 0.095]}>
          <mesh position={[0, 0.015, 0]} material={materials.plinthMat} castShadow>
            <cylinderGeometry args={[0.0032, 0.0042, 0.03, 12]} />
          </mesh>
          <mesh position={[0, 0.031, 0]} material={materials.plinthMat}>
            <boxGeometry args={[0.012, 0.004, 0.006]} />
          </mesh>
          {/* Nickel cue lift arc bar */}
          <mesh
            position={[-0.014, 0.029, -0.024]}
            rotation={[0, 0.25, Math.PI / 2]}
            material={materials.brushedNickelMat}
          >
            <cylinderGeometry args={[0.0014, 0.0014, 0.028, 10]} />
          </mesh>
        </group>

        {/* Anti-skating wire outrigger & miniature hanging brushed nickel weight */}
        <group position={[-0.022, 0.036, -0.004]}>
          <mesh rotation={[0, 0, Math.PI / 2]} material={materials.brushedNickelMat}>
            <cylinderGeometry args={[0.001, 0.001, 0.022, 8]} />
          </mesh>
          {/* Thin monofilament line */}
          <mesh position={[-0.01, -0.011, 0]} material={materials.brushedNickelMat}>
            <cylinderGeometry args={[0.00045, 0.00045, 0.022, 6]} />
          </mesh>
          {/* Hanging anti-skating cylinder weight */}
          <mesh position={[-0.01, -0.023, 0]} material={materials.brushedNickelMat} castShadow>
            <cylinderGeometry args={[0.003, 0.003, 0.008, 12]} />
          </mesh>
        </group>

        {/* Pivoting Tonearm Gimbal + Carbon Tube + Headshell + Pick it PRO Cartridge */}
        <group ref={armPivotRef} position={[0, 0.038, 0]} rotation={[0, 0.03, 0]}>
          {/* CNC Nickel Bearing Pillar & Outer Gimbal Yoke */}
          <mesh position={[0, -0.017, 0]} material={materials.plinthMat} castShadow>
            <cylinderGeometry args={[0.012, 0.014, 0.028, 24]} />
          </mesh>
          <mesh position={[0, 0.002, 0]} material={materials.brushedNickelMat} castShadow>
            <boxGeometry args={[0.03, 0.022, 0.022]} />
          </mesh>
          {/* Brass horizontal bearing cap screws */}
          <mesh
            position={[0, 0.002, 0]}
            rotation={[0, 0, Math.PI / 2]}
            material={materials.satinBrassMat}
          >
            <cylinderGeometry args={[0.0042, 0.0042, 0.033, 16]} />
          </mesh>

          <group ref={armPitchRef}>
            {/* Rear counterweight stub & damped matte-black counterweight cylinder */}
            <mesh
              position={[0, 0, -0.028]}
              rotation={[Math.PI / 2, 0, 0]}
              material={materials.brushedNickelMat}
            >
              <cylinderGeometry args={[0.004, 0.004, 0.036, 12]} />
            </mesh>
            <mesh
              position={[0, 0, -0.04]}
              rotation={[Math.PI / 2, 0, 0]}
              material={materials.plinthMat}
              castShadow
            >
              <cylinderGeometry args={[0.0135, 0.0135, 0.023, 28]} />
            </mesh>
            {/* Tracking force nickel dial ring on front of counterweight */}
            <mesh
              position={[0, 0, -0.0275]}
              rotation={[Math.PI / 2, 0, 0]}
              material={materials.brushedNickelMat}
            >
              <cylinderGeometry args={[0.0138, 0.0138, 0.003, 28]} />
            </mesh>

            {/* Tapered 8.6" Carbon-Aluminum Tonearm Tube (206 mm) */}
            <mesh
              position={[0, 0, 0.103]}
              rotation={[Math.PI / 2, 0, 0]}
              material={materials.carbonMat}
              castShadow
            >
              <cylinderGeometry args={[0.0031, 0.0042, 0.206, 18]} />
            </mesh>

            {/* Angled Machined Aluminum Headshell (23 deg offset toward platter) + Pick it PRO Cartridge */}
            <group position={[0, -0.001, 0.205]} rotation={[0, -0.4, 0]}>
              {/* Headshell top blade */}
              <RoundedBox
                args={[0.017, 0.0035, 0.032]}
                radius={0.001}
                smoothness={2}
                position={[0, 0.001, 0.013]}
                material={materials.carbonMat}
                castShadow
              />
              {/* Delicate brushed-nickel finger lift on outer right edge */}
              <mesh
                position={[0.013, 0.0025, 0.016]}
                rotation={[0, 0, -0.25]}
                material={materials.brushedNickelMat}
              >
                <boxGeometry args={[0.012, 0.0014, 0.0022]} />
              </mesh>
              {/* Pro-Ject Pick it PRO cartridge body */}
              <mesh
                position={[0, -0.007, 0.015]}
                material={materials.cartridgeMat}
                castShadow
              >
                <boxGeometry args={[0.0145, 0.013, 0.022]} />
              </mesh>
              {/* Brushed nickel cartridge nose detail + tiny stylus */}
              <mesh position={[0, -0.009, 0.0255]} material={materials.brushedNickelMat}>
                <boxGeometry args={[0.013, 0.006, 0.0022]} />
              </mesh>
              <mesh
                position={[0, -0.0145, 0.022]}
                rotation={[0.45, 0, 0]}
                material={materials.brushedNickelMat}
              >
                <cylinderGeometry args={[0.0006, 0.0004, 0.005, 8]} />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
});
