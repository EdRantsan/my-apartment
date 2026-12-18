import * as THREE from 'three';

/**
 * Creates a BoxGeometry with exact 1:1 physical world-space UVs on all 6 faces
 * (tileWidthM x tileHeightM per 1.0 UV unit) so pavers, curbs, precast concrete,
 * brick plinths, and asphalt never stretch across boxes of different lengths.
 */
export function createWorldBoxGeo(
  w: number,
  h: number,
  d: number,
  tileU: number,
  tileV: number = tileU,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    if (ny > 0.5) {
      // Top / bottom faces: U along X, V along Z
      uv.setXY(i, (x + w * 0.5) / tileU, (z + d * 0.5) / tileV);
    } else if (nx > 0.5) {
      // Left / right (±X) faces: U along Z, V along Y
      uv.setXY(i, (z + d * 0.5) / tileU, (y + h * 0.5) / tileV);
    } else {
      // Front / back (±Z) faces: U along X, V along Y
      uv.setXY(i, (x + w * 0.5) / tileU, (y + h * 0.5) / tileV);
    }
  }

  uv.needsUpdate = true;
  return geo;
}

/**
 * Creates a sloped roof slab BoxGeometry where the top (+Y) face strictly maps:
 * - U along Z (ridge length) so vertical standing seams & tile columns run DOWN the slope
 * - V along X (slope length) so horizontal terracotta tile courses overlap DOWN the slope
 */
export function createRoofSlopeGeo(
  slopeLen: number,
  thickness: number,
  ridgeLen: number,
  tileAlongRidgeM: number,
  tileDownSlopeM: number,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(slopeLen, thickness, ridgeLen);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    if (ny > 0.5) {
      // Top / underside: U = ridge (Z), V = down-slope (X)
      uv.setXY(i, (z + ridgeLen * 0.5) / tileAlongRidgeM, (x + slopeLen * 0.5) / tileDownSlopeM);
    } else {
      uv.setXY(i, (z + ridgeLen * 0.5) / tileAlongRidgeM, (y + thickness * 0.5) / tileDownSlopeM);
    }
  }

  uv.needsUpdate = true;
  return geo;
}

/**
 * Creates a precast concrete curb BoxGeometry where 1-meter block joints (mapped along U)
 * wrap continuously over BOTH the top face and the long side faces regardless of orientation.
 */
export function createCurbBoxGeo(w: number, h: number, d: number, tileLenM = 2.0): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const alongZ = d >= w;

  for (let i = 0; i < pos.count; i++) {
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    if (ny > 0.5) {
      if (alongZ) {
        uv.setXY(i, (z + d * 0.5) / tileLenM, (x + w * 0.5) / Math.max(0.1, w));
      } else {
        uv.setXY(i, (x + w * 0.5) / tileLenM, (z + d * 0.5) / Math.max(0.1, d));
      }
    } else if (alongZ) {
      uv.setXY(i, (z + d * 0.5) / tileLenM, (y + h * 0.5) / Math.max(0.1, h));
    } else {
      uv.setXY(i, (x + w * 0.5) / tileLenM, (y + h * 0.5) / Math.max(0.1, h));
    }
  }

  uv.needsUpdate = true;
  return geo;
}

export interface FilletCorner2D {
  x: number;
  z: number;
  /** Optional circular corner fillet radius in meters */
  r?: number;
}

/**
 * Samples a 2D XZ polyline (open or closed) replacing any corner with `r > 0`
 * by an exact tangent circular arc so road flares, parking bays, and rounded
 * green islands share identical millimeter-accurate curves.
 */
