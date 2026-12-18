import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  createCurbRibbonGeo,
  createWorldBoxGeo,
  createXzPolygonSlabGeo,
  sampleFilletPolyline,
} from './exteriorGeoUtils';
import {
  DECK_TOP_Y,
  GROUND_Y,
  K2_YAW,
  RAMP_WALL_LEN,
  RAMP_WALL_SLOPE,
  RAMP_WALL_X0,
  RAMP_WALL_X1,
  RAMP_WALL_Y0,
  RAMP_WALL_Y1,
  RAMP_Z_CENTER,
  RAMP_Z_NORTH,
  RAMP_Z_SOUTH,
  SITE_ZONES,
} from './siteLayout';

function createOrganicHedgeGeo(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const lump = Math.sin(v.x * 3.9 + v.y * 2.5) * Math.cos(v.z * 3.3 - v.x * 2.1);
    const disp = 1.0 + lump * 0.15;
    v.set(v.x * disp * 1.06, v.y * disp * 0.92, v.z * disp * 1.06);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createRampWallGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(RAMP_WALL_X0, -1.85);
  s.lineTo(RAMP_WALL_X1, -1.85);
  s.lineTo(RAMP_WALL_X1, RAMP_WALL_Y1);
  s.lineTo(RAMP_WALL_X0, RAMP_WALL_Y0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.28, bevelEnabled: false });
  geo.translate(0, 0, -0.14);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) - RAMP_WALL_X0) / 4.0, (uv.getY(i) + 1.85) / 3.0);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export interface BuildingACourtyardMats {
  deckConcreteMat: THREE.Material;
  anthraciteMat: THREE.Material;
  galvanizedMat: THREE.Material;
  garageInteriorMat: THREE.Material;
  garageDoorMat: THREE.Material;
  garageLightMat: THREE.Material;
  gravelMat: THREE.Material;
  deckLawnMat: THREE.Material;
  hedgeLeafMat: THREE.Material;
  gravelPathMat: THREE.Material;
  playPadMat: THREE.Material;
  playYellowMat: THREE.Material;
  sandMat: THREE.Material;
  oakTimberMat: THREE.Material;
}

/**
 * Building A underground parking entrance, watertight ramp walls, recessed ribbed garage tunnel,
 * 1.22 m enclosed gravel courtyard deck (strictly clear of A-K1 & A-K2 1st-floor windows),
 * 2 courtyard staircases, organic leafy boxwood hedge, curved A-II walkway loop, central rounded
 * green island, and rounded EPDM playground with Nordic tower, slide, double swing & benches.
 */
