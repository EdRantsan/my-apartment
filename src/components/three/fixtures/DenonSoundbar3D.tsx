import React, { useEffect, useMemo, useState } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';

interface CachedFabricPbr {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

let cachedFabricPbr: CachedFabricPbr | null = null;
let cachedDenonLogoTex: THREE.CanvasTexture | null = null;

function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Generates a fine, seamless 256x256 dark charcoal-heather acoustic grille fabric texture
 * (`map` + Sobel `normalMap`) matched to Denon DHT-S218 product photography.
 */
function getSoundbarFabricPbr(): CachedFabricPbr {
  if (cachedFabricPbr) return cachedFabricPbr;

  const S = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = S;
  cCanvas.height = S;
  const cCtx = cCanvas.getContext('2d')!;

  const nCanvas = document.createElement('canvas');
  nCanvas.width = S;
  nCanvas.height = S;
  const nCtx = nCanvas.getContext('2d')!;

  const cImg = cCtx.createImageData(S, S);
  const cDst = cImg.data;
  const hField = new Float32Array(S * S);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = y * S + x;
      const wx = Math.sin(x * Math.PI * 0.5);
      const wy = Math.sin(y * Math.PI * 0.5);
      const weave = ((x >> 1) + (y >> 1)) % 2 === 0 ? wx * 0.6 + wy * 0.4 : wy * 0.6 + wx * 0.4;
      const heather = (hash2(x >> 1, y >> 1, 71) - 0.5) * 18;
      const micro = (hash2(x, y, 137) - 0.5) * 9;

      const base = 36 + weave * 8 + heather + micro;
      const r = Math.max(16, Math.min(72, Math.round(base)));
      const g = Math.max(17, Math.min(75, Math.round(base + 1.5)));
      const b = Math.max(20, Math.min(82, Math.round(base + 4)));

      const p = idx * 4;
      cDst[p] = r;
      cDst[p + 1] = g;
      cDst[p + 2] = b;
      cDst[p + 3] = 255;

      hField[idx] = Math.max(0, Math.min(1, 0.5 + weave * 0.25 + micro * 0.01));
    }
  }
  cCtx.putImageData(cImg, 0, 0);

  const nImg = nCtx.createImageData(S, S);
  const nDst = nImg.data;
  const strength = 2.4;
  const sample = (sx: number, sy: number) => hField[((sy + S) % S) * S + ((sx + S) % S)];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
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
      const p = (y * S + x) * 4;
      nDst[p] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      nDst[p + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      nDst[p + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      nDst[p + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 4;

  cachedFabricPbr = { map, normalMap };
  return cachedFabricPbr;
}

/**
 * Generates the crisp metallic-silver "DENON" front logo emblem centered on the fabric grille.
 */
function getDenonLogoTexture(): THREE.CanvasTexture {
  if (cachedDenonLogoTex) return cachedDenonLogoTex;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#E5E7EB';
  ctx.font = '700 36px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DENON', 128, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedDenonLogoTex = tex;
  return tex;
}

/**
 * Rounded-rectangle cross-section in local (z, y) coordinates.
 * After rotateY(-PI/2): Shape X -> World +Z (front), Shape Y -> World +Y, Extrude Z -> World -X.
 */
function createProfileRect(zMin: number, zMax: number, yMin: number, yMax: number, r: number): THREE.Shape {
  const rr = Math.min(r, (zMax - zMin) * 0.45, (yMax - yMin) * 0.45);
  const s = new THREE.Shape();
  s.moveTo(zMin + rr, yMin);
  s.lineTo(zMax - rr, yMin);
  s.absarc(zMax - rr, yMin + rr, rr, -Math.PI / 2, 0, false);
  s.lineTo(zMax, yMax - rr);
  s.absarc(zMax - rr, yMax - rr, rr, 0, Math.PI / 2, false);
  s.lineTo(zMin + rr, yMax);
  s.absarc(zMin + rr, yMax - rr, rr, Math.PI / 2, Math.PI, false);
  s.lineTo(zMin, yMin + rr);
  s.absarc(zMin + rr, yMin + rr, rr, Math.PI, Math.PI * 1.5, false);
  s.closePath();
  return s;
}

/**
 * Builds a C-shaped hollow cross-section for the outer 26 mm soundbar ends so the recessed
 * 24 mm flared bass-reflex ports are genuinely hollow (zero solid wall blocking the port!).
 */
function createHollowFabricEndProfile(zSplit: number, hd: number, bodyH: number, portZ1: number, portY0: number, portY1: number): THREE.Shape {
  const r = 0.0095;
  const s = new THREE.Shape();
  s.moveTo(zSplit, 0);
  s.lineTo(hd - r, 0);
  s.absarc(hd - r, r, r, -Math.PI / 2, 0, false);
  s.lineTo(hd, bodyH - r);
  s.absarc(hd - r, bodyH - r, r, 0, Math.PI / 2, false);
  s.lineTo(zSplit, bodyH);
  s.lineTo(zSplit, portY1);
  s.lineTo(portZ1, portY1);
  s.lineTo(portZ1, portY0);
  s.lineTo(zSplit, portY0);
  s.closePath();
  return s;
}

function createHollowPolymerEndProfile(hd: number, zSplit: number, bodyH: number, portZ0: number, portY0: number, portY1: number): THREE.Shape {
  const r = 0.0085;
  const s = new THREE.Shape();
  s.moveTo(zSplit, portY0);
  s.lineTo(portZ0, portY0);
  s.lineTo(portZ0, portY1);
  s.lineTo(zSplit, portY1);
  s.lineTo(zSplit, bodyH - 0.0004);
  s.lineTo(-hd + r, bodyH - 0.0004);
  s.absarc(-hd + r, bodyH - 0.0004 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-hd, 0.0005 + r);
  s.absarc(-hd + r, 0.0005 + r, r, Math.PI, Math.PI * 1.5, false);
  s.lineTo(zSplit, 0.0005);
  s.closePath();
  return s;
}

function applyBoxWorldUVs(geo: THREE.BufferGeometry, tileM: number): void {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    if (ay > 0.65) {
      uv.setXY(i, px / tileM, pz / tileM);
    } else if (ax > 0.65) {
      uv.setXY(i, pz / tileM, py / tileM);
    } else {
      uv.setXY(i, px / tileM, py / tileM);
    }
  }
  uv.needsUpdate = true;
}

/**
 * Builds the signature Denon DHT-S218 pierced side bass-reflex endcap plate (4 mm thick along X).
 */
function buildSideEndcapGeo(
  d: number,
  bodyH: number,
  portZ0: number,
  portZ1: number,
  portY0: number,
  portY1: number,
): THREE.ExtrudeGeometry {
  const hd = d / 2;
  const outer = createProfileRect(-hd + 0.0015, hd - 0.0015, 0.0015, bodyH - 0.0015, 0.0085);

  const pr = 0.004;
  const hole = new THREE.Path();
  hole.moveTo(portZ0 + pr, portY0);
  hole.lineTo(portZ1 - pr, portY0);
  hole.absarc(portZ1 - pr, portY0 + pr, pr, -Math.PI / 2, 0, false);
  hole.lineTo(portZ1, portY1 - pr);
  hole.absarc(portZ1 - pr, portY1 - pr, pr, 0, Math.PI / 2, false);
  hole.lineTo(portZ0 + pr, portY1);
  hole.absarc(portZ0 + pr, portY1 - pr, pr, Math.PI / 2, Math.PI, false);
  hole.lineTo(portZ0, portY0 + pr);
  hole.absarc(portZ0 + pr, portY0 + pr, pr, Math.PI, Math.PI * 1.5, false);
  hole.closePath();
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.003,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0008,
    bevelSegments: 2,
    curveSegments: 16,
  });
  // rotateY(-PI/2) keeps Shape X -> World +Z (front) consistent with main body; extrude goes along -X
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the 4 flared trapezoidal bass-reflex funnel walls tapering 24 mm inward from the
 * pierced side endcap into the hollow end cavity (matches the iconic angled Denon port).
 */
