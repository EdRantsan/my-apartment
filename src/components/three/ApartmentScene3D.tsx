import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Html } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
  FloorplanData,
  Opening,
  Room,
  SelectedEntity,
  WallSegment,
} from '../../types/floorplan';
import { BalconyStructure3D } from './BalconyStructure3D';
import { Fixture3D } from './BathroomFixtures3D';
import { LivingRoomCurtains3D } from './Curtains3D';
import { Furniture3D } from './Furniture3D';
import { Door3D, Window3D } from './Openings3D';
import {
  CM_TO_M,
  createWorldUvBoxGeometry,
  polygonToShape,
  sliceWallWithOpenings,
} from './sceneUtils';
import {
  createBalconyDeckTexture,
  createChromeStudioEnvMap,
  createParquetTexture,
  createPlasterMicroTextures,
  createStoneTileTexture,
} from './textures3d';

const FLOOR_NORMAL_SCALE_PARQUET = new THREE.Vector2(0.08, 0.08);
const FLOOR_NORMAL_SCALE_TILE = new THREE.Vector2(0.09, 0.09);
const FLOOR_NORMAL_SCALE_BALCONY = new THREE.Vector2(0.26, 0.26);

/** Standard new-build Bathroom A1-4 IP44 recessed LED downlight positions (2x2 grid in world XZ meters). */
const BATHROOM_SPOT_POSITIONS: ReadonlyArray<readonly [number, number]> = [
  [6.164, 8.399],
  [7.401, 8.399],
  [6.164, 9.02], // Shifted cleanly 20 cm in front of the 235 cm built-in laundry/Vallox cabinet
  [7.401, 9.314],
];

/** Interior white matte baseboard segments [x1_cm, y1_cm, x2_cm, y2_cm] (skipping doorways & built-in wardrobes). */
const BASEBOARD_SEGMENTS_CM: ReadonlyArray<readonly [number, number, number, number]> = [
  // Bedroom A1-3
  [200.0, 30.8, 569.0, 30.8],
  [200.8, 30.0, 200.8, 302.6],
  [200.0, 301.8, 464.0, 301.8],
  [554.0, 301.8, 569.0, 301.8],
  // Living room & Kitchen A1-2
  [200.0, 315.8, 464.0, 315.8],
  [554.0, 315.75, 643.0, 315.75],
  // Kitchen niche & riser (x=641.5..842.1, y=235.0..315.0)
  [642.25, 235.0, 642.25, 315.0],
  [643.0, 235.75, 780.4, 235.75],
  [781.15, 235.0, 781.15, 301.1],
  [780.4, 301.85, 840.6, 301.85],
  [200.8, 315.0, 200.8, 359.1],
  [200.8, 454.0, 200.8, 655.1],
  [200.0, 654.3, 442.0, 654.3],
  [532.0, 654.35, 556.0, 654.35],
  [841.35, 301.1, 841.35, 584.1],
  [663.0, 583.35, 840.6, 583.35],
  // Hallway passage pier (wall-part-living-hall-v: x=664.5..676.9, y=584.1..661.6)
  [663.75, 584.1, 663.75, 663.1],
  [664.5, 662.35, 678.4, 662.35],
  [677.65, 656.6, 677.65, 661.6],
  // Bedroom A1-5
  [200.0, 668.5, 442.0, 668.5],
  [532.0, 668.5, 541.9, 668.5],
  [200.8, 667.7, 200.8, 1002.7],
  [200.0, 1001.9, 481.9, 1001.9],
  [541.1, 667.7, 541.1, 762.7],
  // Hallway A1-1
  [555.25, 655.1, 555.25, 781.7],
  [556.0, 780.95, 637.0, 780.95],
  [717.0, 780.9, 842.1, 780.9],
  [841.3, 656.6, 841.3, 666.7],
  [841.3, 773.7, 841.3, 781.7],
];

/**
 * World-meter UV mapped wall tile plane so every single Eterea Avorio 60x120 cm tile
 * has exact 0.60 m x 1.20 m vertical dimensions and aligned grout seams around the bathroom.
 */
const WorldUvTileWall = React.memo(function WorldUvTileWall({
  position,
  rotationY,
  widthM,
  heightM,
  bottomM = 0,
  uStartM = 0,
  material,
}: {
  position: [number, number, number];
  rotationY: number;
  widthM: number;
  heightM: number;
  bottomM?: number;
  uStartM?: number;
  material: THREE.MeshStandardMaterial;
}) {
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(widthM, heightM);
    const uvAttr = geo.attributes.uv;
    uvAttr.setXY(0, uStartM, bottomM + heightM);
    uvAttr.setXY(1, uStartM + widthM, bottomM + heightM);
    uvAttr.setXY(2, uStartM, bottomM);
    uvAttr.setXY(3, uStartM + widthM, bottomM);
    uvAttr.needsUpdate = true;
    return geo;
  }, [widthM, heightM, bottomM, uStartM]);

  useEffect(() => {
    return () => geometry.dispose();
  }, [geometry]);

  return (
    <mesh
      position={position}
      rotation={[0, rotationY, 0]}
      geometry={geometry}
      material={material}
      receiveShadow
    />
  );
});