export function sampleFilletPolyline(
  corners: ReadonlyArray<FilletCorner2D>,
  closed = false,
  arcSegs = 8,
): Array<[number, number]> {
  const n = corners.length;
  if (n < 2) return corners.map((c) => [c.x, c.z]);
  const out: Array<[number, number]> = [];

  for (let i = 0; i < n; i++) {
    const curr = corners[i];
    const hasPrev = closed || i > 0;
    const hasNext = closed || i < n - 1;
    const rReq = curr.r ?? 0;

    if (!hasPrev || !hasNext || rReq <= 1e-4) {
      out.push([curr.x, curr.z]);
      continue;
    }

    const prev = corners[(i - 1 + n) % n];
    const next = corners[(i + 1) % n];
    const v1x = prev.x - curr.x;
    const v1z = prev.z - curr.z;
    const v2x = next.x - curr.x;
    const v2z = next.z - curr.z;
    const len1 = Math.hypot(v1x, v1z);
    const len2 = Math.hypot(v2x, v2z);
    if (len1 < 1e-4 || len2 < 1e-4) {
      out.push([curr.x, curr.z]);
      continue;
    }

    const u1x = v1x / len1;
    const u1z = v1z / len1;
    const u2x = v2x / len2;
    const u2z = v2z / len2;
    const dot = Math.max(-1, Math.min(1, u1x * u2x + u1z * u2z));
    const angle = Math.acos(dot);
    if (angle < 1e-3 || Math.PI - angle < 1e-3) {
      out.push([curr.x, curr.z]);
      continue;
    }

    const half = angle * 0.5;
    const tanHalf = Math.tan(half);
    const sinHalf = Math.sin(half);
    const d = Math.min(rReq / tanHalf, len1 * 0.48, len2 * 0.48);
    const r = d * tanHalf;
    const t1x = curr.x + u1x * d;
    const t1z = curr.z + u1z * d;
    const t2x = curr.x + u2x * d;
    const t2z = curr.z + u2z * d;

    const bx = u1x + u2x;
    const bz = u1z + u2z;
    const bLen = Math.hypot(bx, bz);
    const ox = curr.x + (bx / bLen) * (r / sinHalf);
    const oz = curr.z + (bz / bLen) * (r / sinHalf);

    const a1 = Math.atan2(t1z - oz, t1x - ox);
    const a2 = Math.atan2(t2z - oz, t2x - ox);
    const da = Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1));

    for (let s = 0; s <= arcSegs; s++) {
      const a = a1 + (da * s) / arcSegs;
      out.push([ox + r * Math.cos(a), oz + r * Math.sin(a)]);
    }
  }

  return out;
}

/**
 * Extrudes an arbitrary 2D XZ polygon (such as rounded road fillets, parking bays,
 * or curved courtyard walkways) into a solid slab spanning y = [0, height] with
 * 1:1 physical world-space UVs.
 */
