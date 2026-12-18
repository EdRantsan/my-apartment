import * as THREE from 'three';

/**
 * Shared lofting helper building an indexed BufferGeometry from concentric 3D rings
 * with automatically computed smooth vertex normals.
 */
export function buildLoftedBufferGeometry(
  rings: Array<Array<{ x: number; y: number; z: number }>>,
  flipWinding = false,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const ringVertCount = rings[0].length;

  for (const ring of rings) {
    for (const pt of ring) {
      positions.push(pt.x, pt.y, pt.z);
    }
  }

  for (let r = 0; r < rings.length - 1; r++) {
    const rowA = r * ringVertCount;
    const rowB = (r + 1) * ringVertCount;
    for (let c = 0; c < ringVertCount - 1; c++) {
      const a = rowA + c;
      const b = rowA + c + 1;
      const d0 = rowB + c;
      const c0 = rowB + c + 1;
      if (flipWinding) {
        indices.push(a, b, d0, b, c0, d0);
      } else {
        indices.push(a, d0, b, b, d0, c0);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Centered 2D rounded rectangle THREE.Shape with corner radius `r`.
 */
export function createRoundedRectShape2D(w: number, h: number, r: number): THREE.Shape {
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw * 0.95, hh * 0.95);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  shape.closePath();
  return shape;
}