export const BuildingAUndergroundAndCourtyard3D = React.memo(function BuildingAUndergroundAndCourtyard3D({
  unitBox,
  mats,
}: {
  unitBox: THREE.BufferGeometry;
  mats: BuildingACourtyardMats;
}) {
  const rampRailRef = useRef<THREE.InstancedMesh>(null);
  const hedgeClusterRef = useRef<THREE.InstancedMesh>(null);

  const geos = useMemo(() => {
    const islandPts = sampleFilletPolyline(
      [
        { x: SITE_ZONES.A_COURTYARD_ISLAND.maxX, z: SITE_ZONES.A_COURTYARD_ISLAND.minZ, r: 2.6 },
        { x: SITE_ZONES.A_COURTYARD_ISLAND.minX, z: SITE_ZONES.A_COURTYARD_ISLAND.minZ + 0.2, r: 2.8 },
        { x: SITE_ZONES.A_COURTYARD_ISLAND.minX, z: SITE_ZONES.A_COURTYARD_ISLAND.maxZ, r: 2.8 },
        { x: SITE_ZONES.A_COURTYARD_ISLAND.maxX, z: SITE_ZONES.A_COURTYARD_ISLAND.maxZ - 0.8, r: 2.6 },
      ],
      true,
      8,
    );
    const playPadPts = sampleFilletPolyline(
      [
        { x: -SITE_ZONES.A_PLAYGROUND.halfW, z: -SITE_ZONES.A_PLAYGROUND.halfD, r: 2.4 },
        { x: SITE_ZONES.A_PLAYGROUND.halfW, z: -SITE_ZONES.A_PLAYGROUND.halfD, r: 2.4 },
        { x: SITE_ZONES.A_PLAYGROUND.halfW, z: SITE_ZONES.A_PLAYGROUND.halfD, r: 2.4 },
        { x: -SITE_ZONES.A_PLAYGROUND.halfW, z: SITE_ZONES.A_PLAYGROUND.halfD, r: 2.4 },
      ],
      true,
      8,
    );
    return {
      rampWallGeo: createRampWallGeo(),
      hedgeClusterGeo: createOrganicHedgeGeo(),
      rightCheekPlinth: createWorldBoxGeo(6.15, 1.14, 1.66, 6.4, 5.9),
      frontGravelTop: createWorldBoxGeo(6.15, 0.08, 7.2, 2.2, 2.2),
      courtGravelPlinth: createWorldBoxGeo(10.0, 1.14, 12.98, 6.4, 5.9),
      courtGravelTop: createWorldBoxGeo(10.0, 0.08, 12.98, 2.2, 2.2),
      leftTerracePlinth: createWorldBoxGeo(6.25, 1.14, 5.73, 6.4, 5.9),
      courtWalkLoop: createXzPolygonSlabGeo(
        sampleFilletPolyline(
          [
            { x: -46.2, z: 7.2, r: 1.4 },
            { x: -63.4, z: 7.2, r: 2.2 },
            { x: -63.4, z: 48.0, r: 2.2 },
            { x: -59.5, z: 48.0, r: 1.6 },
            { x: -59.5, z: 25.0, r: 2.6 },
            { x: -46.2, z: 21.8, r: 2.2 },
          ],
          true,
          8,
        ),
        0.04,
        1.6,
        1.6,
      ),
      courtCenterIsland: createXzPolygonSlabGeo(islandPts, 0.08, 4.0, 4.0),
      courtCenterIslandCurb: createCurbRibbonGeo(islandPts, 0.12, 0.1, true, 2.0),
      playPadRounded: createXzPolygonSlabGeo(playPadPts, 0.055, 2.0, 2.0),
      playPadCurb: createCurbRibbonGeo(playPadPts, 0.14, 0.09, true, 2.0),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  const rampFencePickets = useMemo(() => {
    const pts: Array<{ x: number; y: number; z: number; h: number }> = [];
    const deckPostY = DECK_TOP_Y + 0.48;
    const deckPostH = 0.92;
    for (let z = 6.98; z <= 14.08; z += 0.28) {
      pts.push({ x: -28.08, y: deckPostY, z, h: deckPostH });
    }
    for (let x = -34.15; x <= -28.25; x += 0.28) {
      pts.push({ x, y: deckPostY, z: 6.96, h: deckPostH });
    }
    for (let z = 9.18; z <= 17.42; z += 0.32) {
      pts.push({ x: -44.14, y: deckPostY, z, h: deckPostH });
    }
    for (let x = -44.05; x <= -34.25; x += 0.32) {
      pts.push({ x, y: deckPostY, z: 19.84, h: deckPostH });
    }
    const railH = 0.92;
    for (let x = -28.05; x <= -19.15; x += 0.36) {
      const t = (x - RAMP_WALL_X0) / RAMP_WALL_LEN;
      const wallTopY = GROUND_Y + RAMP_WALL_Y0 - t * (RAMP_WALL_Y0 - RAMP_WALL_Y1);
      pts.push({ x, y: wallTopY + railH / 2, z: RAMP_Z_NORTH, h: railH });
      pts.push({ x, y: wallTopY + railH / 2, z: RAMP_Z_SOUTH, h: railH });
    }
    return pts;
  }, []);

  const hedgeClusters = useMemo(() => {
    const arr: Array<{ x: number; y: number; z: number; rx: number; ry: number; rz: number; rotY: number }> = [];
    for (let i = 0; i < 11; i++) {
      const z = 14.55 + i * 0.48;
      const j = ((i * 7) % 5) - 2;
      arr.push({
        x: -28.58 + j * 0.04,
        y: DECK_TOP_Y + 0.44 + (i % 2) * 0.04,
        z,
        rx: 0.62 + (i % 3) * 0.04,
        ry: 0.48 + (i % 2) * 0.05,
        rz: 0.56 + ((i + 1) % 3) * 0.04,
        rotY: i * 0.95,
      });
    }
    for (let i = 0; i < 9; i++) {
      const z = 14.8 + i * 0.54;
      arr.push({
        x: -29.22 + (i % 2) * 0.08,
        y: DECK_TOP_Y + 0.4 + ((i + 1) % 2) * 0.04,
        z,
        rx: 0.58,
        ry: 0.45 + (i % 3) * 0.03,
        rz: 0.58,
        rotY: i * 1.3 + 0.5,
      });
    }
    for (let i = 0; i < 8; i++) {
      const x = -33.6 + i * 0.62;
      arr.push({
        x,
        y: DECK_TOP_Y + 0.42 + (i % 2) * 0.03,
        z: 19.3 + ((i % 3) - 1) * 0.05,
        rx: 0.56,
        ry: 0.44,
        rz: 0.52,
        rotY: i * 1.1,
      });
    }
    return arr;
  }, []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    if (rampRailRef.current) {
      rampFencePickets.forEach((p, idx) => {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(p.x, p.y, p.z);
        dummy.scale.set(0.032, p.h, 0.032);
        dummy.updateMatrix();
        rampRailRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      rampRailRef.current.count = rampFencePickets.length;
      rampRailRef.current.instanceMatrix.needsUpdate = true;
      rampRailRef.current.computeBoundingSphere();
    }
    if (hedgeClusterRef.current) {
      hedgeClusters.forEach((hc, idx) => {
        dummy.position.set(hc.x, hc.y, hc.z);
        dummy.rotation.set(0.08 * ((idx % 3) - 1), hc.rotY, 0.06 * (((idx + 1) % 3) - 1));
        dummy.scale.set(hc.rx, hc.ry, hc.rz);
        dummy.updateMatrix();
        hedgeClusterRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      hedgeClusterRef.current.count = hedgeClusters.length;
      hedgeClusterRef.current.instanceMatrix.needsUpdate = true;
      hedgeClusterRef.current.computeBoundingSphere();
    }
  }, [rampFencePickets, hedgeClusters]);

  return (
    <group name="building-a-underground-and-deck">
      {[RAMP_Z_NORTH, RAMP_Z_SOUTH].map((rz, ri) => (
        <React.Fragment key={`ramp-wall-${ri}`}>
          <mesh position={[0, GROUND_Y, rz]} geometry={geos.rampWallGeo} material={mats.deckConcreteMat} />
          <mesh
            position={[-23.6, GROUND_Y + 1.635, rz]}
            rotation={[0, 0, RAMP_WALL_SLOPE]}
            material={mats.anthraciteMat}
          >
            <boxGeometry args={[8.96, 0.048, 0.056]} />
          </mesh>
          <mesh
            position={[-23.6, GROUND_Y + 0.835, rz]}
            rotation={[0, 0, RAMP_WALL_SLOPE]}
            material={mats.anthraciteMat}
          >
            <boxGeometry args={[8.96, 0.036, 0.045]} />
          </mesh>
        </React.Fragment>
      ))}
      <mesh position={[-23.7, GROUND_Y - 1.82, RAMP_Z_CENTER]} material={mats.deckConcreteMat}>
        <boxGeometry args={[9.8, 0.14, 5.9]} />
      </mesh>
      <mesh position={[-19.02, GROUND_Y - 0.9, RAMP_Z_CENTER]} material={mats.deckConcreteMat}>
        <boxGeometry args={[0.22, 1.84, 5.76]} />
      </mesh>

      {/* Overhead Concrete Portal Lintel & Tunnel Roof Slab */}
      <mesh position={[-28.05, GROUND_Y + 1.06, RAMP_Z_CENTER]} material={mats.deckConcreteMat}>
        <boxGeometry args={[0.48, 0.32, 5.76]} />
      </mesh>
      <mesh position={[-31.125, GROUND_Y + 1.04, RAMP_Z_CENTER]} material={mats.deckConcreteMat}>
        <boxGeometry args={[6.15, 0.2, 5.54]} />
      </mesh>

      {/* Recessed Dark Garage Tunnel & Ribbed Sectional Door */}
      <mesh position={[-30.65, GROUND_Y + 0.91, RAMP_Z_CENTER]} material={mats.garageInteriorMat}>
        <boxGeometry args={[5.1, 0.08, 5.36]} />
      </mesh>
      <mesh position={[-30.65, GROUND_Y - 0.32, 8.72]} material={mats.garageInteriorMat}>
        <boxGeometry args={[5.1, 2.5, 0.14]} />
      </mesh>
      <mesh position={[-30.65, GROUND_Y - 0.32, 13.98]} material={mats.garageInteriorMat}>
        <boxGeometry args={[5.1, 2.5, 0.14]} />
      </mesh>
      <mesh position={[-33.25, GROUND_Y - 0.32, RAMP_Z_CENTER]} material={mats.garageInteriorMat}>
        <boxGeometry args={[0.16, 2.56, 5.4]} />
      </mesh>
      <mesh position={[-32.9, GROUND_Y - 0.34, RAMP_Z_CENTER]} material={mats.garageDoorMat}>
        <boxGeometry args={[0.12, 2.42, 5.14]} />
      </mesh>
      {[-1.12, -0.62, -0.12, 0.38].map((ry, rbi) => (
        <mesh key={`grib-${rbi}`} position={[-32.83, GROUND_Y + ry, RAMP_Z_CENTER]} material={mats.anthraciteMat}>
          <boxGeometry args={[0.02, 0.032, 5.1]} />
        </mesh>
      ))}
      <mesh position={[-29.55, GROUND_Y + 0.86, RAMP_Z_CENTER]} material={mats.garageLightMat}>
        <boxGeometry args={[0.42, 0.03, 3.8]} />
      </mesh>

      {/* Split Deck Plinths & Crushed-Gravel Top Slabs (strictly Z = +6.92..+19.90) */}
      <mesh position={[-31.125, GROUND_Y + 0.57, 7.75]} geometry={geos.rightCheekPlinth} material={mats.deckConcreteMat} />
      <mesh position={[-31.125, DECK_TOP_Y - 0.04, 10.52]} geometry={geos.frontGravelTop} material={mats.gravelMat} receiveShadow />
      <mesh position={[-39.2, GROUND_Y + 0.57, 13.41]} geometry={geos.courtGravelPlinth} material={mats.deckConcreteMat} />
      <mesh position={[-39.2, DECK_TOP_Y - 0.04, 13.41]} geometry={geos.courtGravelTop} material={mats.gravelMat} receiveShadow />

      {/* Left Landscaped Green Terrace + Organic Leafy Boxwood Hedge */}
      <mesh position={[-31.075, GROUND_Y + 0.57, 16.985]} geometry={geos.leftTerracePlinth} material={mats.deckConcreteMat} />
      <mesh position={[-31.075, DECK_TOP_Y - 0.04, 16.985]} material={mats.deckLawnMat}>
        <boxGeometry args={[6.15, 0.08, 5.63]} />
      </mesh>
      <instancedMesh ref={hedgeClusterRef} args={[geos.hedgeClusterGeo, mats.hedgeLeafMat, hedgeClusters.length]} />

      {/* Concrete Coping Curbs & Fence Rails Enclosing Free Gravel Deck Edges */}
      <mesh position={[-28.08, DECK_TOP_Y + 0.02, 10.52]} material={mats.deckConcreteMat}>
        <boxGeometry args={[0.16, 0.08, 7.22]} />
      </mesh>
      <mesh position={[-28.08, DECK_TOP_Y + 0.94, 10.52]} material={mats.anthraciteMat}>
        <boxGeometry args={[0.055, 0.05, 7.18]} />
      </mesh>
      <mesh position={[-28.08, DECK_TOP_Y + 0.14, 10.52]} material={mats.anthraciteMat}>
        <boxGeometry args={[0.04, 0.036, 7.18]} />
      </mesh>
      <mesh position={[-31.14, DECK_TOP_Y + 0.02, 6.96]} material={mats.deckConcreteMat}>
        <boxGeometry args={[6.24, 0.08, 0.16]} />
      </mesh>
      <mesh position={[-31.14, DECK_TOP_Y + 0.94, 6.96]} material={mats.anthraciteMat}>
        <boxGeometry args={[6.18, 0.05, 0.055]} />
      </mesh>
      <mesh position={[-31.14, DECK_TOP_Y + 0.14, 6.96]} material={mats.anthraciteMat}>
        <boxGeometry args={[6.18, 0.036, 0.04]} />
      </mesh>
      <mesh position={[-44.14, DECK_TOP_Y + 0.02, 13.3]} material={mats.deckConcreteMat}>
        <boxGeometry args={[0.16, 0.08, 8.4]} />
      </mesh>
      <mesh position={[-44.14, DECK_TOP_Y + 0.94, 13.3]} material={mats.anthraciteMat}>
        <boxGeometry args={[0.055, 0.05, 8.35]} />
      </mesh>
      <mesh position={[-44.14, DECK_TOP_Y + 0.14, 13.3]} material={mats.anthraciteMat}>
        <boxGeometry args={[0.04, 0.036, 8.35]} />
      </mesh>
      <mesh position={[-39.18, DECK_TOP_Y + 0.02, 19.84]} material={mats.deckConcreteMat}>
        <boxGeometry args={[10.04, 0.08, 0.16]} />
      </mesh>
      <mesh position={[-39.18, DECK_TOP_Y + 0.94, 19.84]} material={mats.anthraciteMat}>
        <boxGeometry args={[9.98, 0.05, 0.055]} />
      </mesh>
      <mesh position={[-39.18, DECK_TOP_Y + 0.14, 19.84]} material={mats.anthraciteMat}>
        <boxGeometry args={[9.98, 0.036, 0.04]} />
      </mesh>
      <mesh position={[-31.14, DECK_TOP_Y + 0.03, RAMP_Z_SOUTH]} material={mats.deckConcreteMat}>
        <boxGeometry args={[6.18, 0.09, 0.14]} />
      </mesh>
      <instancedMesh ref={rampRailRef} args={[unitBox, mats.anthraciteMat, rampFencePickets.length]} />

      {/* Two Concrete Staircases Descending West from Gravel Deck into Courtyard A-II */}
      {[8.05, 18.55].map((sz, sti) => (
        <group key={`deck-stair-${sti}`} position={[-44.2, GROUND_Y, sz]}>
          {[0, 1, 2, 3, 4, 5, 6].map((st) => {
            const h = 1.22 - st * 0.175;
            return (
              <mesh
                key={`step-${st}`}
                position={[-0.15 - st * 0.3, h / 2, 0]}
                material={mats.deckConcreteMat}
                receiveShadow
              >
                <boxGeometry args={[0.32, h, 2.0]} />
              </mesh>
            );
          })}
          {[-1.02, 1.02].map((offZ, sdi) => (
            <React.Fragment key={`str-${sdi}`}>
              <mesh position={[-1.05, 0.62, offZ]} rotation={[0, 0, 0.52]} material={mats.deckConcreteMat}>
                <boxGeometry args={[2.35, 0.22, 0.12]} />
              </mesh>
              <mesh position={[-1.05, 1.48, offZ]} rotation={[0, 0, 0.52]} material={mats.anthraciteMat}>
                <boxGeometry args={[2.35, 0.045, 0.045]} />
              </mesh>
              <mesh position={[-0.12, 1.54, offZ]} material={mats.anthraciteMat}>
                <boxGeometry args={[0.04, 0.9, 0.04]} />
              </mesh>
              <mesh position={[-2.02, 0.54, offZ]} material={mats.anthraciteMat}>
                <boxGeometry args={[0.04, 0.9, 0.04]} />
              </mesh>
            </React.Fragment>
          ))}
        </group>
      ))}

      {/* Inner Courtyard A-II Curved Paved Walkway Loop & Central Rounded Green Island */}
      <mesh position={[-54.5, GROUND_Y + 0.03, 29.0]} material={mats.deckLawnMat}>
        <boxGeometry args={[20.5, 0.06, 43.0]} />
      </mesh>
      <mesh position={[0, GROUND_Y + 0.062, 0]} geometry={geos.courtWalkLoop} material={mats.gravelPathMat} receiveShadow />
      <mesh position={[0, GROUND_Y + 0.065, 0]} geometry={geos.courtCenterIsland} material={mats.deckLawnMat} receiveShadow />
      <mesh position={[0, GROUND_Y + 0.06, 0]} geometry={geos.courtCenterIslandCurb} material={mats.deckConcreteMat} />

      {/* Courtyard A-II Organic Rounded Playground nestled beside A-K2 */}
      <group
        name="courtyard-a-playground"
        position={[SITE_ZONES.A_PLAYGROUND.cx, GROUND_Y + 0.065, SITE_ZONES.A_PLAYGROUND.cz]}
        rotation={[0, K2_YAW, 0]}
      >
        <mesh geometry={geos.playPadRounded} material={mats.playPadMat} receiveShadow />
        <mesh geometry={geos.playPadCurb} material={mats.deckConcreteMat} />

        {/* Compact Nordic Play Tower + Yellow Panels + Silver Slide */}
        <group position={[-1.4, 0.05, -0.8]}>
          {[
            [-0.75, -0.75],
            [0.75, -0.75],
            [-0.75, 0.75],
            [0.75, 0.75],
          ].map(([px, pz], pi) => (
            <mesh key={`pt-${pi}`} position={[px, 1.32, pz]} material={mats.anthraciteMat}>
              <boxGeometry args={[0.1, 2.64, 0.1]} />
            </mesh>
          ))}
          <mesh position={[0, 1.22, 0]} material={mats.oakTimberMat}>
            <boxGeometry args={[1.65, 0.1, 1.65]} />
          </mesh>
          <mesh position={[0, 1.68, -0.76]} material={mats.playYellowMat}>
            <boxGeometry args={[1.5, 0.76, 0.06]} />
          </mesh>
          <mesh position={[-0.76, 1.68, 0]} material={mats.playYellowMat}>
            <boxGeometry args={[0.06, 0.76, 1.5]} />
          </mesh>
          <mesh position={[0, 1.68, 0.76]} material={mats.playYellowMat}>
            <boxGeometry args={[1.5, 0.76, 0.06]} />
          </mesh>
          <mesh position={[0, 2.68, -0.45]} rotation={[0.42, 0, 0]} material={mats.anthraciteMat}>
            <boxGeometry args={[1.9, 0.08, 1.05]} />
          </mesh>
          <mesh position={[0, 2.68, 0.45]} rotation={[-0.42, 0, 0]} material={mats.anthraciteMat}>
            <boxGeometry args={[1.9, 0.08, 1.05]} />
          </mesh>
          <mesh position={[1.75, 0.66, 0]} rotation={[0, 0, -0.54]} material={mats.galvanizedMat}>
            <boxGeometry args={[2.35, 0.06, 0.56]} />
          </mesh>
          <mesh position={[1.75, 0.76, -0.28]} rotation={[0, 0, -0.54]} material={mats.playYellowMat}>
            <boxGeometry args={[2.35, 0.18, 0.04]} />
          </mesh>
          <mesh position={[1.75, 0.76, 0.28]} rotation={[0, 0, -0.54]} material={mats.playYellowMat}>
            <boxGeometry args={[2.35, 0.18, 0.04]} />
          </mesh>
        </group>

        {/* A-Frame Double Swing Set */}
        <group position={[2.2, 0.05, 1.6]}>
          {[-1.35, 1.35].map((sx, si) => (
            <React.Fragment key={`sw-${si}`}>
              <mesh position={[sx, 1.15, -0.45]} rotation={[0.22, 0, 0]} material={mats.anthraciteMat}>
                <cylinderGeometry args={[0.045, 0.045, 2.4, 8]} />
              </mesh>
              <mesh position={[sx, 1.15, 0.45]} rotation={[-0.22, 0, 0]} material={mats.anthraciteMat}>
                <cylinderGeometry args={[0.045, 0.045, 2.4, 8]} />
              </mesh>
            </React.Fragment>
          ))}
          <mesh position={[0, 2.28, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.anthraciteMat}>
            <cylinderGeometry args={[0.05, 0.05, 2.9, 8]} />
          </mesh>
          {[-0.55, 0.55].map((cx, ci) => (
            <React.Fragment key={`seat-${ci}`}>
              <mesh position={[cx - 0.18, 1.42, 0]} material={mats.galvanizedMat}>
                <boxGeometry args={[0.018, 1.65, 0.018]} />
              </mesh>
              <mesh position={[cx + 0.18, 1.42, 0]} material={mats.galvanizedMat}>
                <boxGeometry args={[0.018, 1.65, 0.018]} />
              </mesh>
              <mesh position={[cx, 0.58, 0]} material={mats.playYellowMat}>
                <boxGeometry args={[0.44, 0.045, 0.2]} />
              </mesh>
            </React.Fragment>
          ))}
        </group>

        {/* Oak-rimmed Sandbox */}
        <group position={[-2.1, 0.05, 2.4]}>
          <mesh position={[0, 0.11, 0]} material={mats.oakTimberMat}>
            <boxGeometry args={[3.4, 0.22, 2.6]} />
          </mesh>
          <mesh position={[0, 0.18, 0]} material={mats.sandMat}>
            <boxGeometry args={[3.05, 0.14, 2.25]} />
          </mesh>
        </group>

        {/* 3 Modern Oak-Slat Courtyard Benches */}
        {[
          { x: 5.5, z: -2.2, ry: Math.PI / 2 },
          { x: -1.0, z: -5.1, ry: 0 },
          { x: 1.5, z: 5.2, ry: Math.PI },
        ].map((bn, bi) => (
          <group key={`cbench-${bi}`} position={[bn.x, 0.03, bn.z]} rotation={[0, bn.ry, 0]}>
            <mesh position={[-0.7, 0.24, 0]} material={mats.anthraciteMat}>
              <boxGeometry args={[0.06, 0.46, 0.48]} />
            </mesh>
            <mesh position={[0.7, 0.24, 0]} material={mats.anthraciteMat}>
              <boxGeometry args={[0.06, 0.46, 0.48]} />
            </mesh>
            <mesh position={[0, 0.46, 0.04]} material={mats.oakTimberMat}>
              <boxGeometry args={[1.7, 0.055, 0.44]} />
            </mesh>
            <mesh position={[0, 0.72, -0.19]} rotation={[-0.16, 0, 0]} material={mats.oakTimberMat}>
              <boxGeometry args={[1.7, 0.26, 0.045]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
});
