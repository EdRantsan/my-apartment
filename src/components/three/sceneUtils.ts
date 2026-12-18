import * as THREE from 'three';
import type { Opening, Point2D, WallSegment } from '../../types/floorplan';

export const CM_TO_M = 0.01;

export interface BoxSliceCm {
  key: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  bottomCm: number;
  topCm: number;
}

export function getBounds2D(points: Point2D[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Converts a 2D plan polygon (in cm, Y downward) into a Three.js Shape (in meters).
 * Note: After rotating the extruded mesh by [-Math.PI/2, 0, 0], local (x, y, z) maps
 * to world (x, z_height, -y), so we negate plan Y to preserve exact plan orientation.
 */
export function polygonToShape(points: Point2D[]): THREE.Shape {
  const shape = new THREE.Shape();
  points.forEach((pt, idx) => {
    const x = pt.x * CM_TO_M;
    const y = -pt.y * CM_TO_M;
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  return shape;
}

/**
 * Creates a BoxGeometry whose UVs are scaled to exact world meters (1 UV unit = 1 m)
 * on every face so tileable plaster/paint micro-textures never stretch across wall slices.
 */
export function createWorldUvBoxGeometry(w: number, h: number, d: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.getAttribute('uv');
  const faceScales: ReadonlyArray<readonly [number, number]> = [
    [d, h], // +X
    [d, h], // -X
    [w, d], // +Y
    [w, d], // -Y
    [w, h], // +Z
    [w, h], // -Z
  ];
  for (let face = 0; face < 6; face++) {
    const [su, sv] = faceScales[face];
    const base = face * 4;
    for (let i = 0; i < 4; i++) {
      uv.setXY(base + i, uv.getX(base + i) * su, uv.getY(base + i) * sv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Slices an axis-aligned wall around its window and door openings into exact 3D boxes
 * (solid wall pillars, under-window sill blocks, and above-opening lintel blocks).
 */
export function sliceWallWithOpenings(
  wall: WallSegment,
  openings: Opening[],
  maxWallHeightCm: number,
): BoxSliceCm[] {
  const wb = getBounds2D(wall.polygon);
  const effectiveWallTop = Math.min(wall.heightCm, maxWallHeightCm);
  if (effectiveWallTop <= 0) return [];

  const isHorizontal = wb.maxX - wb.minX >= wb.maxY - wb.minY;
  const sorted = [...openings].sort((a, b) => {
    const ab = getBounds2D(a.cutoutPolygon);
    const bb = getBounds2D(b.cutoutPolygon);
    return isHorizontal ? ab.minX - bb.minX : ab.minY - bb.minY;
  });

  const slices: BoxSliceCm[] = [];
  let cursor = isHorizontal ? wb.minX : wb.minY;

  for (const op of sorted) {
    const ob = getBounds2D(op.cutoutPolygon);
    const opStart = isHorizontal ? Math.max(wb.minX, ob.minX) : Math.max(wb.minY, ob.minY);
    const opEnd = isHorizontal ? Math.min(wb.maxX, ob.maxX) : Math.min(wb.maxY, ob.maxY);

    if (opStart - cursor > 0.05) {
      slices.push({
        key: `${wall.id}-seg-${cursor.toFixed(1)}`,
        minX: isHorizontal ? cursor : wb.minX,
        maxX: isHorizontal ? opStart : wb.maxX,
        minY: isHorizontal ? wb.minY : cursor,
        maxY: isHorizontal ? wb.maxY : opStart,
        bottomCm: 0,
        topCm: effectiveWallTop,
      });
    }

    if (op.sillHeightCm > 0) {
      const sillTop = Math.min(op.sillHeightCm, effectiveWallTop);
      if (sillTop > 0) {
        slices.push({
          key: `${wall.id}-sill-${op.id}`,
          minX: isHorizontal ? opStart : wb.minX,
          maxX: isHorizontal ? opEnd : wb.maxX,
          minY: isHorizontal ? wb.minY : opStart,
          maxY: isHorizontal ? wb.maxY : opEnd,
          bottomCm: 0,
          topCm: sillTop,
        });
      }
    }

    const lintelBottom = op.sillHeightCm + op.heightCm;
    if (effectiveWallTop > lintelBottom) {
      slices.push({
        key: `${wall.id}-lintel-${op.id}`,
        minX: isHorizontal ? opStart : wb.minX,
        maxX: isHorizontal ? opEnd : wb.maxX,
        minY: isHorizontal ? wb.minY : opStart,
        maxY: isHorizontal ? wb.maxY : opEnd,
        bottomCm: lintelBottom,
        topCm: effectiveWallTop,
      });
    }

    cursor = Math.max(cursor, opEnd);
  }

  const wallEnd = isHorizontal ? wb.maxX : wb.maxY;
  if (wallEnd - cursor > 0.05) {
    slices.push({
      key: `${wall.id}-seg-end-${cursor.toFixed(1)}`,
      minX: isHorizontal ? cursor : wb.minX,
      maxX: isHorizontal ? wallEnd : wb.maxX,
      minY: isHorizontal ? wb.minY : cursor,
      maxY: isHorizontal ? wb.maxY : wallEnd,
      bottomCm: 0,
      topCm: effectiveWallTop,
    });
  }

  return slices;
}
