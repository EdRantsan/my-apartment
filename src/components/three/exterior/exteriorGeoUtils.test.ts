import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createCurbBoxGeo,
  createCurbRibbonGeo,
  createRoofSlopeGeo,
  createWorldBoxGeo,
  createXzPolygonSlabGeo,
  sampleFilletPolyline,
} from './exteriorGeoUtils';

describe('exteriorGeoUtils', () => {
  it('maps 1:1 physical world-space UVs without stretching across long sidewalks', () => {
    const geo = createWorldBoxGeo(1.9, 0.096, 230.0, 1.6, 1.6);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const norm = geo.attributes.normal as THREE.BufferAttribute;

    let maxVTop = -Infinity;
    let maxUTop = -Infinity;
    for (let i = 0; i < uv.count; i++) {
      if (norm.getY(i) > 0.5) {
        maxUTop = Math.max(maxUTop, uv.getX(i));
        maxVTop = Math.max(maxVTop, uv.getY(i));
      }
    }
    expect(maxUTop).toBeCloseTo(1.9 / 1.6, 4);
    expect(maxVTop).toBeCloseTo(230.0 / 1.6, 4);
    geo.dispose();
  });

  it('wraps 1-meter curb block joints along U on both top and long sides', () => {
    const curbZ = createCurbBoxGeo(0.14, 0.13, 50.0, 2.0);
    const uv = curbZ.attributes.uv as THREE.BufferAttribute;
    const norm = curbZ.attributes.normal as THREE.BufferAttribute;

    let maxUTop = 0;
    let maxUSide = 0;
    for (let i = 0; i < uv.count; i++) {
      if (norm.getY(i) > 0.5) maxUTop = Math.max(maxUTop, uv.getX(i));
      if (Math.abs(norm.getX(i)) > 0.5) maxUSide = Math.max(maxUSide, uv.getX(i));
    }
    expect(maxUTop).toBeCloseTo(25.0, 4);
    expect(maxUSide).toBeCloseTo(25.0, 4);
    curbZ.dispose();
  });

  it('maps roof slope U along ridge (Z) and V down slope (X) so seams/tiles run down-slope', () => {
    const roof = createRoofSlopeGeo(5.6, 0.18, 14.0, 2.8, 2.4);
    const uv = roof.attributes.uv as THREE.BufferAttribute;
    const norm = roof.attributes.normal as THREE.BufferAttribute;

    let maxUTop = 0;
    let maxVTop = 0;
    for (let i = 0; i < uv.count; i++) {
      if (norm.getY(i) > 0.5) {
        maxUTop = Math.max(maxUTop, uv.getX(i));
        maxVTop = Math.max(maxVTop, uv.getY(i));
      }
    }
    expect(maxUTop).toBeCloseTo(14.0 / 2.8, 4);
    expect(maxVTop).toBeCloseTo(5.6 / 2.4, 4);
    roof.dispose();
  });

  it('rounds 90-degree corners with exact tangent circular arcs and outward +Y curb normals', () => {
    const pts = sampleFilletPolyline(
      [
        { x: 0, z: 0 },
        { x: 10, z: 0, r: 3.0 },
        { x: 10, z: 10 },
      ],
      false,
      8,
    );
    expect(pts.length).toBe(11);
    // Tangent start at (7, 0), tangent end at (10, 3), arc midpoint at (7 + 3*cos(-PI/4), 3 + 3*sin(-PI/4))
    expect(pts[1][0]).toBeCloseTo(7.0, 4);
    expect(pts[1][1]).toBeCloseTo(0.0, 4);
    expect(pts[9][0]).toBeCloseTo(10.0, 4);
    expect(pts[9][1]).toBeCloseTo(3.0, 4);

    const curb = createCurbRibbonGeo(pts, 0.14, 0.12, false, 2.0);
    const norm = curb.attributes.normal as THREE.BufferAttribute;
    const uv = curb.attributes.uv as THREE.BufferAttribute;
    let topUpCount = 0;
    let maxU = 0;
    for (let i = 0; i < norm.count; i++) {
      if (norm.getY(i) > 0.99) topUpCount++;
      maxU = Math.max(maxU, uv.getX(i));
    }
    expect(topUpCount).toBeGreaterThan(0);
    // Total arc length: 7 + (PI/2)*3 + 7 ≈ 18.712 m -> U ≈ 9.35
    expect(maxU).toBeGreaterThan(9.1);
    expect(maxU).toBeLessThan(9.5);
    curb.dispose();

    const slab = createXzPolygonSlabGeo(
      sampleFilletPolyline(
        [
          { x: 0, z: 0, r: 1.5 },
          { x: 6, z: 0, r: 1.5 },
          { x: 6, z: 4, r: 1.5 },
          { x: 0, z: 4, r: 1.5 },
        ],
        true,
        6,
      ),
      0.08,
      1.6,
      1.6,
    );
    const pos = slab.attributes.position as THREE.BufferAttribute;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) maxY = Math.max(maxY, pos.getY(i));
    expect(maxY).toBeCloseTo(0.08, 4);
    slab.dispose();
  });
});