export function createXzPolygonSlabGeo(
  pts: ReadonlyArray<readonly [number, number]>,
  height: number,
  tileU: number,
  tileV: number = tileU,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  if (pts.length > 0) {
    // Shape (sx, sy) under rotateX(-PI/2) maps to world (sx, y, -sy) => pass (x, -z)
    shape.moveTo(pts[0][0], -pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      shape.lineTo(pts[i][0], -pts[i][1]);
    }
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (Math.abs(norm.getY(i)) > 0.5) {
      uv.setXY(i, x / tileU, z / tileV);
    } else {
      uv.setXY(i, (x + z) / tileU, y / Math.max(0.05, tileV));
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Sweeps a 3D precast concrete curb ribbon (width x height, y = [0, height]) along
 * any 2D XZ polyline or circular arc with continuous arc-length UVs (`tileLenM` per UV)
 * so 1-meter curb joints wrap cleanly around every straight edge and rounded street corner.
 */
export function createCurbRibbonGeo(
  centerline: ReadonlyArray<readonly [number, number]>,
  width: number,
  height: number,
  closed = false,
  tileLenM = 2.0,
): THREE.BufferGeometry {
  const pts: Array<[number, number]> = [];
  for (const p of centerline) {
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-4) {
      pts.push([p[0], p[1]]);
    }
  }
  if (closed && pts.length > 2) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-4) {
      pts.pop();
    }
  }

  const n = pts.length;
  if (n < 2) return new THREE.BufferGeometry();

  const halfW = width * 0.5;
  const leftX = new Float32Array(n);
  const leftZ = new Float32Array(n);
  const rightX = new Float32Array(n);
  const rightZ = new Float32Array(n);
  const segCount = closed ? n : n - 1;
  const arcLen = new Float32Array(segCount + 1);

  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    arcLen[i + 1] = arcLen[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }

  const segNormal = (ax: number, az: number, bx: number, bz: number): [number, number] => {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    return [dz / len, -dx / len];
  };

  for (let i = 0; i < n; i++) {
    const hasPrev = closed || i > 0;
    const hasNext = closed || i < n - 1;
    let nx = 0;
    let nz = 0;
    let scale = 1;

    if (hasPrev && hasNext) {
      const pPrev = pts[(i - 1 + n) % n];
      const pCurr = pts[i];
      const pNext = pts[(i + 1) % n];
      const [n1x, n1z] = segNormal(pPrev[0], pPrev[1], pCurr[0], pCurr[1]);
      const [n2x, n2z] = segNormal(pCurr[0], pCurr[1], pNext[0], pNext[1]);
      const mx = n1x + n2x;
      const mz = n1z + n2z;
      const mLen = Math.hypot(mx, mz);
      if (mLen > 1e-4) {
        nx = mx / mLen;
        nz = mz / mLen;
        const cosHalf = nx * n1x + nz * n1z;
        scale = Math.min(1.6, 1 / Math.max(0.35, cosHalf));
      } else {
        nx = n1x;
        nz = n1z;
      }
    } else if (hasNext) {
      [nx, nz] = segNormal(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    } else {
      [nx, nz] = segNormal(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
    }

    const off = halfW * scale;
    leftX[i] = pts[i][0] + nx * off;
    leftZ[i] = pts[i][1] + nz * off;
    rightX[i] = pts[i][0] - nx * off;
    rightZ[i] = pts[i][1] - nz * off;
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const pushTri = (
    ax: number,
    ay: number,
    az: number,
    au: number,
    av: number,
    bx: number,
    by: number,
    bz: number,
    bu: number,
    bv: number,
    cx: number,
    cy: number,
    cz: number,
    cu: number,
    cv: number,
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(au, av, bu, bv, cu, cv);
  };

  for (let i = 0; i < segCount; i++) {
    const j = (i + 1) % n;
    const u0 = arcLen[i] / tileLenM;
    const u1 = arcLen[i + 1] / tileLenM;
    const lx0 = leftX[i], lz0 = leftZ[i];
    const lx1 = leftX[j], lz1 = leftZ[j];
    const rx0 = rightX[i], rz0 = rightZ[i];
    const rx1 = rightX[j], rz1 = rightZ[j];

    // Top face (+Y outward normal)
    pushTri(lx0, height, lz0, u0, 0, rx0, height, rz0, u0, 1, rx1, height, rz1, u1, 1);
    pushTri(lx0, height, lz0, u0, 0, rx1, height, rz1, u1, 1, lx1, height, lz1, u1, 0);

    // Left outer vertical face
    pushTri(lx0, 0, lz0, u0, 0, lx0, height, lz0, u0, 1, lx1, height, lz1, u1, 1);
    pushTri(lx0, 0, lz0, u0, 0, lx1, height, lz1, u1, 1, lx1, 0, lz1, u1, 0);

    // Right inner vertical face
    pushTri(rx0, 0, rz0, u0, 0, rx1, 0, rz1, u1, 0, rx1, height, rz1, u1, 1);
    pushTri(rx0, 0, rz0, u0, 0, rx1, height, rz1, u1, 1, rx0, height, rz0, u0, 1);
  }

  if (!closed) {
    // Start end-cap
    pushTri(rightX[0], 0, rightZ[0], 0, 0, rightX[0], height, rightZ[0], 0, 1, leftX[0], height, leftZ[0], 0.1, 1);
    pushTri(rightX[0], 0, rightZ[0], 0, 0, leftX[0], height, leftZ[0], 0.1, 1, leftX[0], 0, leftZ[0], 0.1, 0);
    // End end-cap
    const k = n - 1;
    pushTri(rightX[k], 0, rightZ[k], 0, 0, leftX[k], 0, leftZ[k], 0.1, 0, leftX[k], height, leftZ[k], 0.1, 1);
    pushTri(rightX[k], 0, rightZ[k], 0, 0, leftX[k], height, leftZ[k], 0.1, 1, rightX[k], height, rightZ[k], 0, 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}