/**
 * Architectural trim elements:
 * - All 29 interior white matte baseboards batched into 1 InstancedMesh draw call
 * - Bathroom A1-4 Eterea Avorio 60x120 cm vertical wall tile cladding (shared material)
 * - Ceiling drop soffit between Living Room (260 cm) and Hallway A1-1 (235 cm)
 */
const ArchitecturalDetails3D = React.memo(function ArchitecturalDetails3D({
  maxWallHeightCm,
  bathWallTileMat,
  wallMat,
}: {
  maxWallHeightCm: number;
  bathWallTileMat: THREE.MeshStandardMaterial;
  wallMat: THREE.MeshStandardMaterial;
}) {
  const baseboardsRef = useRef<THREE.InstancedMesh>(null);
  const bathWallH = Math.min(235, maxWallHeightCm) * CM_TO_M;
  const doorTopH = Math.min(210, maxWallHeightCm) * CM_TO_M;
  const soffitHeightM =
    maxWallHeightCm > 235 ? (Math.min(260, maxWallHeightCm) - 235) * CM_TO_M : 0;

  const { unitBoxGeo, baseboardMat } = useMemo(
    () => ({
      unitBoxGeo: new THREE.BoxGeometry(1, 1, 1),
      baseboardMat: new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.32 }),
    }),
    [],
  );

  const soffitGeo = useMemo(
    () => (soffitHeightM > 0.001 ? createWorldUvBoxGeometry(1.1, soffitHeightM, 0.02) : null),
    [soffitHeightM],
  );

  useEffect(() => {
    return () => {
      unitBoxGeo.dispose();
      baseboardMat.dispose();
    };
  }, [unitBoxGeo, baseboardMat]);

  useEffect(() => {
    return () => {
      soffitGeo?.dispose();
    };
  }, [soffitGeo]);

  useLayoutEffect(() => {
    const inst = baseboardsRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    const hM = 0.07;
    const thickM = 0.015;
    BASEBOARD_SEGMENTS_CM.forEach(([x1, y1, x2, y2], idx) => {
      const isHoriz = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
      const lenM = Math.hypot(x2 - x1, y2 - y1) * CM_TO_M;
      dummy.position.set(((x1 + x2) / 2) * CM_TO_M, hM / 2, ((y1 + y2) / 2) * CM_TO_M);
      dummy.scale.set(isHoriz ? lenM : thickM, hM, isHoriz ? thickM : lenM);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, []);

  return (
    <group>
      {/* 1. Bathroom A1-4 Eterea Avorio 600x1200 mm Wall Tile Cladding */}
      {bathWallH > 0.05 && (
        <group>
          <WorldUvTileWall
            position={[5.551, bathWallH / 2, 8.934]}
            rotationY={Math.PI / 2}
            widthM={1.986}
            heightM={bathWallH}
            uStartM={0}
            material={bathWallTileMat}
          />
          <WorldUvTileWall
            position={[8.014, bathWallH / 2, 8.856]}
            rotationY={-Math.PI / 2}
            widthM={1.83}
            heightM={bathWallH}
            uStartM={0}
            material={bathWallTileMat}
          />
          <WorldUvTileWall
            position={[7.1325, bathWallH / 2, 9.765]}
            rotationY={Math.PI}
            widthM={1.775}
            heightM={bathWallH}
            uStartM={0.7}
            material={bathWallTileMat}
          />
          <WorldUvTileWall
            position={[6.239, bathWallH / 2, 9.849]}
            rotationY={-Math.PI / 2}
            widthM={0.156}
            heightM={bathWallH}
            uStartM={1.83}
            material={bathWallTileMat}
          />
          <WorldUvTileWall
            position={[5.895, bathWallH / 2, 9.921]}
            rotationY={Math.PI}
            widthM={0.7}
            heightM={bathWallH}
            uStartM={0}
            material={bathWallTileMat}
          />
          <WorldUvTileWall
            position={[5.9575, bathWallH / 2, 7.947]}
            rotationY={0}
            widthM={0.825}
            heightM={bathWallH}
            uStartM={0}
            material={bathWallTileMat}
          />
          <WorldUvTileWall
            position={[7.595, bathWallH / 2, 7.947]}
            rotationY={0}
            widthM={0.85}
            heightM={bathWallH}
            uStartM={1.625}
            material={bathWallTileMat}
          />
          {bathWallH > doorTopH + 0.01 && (
            <WorldUvTileWall
              position={[6.77, doorTopH + (bathWallH - doorTopH) / 2, 7.947]}
              rotationY={0}
              widthM={0.8}
              heightM={bathWallH - doorTopH}
              bottomM={doorTopH}
              uStartM={0.825}
              material={bathWallTileMat}
            />
          )}
        </group>
      )}

      {/* 2. White Matte Architectural Baseboards (1 InstancedMesh draw call for all 29 segments) */}
      <instancedMesh
        ref={baseboardsRef}
        args={[unitBoxGeo, baseboardMat, BASEBOARD_SEGMENTS_CM.length]}
        receiveShadow
      />

      {/* 3. Ceiling Drop Bulkhead flush with Bedroom A1-5 wall face (z = 6.551 m, 235 -> 260 cm) */}
      {soffitGeo && (
        <mesh
          position={[6.095, 2.35 + soffitHeightM / 2, 6.561]}
          geometry={soffitGeo}
          material={wallMat}
          castShadow
          receiveShadow
        />
      )}
    </group>
  );
});

export interface ApartmentScene3DProps {
  data: FloorplanData;
  maxWallHeightCm: number;
  openDoors: Record<string, boolean>;
  showRoomBadges: boolean;
  isWalkMode: boolean;
  selectedEntity: SelectedEntity;
  onSelectEntity: (entity: SelectedEntity) => void;
  onToggleDoor: (doorId: string) => void;
  onTeleportToPoint?: (worldPos: [number, number, number]) => void;
}

export const ApartmentScene3D = React.memo(function ApartmentScene3D({
  data,
  maxWallHeightCm,
  openDoors,
  showRoomBadges,
  isWalkMode,
  selectedEntity,
  onSelectEntity,
  onToggleDoor,
  onTeleportToPoint,
}: ApartmentScene3DProps) {
  const invalidate = useThree((s) => s.invalidate);

  // Photographic & studio materials shared across the entire apartment (all properly disposed on unmount)
  const textures = useMemo(() => {
    const parquet = createParquetTexture(invalidate);
    const hallwayTile = createStoneTileTexture(
      data.finishes.hallwayTile.colorHex,
      data.finishes.hallwayTile.groutHex,
      data.finishes.hallwayTile.sizeCm[0] * CM_TO_M,
      data.finishes.hallwayTile.sizeCm[1] * CM_TO_M,
      'hallway',
      invalidate,
    );
    const bathroomTile = createStoneTileTexture(
      data.finishes.bathroomFloorTile.colorHex,
      data.finishes.bathroomFloorTile.groutHex,
      data.finishes.bathroomFloorTile.sizeCm[0] * CM_TO_M,
      data.finishes.bathroomFloorTile.sizeCm[1] * CM_TO_M,
      'bath-floor',
      invalidate,
    );
    const bathroomWallTile = createStoneTileTexture(
      data.finishes.bathroomWallTile.colorHex,
      data.finishes.bathroomFloorTile.groutHex,
      data.finishes.bathroomWallTile.sizeCm[0] * CM_TO_M,
      data.finishes.bathroomWallTile.sizeCm[1] * CM_TO_M,
      'bath-wall',
      invalidate,
    );
    const balconyDeck = createBalconyDeckTexture();
    const plaster = createPlasterMicroTextures();
    const chromeEnvMap = createChromeStudioEnvMap();

    return { parquet, hallwayTile, bathroomTile, bathroomWallTile, balconyDeck, plaster, chromeEnvMap };
  }, [data.finishes, invalidate]);

  // Note: procedural PBR textures are cached at module level in textures3d.ts for 0 ms 2D <-> 3D re-entry.

  const wallPaintHex = data.finishes.wallPaint.colorHex;

  // Shared PBR material pool backed by the scene-wide <Environment> studio IBL (zero duplicate shaders)
  const mats = useMemo(() => {
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#F2F5F8',
      metalness: 0.96,
      roughness: 0.08,
      envMap: textures.chromeEnvMap,
      envMapIntensity: 1.35,
    });
    const brushedSilverMat = new THREE.MeshStandardMaterial({
      color: '#E2E6EC',
      metalness: 0.88,
      roughness: 0.24,
      envMap: textures.chromeEnvMap,
      envMapIntensity: 1.15,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: wallPaintHex,
      normalMap: textures.plaster.normalMap,
      normalScale: new THREE.Vector2(0.04, 0.04),
      roughnessMap: textures.plaster.roughnessMap,
      roughness: 1.0,
      envMapIntensity: 0.55,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: '#FAF8F4',
      normalMap: textures.plaster.normalMap,
      normalScale: new THREE.Vector2(0.025, 0.025),
      roughnessMap: textures.plaster.roughnessMap,
      roughness: 1.0,
      envMapIntensity: 0.45,
    });
    const shaftMat = new THREE.MeshStandardMaterial({
      color: '#DDD8CE',
      normalMap: textures.plaster.normalMap,
      normalScale: new THREE.Vector2(0.035, 0.035),
      roughnessMap: textures.plaster.roughnessMap,
      roughness: 1.0,
      envMapIntensity: 0.5,
    });
    const bathWallTileMat = new THREE.MeshStandardMaterial({
      map: textures.bathroomWallTile.map,
      normalMap: textures.bathroomWallTile.normalMap,
      normalScale: new THREE.Vector2(0.11, 0.11),
      roughnessMap: textures.bathroomWallTile.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.48,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const pvcFrameMat = new THREE.MeshStandardMaterial({
      color: '#F4F2EC',
      roughness: 0.38,
      envMapIntensity: 0.7,
    });
    const exteriorFrameMat = new THREE.MeshStandardMaterial({
      color: '#363B40',
      roughness: 0.42,
      metalness: 0.14,
      envMapIntensity: 0.9,
    });
    const windowSillMat = new THREE.MeshStandardMaterial({
      color: '#FAF8F5',
      roughness: 0.35,
      envMapIntensity: 0.75,
    });
    const exteriorSillMat = new THREE.MeshStandardMaterial({
      color: '#2E3338',
      roughness: 0.36,
      metalness: 0.52,
      envMapIntensity: 1.15,
    });
    // High-clarity architectural glass using scene IBL reflections instead of expensive full-scene transmission pass
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#DCEEF8',
      transparent: true,
      opacity: 0.24,
      roughness: 0.06,
      metalness: 0.08,
      reflectivity: 0.9,
      envMapIntensity: 1.8,
      depthWrite: false,
    });
    const wardrobeSeamMat = new THREE.MeshStandardMaterial({ color: '#C8C2B6', roughness: 0.6 });
    const spotBezelMat = new THREE.MeshStandardMaterial({ color: '#F7F6F2', roughness: 0.35 });
    const spotBaffleMat = new THREE.MeshStandardMaterial({ color: '#D6D3CB', roughness: 0.65 });
    const spotDiffuserMat = new THREE.MeshStandardMaterial({
      color: '#FFFDF9',
      emissive: '#FFF5E6',
      emissiveIntensity: 2.0,
      toneMapped: false,
      roughness: 0.25,
    });
    const parquetFloorMat = new THREE.MeshStandardMaterial({
      map: textures.parquet.map,
      normalMap: textures.parquet.normalMap,
      normalScale: FLOOR_NORMAL_SCALE_PARQUET,
      roughnessMap: textures.parquet.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.42,
    });
    const hallwayTileFloorMat = new THREE.MeshStandardMaterial({
      map: textures.hallwayTile.map,
      normalMap: textures.hallwayTile.normalMap,
      normalScale: FLOOR_NORMAL_SCALE_TILE,
      roughnessMap: textures.hallwayTile.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.42,
    });
    const bathroomTileFloorMat = new THREE.MeshStandardMaterial({
      map: textures.bathroomTile.map,
      normalMap: textures.bathroomTile.normalMap,
      normalScale: FLOOR_NORMAL_SCALE_TILE,
      roughnessMap: textures.bathroomTile.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.42,
    });
    const balconyDeckFloorMat = new THREE.MeshStandardMaterial({
      map: textures.balconyDeck.map,
      normalMap: textures.balconyDeck.normalMap,
      normalScale: FLOOR_NORMAL_SCALE_BALCONY,
      roughnessMap: textures.balconyDeck.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.42,
    });

    return {
      chromeMat,
      brushedSilverMat,
      wallMat,
      ceilingMat,
      shaftMat,
      bathWallTileMat,
      pvcFrameMat,
      exteriorFrameMat,
      windowSillMat,
      exteriorSillMat,
      glassMat,
      wardrobeSeamMat,
      spotBezelMat,
      spotBaffleMat,
      spotDiffuserMat,
      parquetFloorMat,
      hallwayTileFloorMat,
      bathroomTileFloorMat,
      balconyDeckFloorMat,
    };
  }, [wallPaintHex, textures]);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [mats]);

  const openingMaterials = useMemo(
    () => ({
      pvcFrameMat: mats.pvcFrameMat,
      exteriorFrameMat: mats.exteriorFrameMat,
      windowSillMat: mats.windowSillMat,
      exteriorSillMat: mats.exteriorSillMat,
      glassMat: mats.glassMat,
      chromeMat: mats.chromeMat,
      brushedSilverMat: mats.brushedSilverMat,
    }),
    [mats],
  );

  const openingsByWallId = useMemo(() => {
    const map = new Map<string, Opening[]>();
    for (const op of data.openings) {
      const list = map.get(op.wallId) ?? [];
      list.push(op);
      map.set(op.wallId, list);
    }
    return map;
  }, [data.openings]);

  const roomFloorGeometries = useMemo(() => {
    return data.rooms.map((room) => {
      const geo = new THREE.ExtrudeGeometry(polygonToShape(room.polygon), {
        depth: 0.03,
        bevelEnabled: false,
      });
      const tileGeo = room.tilePolygon
        ? new THREE.ExtrudeGeometry(polygonToShape(room.tilePolygon), {
            depth: 0.004,
            bevelEnabled: false,
          })
        : null;

      // Align the 235 cm hallway ceiling drop flush with the Bedroom A1-5 wall (y = 655.1)
      // while extending the 260 cm living-room ceiling seamlessly over the 110x71 cm passage.
      let ceilingGeo: THREE.ExtrudeGeometry | null = null;
      if (room.id === 'room-a1-1') {
        ceilingGeo = new THREE.ExtrudeGeometry(
          polygonToShape([
            { x: 554.5, y: 657.1 },
            { x: 664.5, y: 657.1 },
            { x: 664.5, y: 661.6 },
            { x: 676.9, y: 661.6 },
            { x: 676.9, y: 596.6 },
            { x: 842.1, y: 596.6 },
            { x: 842.1, y: 781.7 },
            { x: 554.5, y: 781.7 },
          ]),
          { depth: 0.03, bevelEnabled: false },
        );
      } else if (room.id === 'room-a1-2') {
        ceilingGeo = new THREE.ExtrudeGeometry(
          polygonToShape([
            { x: 200.0, y: 315.0 },
            { x: 641.5, y: 315.0 },
            { x: 641.5, y: 235.0 },
            { x: 781.9, y: 235.0 },
            { x: 781.9, y: 301.1 },
            { x: 842.1, y: 301.1 },
            { x: 842.1, y: 584.1 },
            { x: 664.5, y: 584.1 },
            { x: 664.5, y: 655.1 },
            { x: 200.0, y: 655.1 },
          ]),
          { depth: 0.03, bevelEnabled: false },
        );
      }

      return { room, geo, tileGeo, ceilingGeo };
    });
  }, [data.rooms]);

  useEffect(() => {
    return () => {
      roomFloorGeometries.forEach(({ geo, tileGeo, ceilingGeo }) => {
        geo.dispose();
        tileGeo?.dispose();
        ceilingGeo?.dispose();
      });
    };
  }, [roomFloorGeometries]);

  const doorwayFloorGeos = useMemo(() => {
    const mk = (x1: number, y1: number, x2: number, y2: number) =>
      new THREE.ExtrudeGeometry(
        polygonToShape([
          { x: x1, y: y1 },
          { x: x2, y: y1 },
          { x: x2, y: y2 },
          { x: x1, y: y2 },
        ]),
        { depth: 0.03, bevelEnabled: false },
      );
    return {
      bath: mk(637.0, 781.7, 717.0, 794.1),
      bed3: mk(464.0, 302.6, 554.0, 315.0),
      bed5: mk(442.0, 655.1, 532.0, 667.7),
      entry: mk(842.1, 666.7, 860.0, 773.7),
      balcony: mk(176.4, 359.1, 200.0, 454.0),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(doorwayFloorGeos).forEach((g) => g.dispose());
    };
  }, [doorwayFloorGeos]);

  // Merge all static solid + sliced walls into 1 draw call (and all shafts into 1 draw call)
  const { mergedWallsGeo, mergedShaftsGeo, balconyFinWall } = useMemo(() => {
    const wallParts: THREE.BufferGeometry[] = [];
    const shaftParts: THREE.BufferGeometry[] = [];
    let finWall: WallSegment | undefined;

    const toCleanNonIndexed = (raw: THREE.BufferGeometry): THREE.BufferGeometry => {
      const geo = raw.index ? raw.toNonIndexed() : raw;
      if (geo !== raw) raw.dispose();
      geo.clearGroups();
      return geo;
    };

    for (const wall of data.walls) {
      if (wall.role === 'balcony-wall') {
        finWall = wall;
        continue;
      }
      if (wall.role === 'balcony-railing') continue;

      const wallOpenings = openingsByWallId.get(wall.id);
      if (!wallOpenings || wallOpenings.length === 0) {
        const hM = Math.max(0.05, Math.min(wall.heightCm, maxWallHeightCm) * CM_TO_M);
        // Bake true height & world rotation directly so plaster UVs stay 1:1 world-meter scale
        const raw = new THREE.ExtrudeGeometry(polygonToShape(wall.polygon), {
          depth: hM,
          bevelEnabled: false,
        });
        raw.rotateX(-Math.PI / 2);
        wallParts.push(toCleanNonIndexed(raw));
      } else {
        const wallSlices = sliceWallWithOpenings(wall, wallOpenings, maxWallHeightCm);
        for (const box of wallSlices) {
          const w = (box.maxX - box.minX) * CM_TO_M;
          const d = (box.maxY - box.minY) * CM_TO_M;
          const h = (box.topCm - box.bottomCm) * CM_TO_M;
          const cx = ((box.minX + box.maxX) / 2) * CM_TO_M;
          const cy = ((box.bottomCm + box.topCm) / 2) * CM_TO_M;
          const cz = ((box.minY + box.maxY) / 2) * CM_TO_M;
          const raw = createWorldUvBoxGeometry(w, h, d);
          raw.translate(cx, cy, cz);
          wallParts.push(toCleanNonIndexed(raw));
        }
      }
    }

    for (const shaft of data.shafts) {
      const hM = Math.max(0.05, Math.min(shaft.heightCm, maxWallHeightCm) * CM_TO_M);
      const raw = new THREE.ExtrudeGeometry(polygonToShape(shaft.polygon), {
        depth: hM,
        bevelEnabled: false,
      });
      raw.rotateX(-Math.PI / 2);
      shaftParts.push(toCleanNonIndexed(raw));
    }

    const wallsMerged = wallParts.length > 0 ? mergeGeometries(wallParts, false) : null;
    const shaftsMerged = shaftParts.length > 0 ? mergeGeometries(shaftParts, false) : null;
    wallParts.forEach((g) => g.dispose());
    shaftParts.forEach((g) => g.dispose());

    return {
      mergedWallsGeo: wallsMerged,
      mergedShaftsGeo: shaftsMerged,
      balconyFinWall: finWall,
    };
  }, [data.walls, data.shafts, openingsByWallId, maxWallHeightCm]);

  useEffect(() => {
    return () => {
      mergedWallsGeo?.dispose();
      mergedShaftsGeo?.dispose();
    };
  }, [mergedWallsGeo, mergedShaftsGeo]);

  const handleSelectOpening = useCallback(
    (id: string) => onSelectEntity({ kind: 'opening', id }),
    [onSelectEntity],
  );
  const handleSelectFixture = useCallback(
    (id: string) => onSelectEntity({ kind: 'fixture', id }),
    [onSelectEntity],
  );
  const handleSelectFurniture = useCallback(
    (id: string) => onSelectEntity({ kind: 'furniture', id }),
    [onSelectEntity],
  );

  const getSharedFloorMaterial = (room: Room): THREE.MeshStandardMaterial => {
    if (room.category === 'bathroom') return mats.bathroomTileFloorMat;
    if (room.category === 'balcony') return mats.balconyDeckFloorMat;
    if (room.category === 'hallway' && !room.tilePolygon) return mats.hallwayTileFloorMat;
    return mats.parquetFloorMat;
  };

  const getFloorMaterialProps = (room: Room) => {
    if (room.category === 'bathroom') {
      return {
        map: textures.bathroomTile.map,
        normalMap: textures.bathroomTile.normalMap,
        roughnessMap: textures.bathroomTile.roughnessMap,
        normalScale: FLOOR_NORMAL_SCALE_TILE,
      };
    }
    if (room.category === 'balcony') {
      return {
        map: textures.balconyDeck.map,
        normalMap: textures.balconyDeck.normalMap,
        roughnessMap: textures.balconyDeck.roughnessMap,
        normalScale: FLOOR_NORMAL_SCALE_BALCONY,
      };
    }
    if (room.category === 'hallway' && !room.tilePolygon) {
      return {
        map: textures.hallwayTile.map,
        normalMap: textures.hallwayTile.normalMap,
        roughnessMap: textures.hallwayTile.roughnessMap,
        normalScale: FLOOR_NORMAL_SCALE_TILE,
      };
    }
    return {
      map: textures.parquet.map,
      normalMap: textures.parquet.normalMap,
      roughnessMap: textures.parquet.roughnessMap,
      normalScale: FLOOR_NORMAL_SCALE_PARQUET,
    };
  };

  return (
    <group>
      {/* 1. Room Floors, Split Tile/Parquet in Hallway A1-1, Ceilings & Double-Click Teleport */}
      {roomFloorGeometries.map(({ room, geo, tileGeo, ceilingGeo }) => {
        const isSelected = selectedEntity?.kind === 'room' && selectedEntity.id === room.id;
        const elevM = room.floorElevationCm * CM_TO_M;

        const handleFloorDoubleClick = (e: ThreeEvent<MouseEvent>) => {
          if (!onTeleportToPoint) return;
          e.stopPropagation();
          onTeleportToPoint([e.point.x, 1.62, e.point.z]);
        };

        const floorMat = getFloorMaterialProps(room);
        const sharedFloorMat = getSharedFloorMaterial(room);

        return (
          <group key={room.id}>
            <mesh
              geometry={geo}
              material={isSelected ? undefined : sharedFloorMat}
              position={[0, elevM - 0.03, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              receiveShadow
              onClick={(e) => {
                e.stopPropagation();
                onSelectEntity({ kind: 'room', id: room.id });
              }}
              onDoubleClick={handleFloorDoubleClick}
            >
              {isSelected && (
                <meshStandardMaterial
                  map={floorMat.map}
                  normalMap={floorMat.normalMap}
                  normalScale={floorMat.normalScale}
                  roughnessMap={floorMat.roughnessMap}
                  roughness={1.0}
                  metalness={0.0}
                  envMapIntensity={0.42}
                  emissive="#D97706"
                  emissiveIntensity={0.12}
                />
              )}
            </mesh>

            {/* Hallway A1-1 Tile Overlay (Tuscania Eterea Avorio 61x61 from y=655.1 to 781.7 cm) */}
            {tileGeo && (
              <mesh
                geometry={tileGeo}
                material={isSelected ? undefined : mats.hallwayTileFloorMat}
                position={[0, elevM + 0.0008, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
                receiveShadow
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectEntity({ kind: 'room', id: room.id });
                }}
                onDoubleClick={handleFloorDoubleClick}
              >
                {isSelected && (
                  <meshStandardMaterial
                    map={textures.hallwayTile.map}
                    normalMap={textures.hallwayTile.normalMap}
                    normalScale={FLOOR_NORMAL_SCALE_TILE}
                    roughnessMap={textures.hallwayTile.roughnessMap}
                    roughness={1.0}
                    metalness={0.0}
                    envMapIntensity={0.42}
                    emissive="#D97706"
                    emissiveIntensity={0.12}
                  />
                )}
              </mesh>
            )}

            {/* Silver Aluminum Threshold Strip at y = 655.1 cm */}
            {room.id === 'room-a1-1' && (
              <mesh
                position={[6.095, 0.003, 6.551]}
                material={mats.brushedSilverMat}
                receiveShadow
              >
                <boxGeometry args={[1.1, 0.005, 0.018]} />
              </mesh>
            )}

            {/* First-Person Ceiling Slab per room */}
            {isWalkMode && room.category !== 'balcony' && (
              <mesh
                geometry={ceilingGeo ?? geo}
                material={mats.ceilingMat}
                position={[0, room.ceilingHeightCm * CM_TO_M, 0]}
                scale={[1, 1, 5]}
                rotation={[-Math.PI / 2, 0, 0]}
                castShadow
                receiveShadow
              />
            )}

            {/* Standard New-Build Bathroom A1-4 Recessed IP44 LED Downlights (2x2 grid, 4000K, flush at y=235 cm) */}
            {isWalkMode && room.id === 'room-a1-4' && (
              <group>
                {BATHROOM_SPOT_POSITIONS.map(([sx, sz], idx) => (
                  <group key={`bath-spot-${idx}`} position={[sx, 2.35, sz]}>
                    <mesh position={[0, -0.0015, 0]} material={mats.spotBezelMat}>
                      <cylinderGeometry args={[0.052, 0.054, 0.003, 24]} />
                    </mesh>
                    <mesh position={[0, -0.0032, 0]} material={mats.spotBaffleMat}>
                      <cylinderGeometry args={[0.041, 0.041, 0.002, 24]} />
                    </mesh>
                    <mesh position={[0, -0.0044, 0]} material={mats.spotDiffuserMat}>
                      <cylinderGeometry args={[0.038, 0.038, 0.002, 24]} />
                    </mesh>
                  </group>
                ))}
              </group>
            )}

            {/* Floating 3D Room Badge */}
            {showRoomBadges && (
              <Html
                position={[room.labelPoint.x * CM_TO_M, 0.12, room.labelPoint.y * CM_TO_M]}
                center
                distanceFactor={8}
                zIndexRange={[10, 0]}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectEntity({ kind: 'room', id: room.id });
                  }}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap transition-all cursor-pointer shadow-sm border ${
                    isSelected
                      ? 'bg-[#27272A] text-[#FAF8F3] border-[#27272A]'
                      : 'bg-[#FCFBF8]/90 text-[#292524] border-[#D6D3CB] hover:bg-[#FCFBF8]'
                  }`}
                >
                  <span className="font-mono-num text-[10px] opacity-70 mr-1">{room.code}</span>
                  <span>{room.name}</span>
                  <span className="font-mono-num font-semibold ml-1">{room.areaM2} м²</span>
                </button>
              </Html>
            )}
          </group>
        );
      })}

      {/* 1b. Doorway Floor Threshold Inlays (shared floor materials -> seamless IBL reflection & tone) */}
      <group>
        <mesh
          geometry={doorwayFloorGeos.bath}
          material={mats.bathroomTileFloorMat}
          position={[0, -0.03, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        />
        {[doorwayFloorGeos.bed3, doorwayFloorGeos.bed5, doorwayFloorGeos.balcony].map(
          (geo, idx) => (
            <mesh
              key={`parquet-inlay-${idx}`}
              geometry={geo}
              material={mats.parquetFloorMat}
              position={[0, -0.03, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              receiveShadow
            />
          ),
        )}
        <mesh
          geometry={doorwayFloorGeos.entry}
          material={mats.hallwayTileFloorMat}
          position={[0, -0.03, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        />
      </group>

      {/* 1c. Solid Full-Apartment Upper Roof Slab in First-Person Walk Mode */}
      {isWalkMode && (
        <mesh position={[5.11, 2.7, 5.16]} material={mats.ceilingMat} castShadow>
          <boxGeometry args={[7.04, 0.16, 10.2]} />
        </mesh>
      )}

      {/* 1d. Optimized Interior Point Lights (3 total instead of 6 -> 2x lighter fragment shader) */}
      {/* Two balanced 4000K bathroom lights covering West (sink/toilet) & East (bathtub) zones evenly */}
      <pointLight
        position={[6.18, 2.22, 8.85]}
        color="#FFF7EB"
        intensity={isWalkMode ? 2.45 : 0.95}
        distance={4.4}
        decay={1.2}
      />
      <pointLight
        position={[7.4, 2.22, 8.85]}
        color="#FFF7EB"
        intensity={isWalkMode ? 2.45 : 0.95}
        distance={4.4}
        decay={1.2}
      />
      {/* Windowless hallway A1-1 neutral fill */}
      <pointLight
        position={[7.05, 2.12, 6.95]}
        color="#FFFDF8"
        intensity={isWalkMode ? 1.9 : 0.65}
        distance={4.5}
        decay={1.2}
      />

      {/* 2. All Solid & Sliced Interior/Exterior Walls batched into 1 draw call */}
      {mergedWallsGeo && (
        <mesh
          geometry={mergedWallsGeo}
          material={mats.wallMat}
          castShadow
          receiveShadow
        />
      )}

      {/* 3. Architectural Details: Bathroom Wall Tiles, Instanced Baseboards, Hallway Soffit (always enabled) */}
      <ArchitecturalDetails3D
        maxWallHeightCm={maxWallHeightCm}
        bathWallTileMat={mats.bathWallTileMat}
        wallMat={mats.wallMat}
      />

      {/* 4. Architectural Balcony A1-6 (Instanced metal lamellas, orange rail, graphite fin, canopy) */}
      <BalconyStructure3D
        maxWallHeightCm={maxWallHeightCm}
        wallMat={mats.wallMat}
        balconyFinWall={balconyFinWall}
      />

      {/* 5. All Engineering Shafts & Risers batched into 1 draw call */}
      {mergedShaftsGeo && (
        <mesh
          geometry={mergedShaftsGeo}
          material={mats.shaftMat}
          castShadow
          receiveShadow
        />
      )}

      {/* 7. 3D Windows & Interactive 3D Doors */}
      {data.openings.map((op) => {
        const isSelected = selectedEntity?.kind === 'opening' && selectedEntity.id === op.id;
        if (op.type === 'window') {
          return (
            <Window3D
              key={op.id}
              opening={op}
              maxWallHeightCm={maxWallHeightCm}
              materials={openingMaterials}
              onSelectOpening={handleSelectOpening}
            />
          );
        }
        return (
          <Door3D
            key={op.id}
            opening={op}
            isOpen={Boolean(openDoors[op.id])}
            isSelected={isSelected}
            entryDoorHex={data.finishes.entryDoor.colorHex}
            interiorDoorHex={data.finishes.interiorDoor.colorHex}
            materials={openingMaterials}
            onToggleDoor={onToggleDoor}
            onSelectOpening={handleSelectOpening}
          />
        );
      })}

      {/* 8. 3D Bathroom & Heating Fixtures */}
      {data.fixtures.map((fixture) => (
        <Fixture3D
          key={fixture.id}
          fixture={fixture}
          isSelected={selectedEntity?.kind === 'fixture' && selectedEntity.id === fixture.id}
          chromeMat={mats.chromeMat}
          brushedSilverMat={mats.brushedSilverMat}
          wallTileMap={textures.bathroomWallTile.map}
          onSelect={handleSelectFixture}
        />
      ))}

      {/* 9. 3D Built-in Wardrobes, IKEA KIVIK, IKEA EKET & Xiaomi TV */}
      {data.furniture.map((item) => (
        <Furniture3D
          key={item.id}
          item={item}
          isSelected={selectedEntity?.kind === 'furniture' && selectedEntity.id === item.id}
          maxWallHeightCm={maxWallHeightCm}
          brushedSilverMat={mats.brushedSilverMat}
          seamMat={mats.wardrobeSeamMat}
          onSelect={handleSelectFurniture}
        />
      ))}

      {/* 10. Living Room Wall-to-Wall Floor-to-Ceiling Sheer Curtains on Ceiling Track */}
      <LivingRoomCurtains3D
        maxWallHeightCm={maxWallHeightCm}
        isBalconyDoorOpen={Boolean(openDoors['door-balcony'])}
      />
    </group>
  );
});