function buildFlaredPortTunnelGeo(
  portZ0: number,
  portZ1: number,
  portY0: number,
  portY1: number,
  bodyH: number,
): THREE.BufferGeometry {
  // Asymmetric inner throat: wider steep chamfer at the rear (-Z), crisp taper on top/bottom/front
  const iZ0 = -0.006;
  const iZ1 = 0.025;
  const iY0 = 0.017;
  const iY1 = bodyH - 0.018;
  const depth = -0.024;

  const positions = new Float32Array([
    // Top flared wall
    0, portY1, portZ0,   0, portY1, portZ1,   depth, iY1, iZ1,
    0, portY1, portZ0,   depth, iY1, iZ1,     depth, iY1, iZ0,
    // Bottom flared wall (catches soft room highlight just like Denon photo!)
    0, portY0, portZ1,   0, portY0, portZ0,   depth, iY0, iZ0,
    0, portY0, portZ1,   depth, iY0, iZ0,     depth, iY0, iZ1,
    // Front flared wall (+Z)
    0, portY1, portZ1,   0, portY0, portZ1,   depth, iY0, iZ1,
    0, portY1, portZ1,   depth, iY0, iZ1,     depth, iY1, iZ1,
    // Rear wide steep chamfer wall (-Z, signature visual feature on photo)
    0, portY0, portZ0,   0, portY1, portZ0,   depth, iY1, iZ0,
    0, portY0, portZ0,   depth, iY1, iZ0,     depth, iY0, iZ0,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Museum-grade 1:1 CAD 3D model of Denon DHT-S218 Dolby Atmos 2.1 Soundbar (890 x 120 x 67 mm):
 * - Dual-material low-profile enclosure: charcoal-heather acoustic fabric wrapping front & front-top
 *   + smooth satin matte-graphite polymer rear-top strip and back shell
 * - Truly hollow 26 mm end sleeves + pierced endcaps + 24 mm deep flared trapezoidal bass-reflex ports
 * - 5 round top control buttons centered along the fabric/polymer transition seam
 * - Crisp metallic-silver DENON front wordmark + subtle click-togglable power LED under grille
 * - 4 low-profile rubber feet + recessed rear HDMI eARC / Optical / Power port bay
 */
export const DenonSoundbar3D = React.memo(function DenonSoundbar3D({
  w,
  h,
  d,
  wallMounted = false,
  isSelected,
  onSelect,
}: {
  w: number;
  h: number;
  d: number;
  wallMounted?: boolean;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const { gl, invalidate } = useThree();
  const [isPoweredOn, setIsPoweredOn] = useState(true);

  const footH = wallMounted ? 0 : 0.0025;
  const bodyH = h - footH; // 67 mm wall-mounted / 64.5 mm tabletop
  const hd = d / 2; // 60 mm
  const halfW = w / 2; // 445 mm
  const endSleeveLen = 0.026; // 26 mm hollow end sleeves for genuine 24 mm deep side bass ports

  const portZ0 = -0.028;
  const portZ1 = 0.032;
  const portY0 = 0.011;
  const portY1 = bodyH - 0.012;

  const {
    fabricCenterGeo,
    polymerCenterGeo,
    fabricEndGeo,
    polymerEndGeo,
    endcapGeo,
    portTunnelGeo,
    fabricMat,
    polymerMat,
    endcapMat,
    portDarkMat,
    btnMat,
    btnRimMat,
    logoMat,
    ledMat,
    footMat,
  } = useMemo(() => {
    const fabPbr = getSoundbarFabricPbr();
    const logoTex = getDenonLogoTexture();

    const centerSpan = w - endSleeveLen * 2;
    const zSplitFab = -0.006;
    const zSplitPoly = -0.002;

    // 1a. Solid Center Dual-Material Core (X in [-halfW+26mm .. +halfW-26mm])
    const fabCenterShape = createProfileRect(zSplitFab, hd, 0, bodyH, 0.0095);
    const fcGeo = new THREE.ExtrudeGeometry(fabCenterShape, {
      depth: centerSpan,
      bevelEnabled: false,
      curveSegments: 16,
    });
    fcGeo.translate(0, 0, -centerSpan / 2);
    fcGeo.rotateY(-Math.PI / 2);
    fcGeo.computeVertexNormals();
    applyBoxWorldUVs(fcGeo, 0.085);

    const polyCenterShape = createProfileRect(-hd, zSplitPoly, 0.0005, bodyH - 0.0004, 0.0085);
    const pcGeo = new THREE.ExtrudeGeometry(polyCenterShape, {
      depth: centerSpan,
      bevelEnabled: false,
      curveSegments: 16,
    });
    pcGeo.translate(0, 0, -centerSpan / 2);
    pcGeo.rotateY(-Math.PI / 2);
    pcGeo.computeVertexNormals();

    // 1b. Hollow 26 mm End Sleeves (allows genuine 24 mm recessed bass-reflex port tunnels!)
    const fabEndShape = createHollowFabricEndProfile(zSplitFab, hd, bodyH, portZ1, portY0, portY1);
    const feGeo = new THREE.ExtrudeGeometry(fabEndShape, {
      depth: endSleeveLen,
      bevelEnabled: false,
      curveSegments: 16,
    });
    // Extrude runs 0..endSleeveLen along +Z -> after rotateY(-PI/2) runs 0..-endSleeveLen along -X
    feGeo.rotateY(-Math.PI / 2);
    feGeo.computeVertexNormals();
    applyBoxWorldUVs(feGeo, 0.085);

    const polyEndShape = createHollowPolymerEndProfile(hd, zSplitPoly, bodyH, portZ0, portY0, portY1);
    const peGeo = new THREE.ExtrudeGeometry(polyEndShape, {
      depth: endSleeveLen,
      bevelEnabled: false,
      curveSegments: 16,
    });
    peGeo.rotateY(-Math.PI / 2);
    peGeo.computeVertexNormals();

    // 2. Pierced Side Endcap & Flared Trapezoidal Port Funnel
    const capGeo = buildSideEndcapGeo(d, bodyH, portZ0, portZ1, portY0, portY1);
    const tunnelGeo = buildFlaredPortTunnelGeo(portZ0, portZ1, portY0, portY1, bodyH);

    return {
      fabricCenterGeo: fcGeo,
      polymerCenterGeo: pcGeo,
      fabricEndGeo: feGeo,
      polymerEndGeo: peGeo,
      endcapGeo: capGeo,
      portTunnelGeo: tunnelGeo,
      fabricMat: new THREE.MeshPhysicalMaterial({
        map: fabPbr.map,
        normalMap: fabPbr.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.9,
        metalness: 0.02,
        sheen: 0.42,
        sheenRoughness: 0.78,
        sheenColor: new THREE.Color('#475569'),
        envMapIntensity: 0.35,
      }),
      polymerMat: new THREE.MeshStandardMaterial({
        color: '#2B303A',
        roughness: 0.34,
        metalness: 0.14,
        envMapIntensity: 0.85,
      }),
      endcapMat: new THREE.MeshStandardMaterial({
        color: '#2F3642',
        roughness: 0.32,
        metalness: 0.18,
        side: THREE.DoubleSide,
        envMapIntensity: 0.9,
      }),
      portDarkMat: new THREE.MeshStandardMaterial({
        color: '#060709',
        roughness: 0.96,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
      btnMat: new THREE.MeshStandardMaterial({
        color: '#1E222A',
        roughness: 0.4,
        metalness: 0.2,
      }),
      btnRimMat: new THREE.MeshStandardMaterial({
        color: '#6B7280',
        roughness: 0.35,
        metalness: 0.55,
      }),
      logoMat: new THREE.MeshStandardMaterial({
        map: logoTex,
        transparent: true,
        roughness: 0.32,
        metalness: 0.65,
        depthWrite: false,
      }),
      ledMat: new THREE.MeshStandardMaterial({
        color: '#E2E8F0',
        emissive: '#E2E8F0',
        emissiveIntensity: 0.85,
        roughness: 0.25,
      }),
      footMat: new THREE.MeshStandardMaterial({
        color: '#121417',
        roughness: 0.9,
        metalness: 0.02,
      }),
    };
  }, [w, bodyH, d, hd, endSleeveLen, portZ0, portZ1, portY0, portY1]);

  useEffect(() => {
    return () => {
      fabricCenterGeo.dispose();
      polymerCenterGeo.dispose();
      fabricEndGeo.dispose();
      polymerEndGeo.dispose();
      endcapGeo.dispose();
      portTunnelGeo.dispose();
      fabricMat.dispose();
      polymerMat.dispose();
      endcapMat.dispose();
      portDarkMat.dispose();
      btnMat.dispose();
      btnRimMat.dispose();
      logoMat.dispose();
      ledMat.dispose();
      footMat.dispose();
    };
  }, [
    fabricCenterGeo,
    polymerCenterGeo,
    fabricEndGeo,
    polymerEndGeo,
    endcapGeo,
    portTunnelGeo,
    fabricMat,
    polymerMat,
    endcapMat,
    portDarkMat,
    btnMat,
    btnRimMat,
    logoMat,
    ledMat,
    footMat,
  ]);

  useEffect(() => {
    fabricMat.emissive.set(isSelected ? '#D97706' : '#000000');
    fabricMat.emissiveIntensity = isSelected ? 0.16 : 0;
    polymerMat.emissive.set(isSelected ? '#D97706' : '#000000');
    polymerMat.emissiveIntensity = isSelected ? 0.14 : 0;
    invalidate();
  }, [fabricMat, polymerMat, isSelected, invalidate]);

  useEffect(() => {
    ledMat.emissiveIntensity = isPoweredOn ? 0.85 : 0.0;
    ledMat.color.set(isPoweredOn ? '#E2E8F0' : '#334155');
    invalidate();
  }, [ledMat, isPoweredOn, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    onSelect(e);
    if (e.delta <= 5) {
      setIsPoweredOn((prev) => !prev);
    }
  };

  const topButtonXs = [-0.032, -0.016, 0, 0.016, 0.032];

  return (
    <group onClick={handleClick}>
      {/* 1. Tabletop rubber feet OR low-profile rear wall-mount brackets */}
      {!wallMounted ? (
        [
          [-halfW + 0.075, -0.036],
          [halfW - 0.075, -0.036],
          [-halfW + 0.075, 0.036],
          [halfW - 0.075, 0.036],
        ].map(([fx, fz], idx) => (
          <mesh
            key={`sb-foot-${idx}`}
            position={[fx, footH / 2, fz]}
            material={footMat}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.011, 0.012, footH, 16]} />
          </mesh>
        ))
      ) : (
        [-0.24, 0.24].map((mx, idx) => (
          <mesh
            key={`sb-mount-${idx}`}
            position={[mx, bodyH * 0.56, -hd - 0.001]}
            material={footMat}
          >
            <boxGeometry args={[0.036, 0.022, 0.002]} />
          </mesh>
        ))
      )}

      {/* 2. Solid Center Dual-Material Body (Acoustic Charcoal Fabric + Satin Polymer Rear) */}
      <mesh
        position={[0, footH, 0]}
        geometry={fabricCenterGeo}
        material={fabricMat}
        castShadow
        receiveShadow
      />
      <mesh
        position={[0, footH, 0]}
        geometry={polymerCenterGeo}
        material={polymerMat}
        castShadow
        receiveShadow
      />

      {/* 3. Hollow 26 mm End Sleeves + Pierced Side Endcaps + Deep Flared Trapezoidal Ports */}
      {[1, -1].map((side) => (
        <group
          key={`endcap-${side}`}
          position={[side * halfW, footH, 0]}
          scale={[side, 1, 1]}
        >
          {/* Hollow fabric & polymer outer sleeve matching center profile seamlessly */}
          <mesh geometry={fabricEndGeo} material={fabricMat} castShadow receiveShadow />
          <mesh geometry={polymerEndGeo} material={polymerMat} castShadow receiveShadow />
          {/* Pierced satin-graphite side endcap plate flush with end edge */}
          <mesh position={[0.0005, 0, 0]} geometry={endcapGeo} material={endcapMat} castShadow receiveShadow />
          {/* Deep 24 mm flared trapezoidal port walls inside hollow cavity */}
          <mesh position={[-0.0005, 0, 0]} geometry={portTunnelGeo} material={endcapMat} />
          {/* Pitch-black inner port throat backing at 24 mm depth */}
          <mesh position={[-0.024, bodyH * 0.5, 0.009]} rotation={[0, Math.PI / 2, 0]} material={portDarkMat}>
            <planeGeometry args={[0.036, bodyH - 0.032]} />
          </mesh>
        </group>
      ))}

      {/* 4. Five Round Top Control Buttons Centered Along Fabric/Polymer Seam */}
      {topButtonXs.map((bx, idx) => (
        <group key={`top-btn-${idx}`} position={[bx, h + 0.0004, -0.006]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} material={btnRimMat}>
            <ringGeometry args={[0.0038, 0.0046, 20]} />
          </mesh>
          <mesh position={[0, 0.0004, 0]} material={btnMat}>
            <cylinderGeometry args={[0.0038, 0.004, 0.0012, 20]} />
          </mesh>
        </group>
      ))}

      {/* 5. Crisp Metallic-Silver DENON Wordmark + Subtle Under-Grille Power LED */}
      <mesh position={[0, footH + bodyH * 0.48, hd + 0.0008]} material={logoMat}>
        <planeGeometry args={[0.032, 0.008]} />
      </mesh>
      <mesh position={[0, footH + bodyH * 0.24, hd + 0.0007]} material={ledMat}>
        <boxGeometry args={[0.007, 0.0018, 0.0005]} />
      </mesh>

      {/* 6. Recessed Rear Connector Bay (HDMI eARC, HDMI In, Optical, Aux, AC Power) */}
      <group position={[0, footH + bodyH * 0.42, -hd - 0.0006]}>
        <mesh material={portDarkMat}>
          <boxGeometry args={[0.24, 0.028, 0.002]} />
        </mesh>
        {[-0.078, -0.046, -0.016, 0.014].map((px, idx) => (
          <mesh key={`rear-p-${idx}`} position={[px, 0, -0.001]} material={btnRimMat}>
            <boxGeometry args={[0.016, 0.007, 0.0015]} />
          </mesh>
        ))}
        <mesh position={[0.082, 0, -0.001]} material={btnMat}>
          <boxGeometry args={[0.022, 0.013, 0.002]} />
        </mesh>
      </group>
    </group>
  );
});
