import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  getClinkerBrickPbr,
  getFoliageCanopyPbr,
  getGravelPbr,
  getPrecastConcretePbr,
  getRoadSignTexture,
  getRoofPbr,
  getSolarPanelPbr,
  getWoodSidingPbr,
} from '../exteriorTextures';
import {
  BuildingAUndergroundAndCourtyard3D,
  type BuildingACourtyardMats,
} from './BuildingAUndergroundAndCourtyard3D';
import { createRoofSlopeGeo, createWorldBoxGeo } from './exteriorGeoUtils';
import {
  FLOOR_H,
  GROUND_Y,
  K2_BRICK_H,
  K2_FLOOR_H,
  K2_YAW,
  SITE_BUILDINGS_OBB,
} from './siteLayout';
import { SurroundingHouses3D, type SurroundingHousesMats } from './SurroundingHouses3D';
import {
  countOpenBalconyRailParts,
  emitOpenBalconyRailings,
  ResidentialWingK2_3D,
  type WingBalconySpec,
  type WingK2SharedMats,
  type WingWindowSpec,
} from './ResidentialWingK2_3D';

export interface ExteriorNeighborhoodProps {
  isDusk: boolean;
}

/**
 * Orchestrates the 1:1 architectural neighborhood around Building E:
 * 1. BUILDING A (west courtyard block): rotated 6-st. A-K2, watertight underground ramp & 1.22 m
 *    gravel deck + courtyard A-II playground, 5-st. A-K1, and 5/4-st. rear wing A-E3.
 * 2. BUILDING B (south-east block) & 6-story BUILDING F (south block).
 * 3. NW mid-rise blocks & 1-story / gabled surrounding houses.
 */
export const ExteriorNeighborhood3D = React.memo(function ExteriorNeighborhood3D({
  isDusk,
}: ExteriorNeighborhoodProps) {
  const wingSlabRef = useRef<THREE.InstancedMesh>(null);
  const wingSoffitRef = useRef<THREE.InstancedMesh>(null);
  const wingFinRef = useRef<THREE.InstancedMesh>(null);
  const wingRailRef = useRef<THREE.InstancedMesh>(null);
  const wingPanelRef = useRef<THREE.InstancedMesh>(null);
  const wingOrangeRef = useRef<THREE.InstancedMesh>(null);
  const wingGroundTrimRef = useRef<THREE.InstancedMesh>(null);
  const wingWinFrameRef = useRef<THREE.InstancedMesh>(null);
  const wingWinDetailRef = useRef<THREE.InstancedMesh>(null);
  const wingWinGlassRef = useRef<THREE.InstancedMesh>(null);
  const wingWinLitRef = useRef<THREE.InstancedMesh>(null);
  const solarPanelRef = useRef<THREE.InstancedMesh>(null);

  const assets = useMemo(() => {
    const whitePrecast = getPrecastConcretePbr('white', 1, 1);
    const warmBeigePrecast = getPrecastConcretePbr('warmBeige', 1, 1);
    const graphitePrecast = getPrecastConcretePbr('graphite', 1, 1);
    const brick = getClinkerBrickPbr(1, 1);
    const gravel = getGravelPbr(1, 1);
    const hedgeFoliage = getFoliageCanopyPbr('linden-shaded');
    const solar = getSolarPanelPbr();
    const building2Plaque = getRoadSignTexture('building-2');
    const building3Plaque = getRoadSignTexture('building-3');
    const ochre = getWoodSidingPbr('ochre', 1, 1);
    const sage = getWoodSidingPbr('sage', 1, 1);
    const cream = getWoodSidingPbr('cream', 1, 1);
    const terracotta = getWoodSidingPbr('terracotta', 1, 1);
    const roofTile = getRoofPbr('terracotta', 1, 1);
    const roofSlate = getRoofPbr('slate', 1, 1);

    const makePbrMat = (pbr: ReturnType<typeof getPrecastConcretePbr>, ns = 0.78) =>
      new THREE.MeshStandardMaterial({
        map: pbr.map,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(ns, ns),
        roughnessMap: pbr.roughnessMap,
        roughness: 1.0,
      });

    const geos = {
      unitBox: new THREE.BoxGeometry(1, 1, 1),
      // Building A — K1 (5 st., X=-61.2..-34.2, Z=-7.7..+6.9, height 15.25 m, two-tone East color-blocking)
      aK1Brick: createWorldBoxGeo(27.0, FLOOR_H, 14.6, 2.0, 1.8),
      aK1EastNorthWhite: createWorldBoxGeo(8.1, 9.35, 7.3, 6.4, 5.9),
      aK1EastNorthTaupeTop: createWorldBoxGeo(8.1, 2.95, 7.3, 6.4, 5.9),
      aK1EastSouthTaupe: createWorldBoxGeo(8.1, 12.3, 7.3, 6.4, 5.9),
      aK1StairGraphite: createWorldBoxGeo(5.2, 12.3, 14.62, 6.4, 5.9),
      aK1WestWhite: createWorldBoxGeo(13.7, 9.35, 14.6, 6.4, 5.9),
      aK1WestTaupeTop: createWorldBoxGeo(13.7, 2.95, 14.6, 6.4, 5.9),
      // Building A — E3 (5 st. North Z=+6.9..+34.0, 4 st. South Z=+34.0..+51.6, X=-78.4..-65.0)
      aE3NorthBrick: createWorldBoxGeo(13.4, FLOOR_H, 27.1, 2.0, 1.8),
      aE3NorthWhite: createWorldBoxGeo(13.4, 9.35, 27.1, 6.4, 5.9),
      aE3NorthTaupeTop: createWorldBoxGeo(13.4, 2.95, 27.1, 6.4, 5.9),
      aE3SouthBrick: createWorldBoxGeo(13.4, FLOOR_H, 17.6, 2.0, 1.8),
      aE3SouthUpper: createWorldBoxGeo(13.4, 9.35, 17.6, 6.4, 5.9),
      // Building B — K1 (X=+19.5..+47.7, Z=+48.4..+61.5) & E2 (X=+4.8..+19.5, Z=+48.4..+90.5)
      bK1Brick: createWorldBoxGeo(28.2, FLOOR_H, 13.1, 2.0, 1.8),
      bK1White: createWorldBoxGeo(14.1, 12.3, 13.1, 6.4, 5.9),
      bK1Taupe: createWorldBoxGeo(14.1, 12.3, 13.14, 6.4, 5.9),
      bE2Brick: createWorldBoxGeo(14.7, FLOOR_H, 42.1, 2.0, 1.8),
      bE2White: createWorldBoxGeo(14.7, 12.3, 14.0, 6.4, 5.9),
      bE2Taupe: createWorldBoxGeo(14.74, 12.3, 14.1, 6.4, 5.9),
      // Building F (6 st., 20.0 m, center [-4.5, 0, +147.6])
      bldgFBrick: createWorldBoxGeo(13.5, K2_BRICK_H, 30.8, 2.0, 1.8),
      bldgFLeftWhite: createWorldBoxGeo(13.5, 4 * K2_FLOOR_H, 12.4, 6.4, 5.9),
      bldgFLeftTaupe: createWorldBoxGeo(13.5, K2_FLOOR_H, 12.4, 6.4, 5.9),
      bldgFStairGraphite: createWorldBoxGeo(12.6, 5 * K2_FLOOR_H, 5.4, 6.4, 5.9),
      bldgFRightTaupe: createWorldBoxGeo(13.5, 5 * K2_FLOOR_H, 13.0, 6.4, 5.9),
      // Far NW mid-rise neighbor blocks
      northBlockABody: createWorldBoxGeo(53.2, 12.2, 11.0, 5.0, 4.0),
      northBlockBBody: createWorldBoxGeo(11.6, 11.8, 37.9, 5.0, 4.0),
      northBlockBRoof: createRoofSlopeGeo(6.4, 0.2, 38.6, 2.8, 2.4),
    };

    const mats = {
      whitePrecastMat: makePbrMat(whitePrecast, 0.76),
      warmBeigeMat: makePbrMat(warmBeigePrecast, 0.78),
      graphitePrecastMat: makePbrMat(graphitePrecast, 0.82),
      brickMat: makePbrMat(brick, 0.9),
      gravelMat: makePbrMat(gravel, 1.05),
      parapetWhiteMat: new THREE.MeshStandardMaterial({ color: '#EAE7DF', roughness: 0.84 }),
      deckConcreteMat: new THREE.MeshStandardMaterial({ color: '#A9A69E', roughness: 0.88 }),
      garageInteriorMat: new THREE.MeshStandardMaterial({ color: '#14171B', roughness: 0.95 }),
      garageDoorMat: new THREE.MeshStandardMaterial({ color: '#6E5E4F', roughness: 0.65, metalness: 0.12 }),
      garageLightMat: new THREE.MeshStandardMaterial({
        color: '#FFF2D6',
        emissive: '#FFC978',
        emissiveIntensity: 0.35,
        roughness: 0.25,
      }),
      deckLawnMat: new THREE.MeshStandardMaterial({ color: '#4E7637', roughness: 0.9 }),
      hedgeLeafMat: makePbrMat(hedgeFoliage, 1.05),
      playPadMat: new THREE.MeshStandardMaterial({ color: '#658554', roughness: 0.92 }),
      playYellowMat: new THREE.MeshStandardMaterial({ color: '#E3A924', roughness: 0.48 }),
      sandMat: new THREE.MeshStandardMaterial({ color: '#D6C6A5', roughness: 0.96 }),
      oakTimberMat: new THREE.MeshStandardMaterial({ color: '#A47B4F', roughness: 0.76 }),
      mutedBrickMat: new THREE.MeshStandardMaterial({ color: '#C4BDB0', roughness: 0.9 }),
      building2PlaqueMat: new THREE.MeshStandardMaterial({
        map: building2Plaque,
        roughness: 0.35,
        metalness: 0.18,
      }),
      building3PlaqueMat: new THREE.MeshStandardMaterial({
        map: building3Plaque,
        roughness: 0.35,
        metalness: 0.18,
      }),
      solarMat: new THREE.MeshStandardMaterial({
        map: solar.map,
        normalMap: solar.normalMap,
        roughnessMap: solar.roughnessMap,
        roughness: 1.0,
        metalness: 0.35,
      }),
      ochreMat: makePbrMat(ochre, 0.7),
      sageMat: makePbrMat(sage, 0.7),
      creamMat: makePbrMat(cream, 0.7),
      terracottaMat: makePbrMat(terracotta, 0.7),
      roofTileMat: makePbrMat(roofTile, 0.95),
      roofSlateMat: new THREE.MeshStandardMaterial({
        map: roofSlate.map,
        normalMap: roofSlate.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: roofSlate.roughnessMap,
        roughness: 1.0,
        metalness: 0.38,
      }),
      stonePlinthMat: new THREE.MeshStandardMaterial({ color: '#7D7972', roughness: 0.92 }),
      trimWhiteMat: new THREE.MeshStandardMaterial({ color: '#EDEAE2', roughness: 0.8 }),
      chimneyBrickMat: new THREE.MeshStandardMaterial({ color: '#7E4B3E', roughness: 0.9 }),
      fenceWoodMat: new THREE.MeshStandardMaterial({ color: '#6E5E4F', roughness: 0.88 }),
      gravelPathMat: new THREE.MeshStandardMaterial({ color: '#BFB9AC', roughness: 0.94 }),
      concreteSlabMat: new THREE.MeshStandardMaterial({ color: '#C2BDB4', roughness: 0.86 }),
      soffitMat: new THREE.MeshStandardMaterial({ color: '#5F6369', roughness: 0.85 }),
      compositePanelMat: new THREE.MeshStandardMaterial({ color: '#5C6168', roughness: 0.62, metalness: 0.16 }),
      anthraciteMat: new THREE.MeshStandardMaterial({ color: '#282C32', roughness: 0.38, metalness: 0.62 }),
      galvanizedMat: new THREE.MeshStandardMaterial({ color: '#9BA3AC', roughness: 0.36, metalness: 0.75 }),
      orangeRailMat: new THREE.MeshStandardMaterial({ color: '#E89B2D', roughness: 0.42, metalness: 0.16 }),
      roofGravelMat: new THREE.MeshStandardMaterial({ color: '#6A6C6E', roughness: 0.94 }),
      ventMat: new THREE.MeshStandardMaterial({ color: '#8A8D91', roughness: 0.52, metalness: 0.45 }),
      entranceLedMat: new THREE.MeshStandardMaterial({
        color: '#FFF5E0',
        emissive: '#FFCC78',
        emissiveIntensity: 0.2,
        roughness: 0.2,
      }),
      glassMat: new THREE.MeshStandardMaterial({
        color: '#465F73',
        roughness: 0.12,
        metalness: 0.62,
      }),
      litGlassMat: new THREE.MeshStandardMaterial({
        color: '#465F73',
        emissive: '#FFB85C',
        emissiveIntensity: 0.0,
        roughness: 0.12,
        metalness: 0.62,
      }),
    };

    return { geos, mats };
  }, []);

  useEffect(() => {
    const m = assets.mats.litGlassMat;
    m.color.set(isDusk ? '#FFE2AE' : '#465F73');
    m.emissiveIntensity = isDusk ? 1.35 : 0.0;
    m.roughness = isDusk ? 0.35 : 0.12;
    m.metalness = isDusk ? 0.1 : 0.62;
    assets.mats.entranceLedMat.emissiveIntensity = isDusk ? 2.2 : 0.2;
    assets.mats.garageLightMat.emissiveIntensity = isDusk ? 1.6 : 0.35;
  }, [isDusk, assets.mats]);

  useEffect(() => {
    return () => {
      Object.values(assets.geos).forEach((g) => g.dispose());
      Object.values(assets.mats).forEach((m) => m.dispose());
    };
  }, [assets]);

  const k2SharedMats = useMemo<WingK2SharedMats>(
    () => ({
      brickMat: assets.mats.brickMat,
      whitePrecastMat: assets.mats.whitePrecastMat,
      warmBeigeMat: assets.mats.warmBeigeMat,
      graphitePrecastMat: assets.mats.graphitePrecastMat,
      parapetWhiteMat: assets.mats.parapetWhiteMat,
      anthraciteMat: assets.mats.anthraciteMat,
      galvanizedMat: assets.mats.galvanizedMat,
      roofGravelMat: assets.mats.roofGravelMat,
      glassMat: assets.mats.glassMat,
      litGlassMat: assets.mats.litGlassMat,
      entranceLedMat: assets.mats.entranceLedMat,
      concreteSlabMat: assets.mats.concreteSlabMat,
      soffitMat: assets.mats.soffitMat,
      compositePanelMat: assets.mats.compositePanelMat,
      orangeRailMat: assets.mats.orangeRailMat,
      trimWhiteMat: assets.mats.trimWhiteMat,
      ventMat: assets.mats.ventMat,
      solarMat: assets.mats.solarMat,
    }),
    [assets.mats],
  );

  const aK2Mats = useMemo(
    () => ({ ...k2SharedMats, plaqueMat: assets.mats.building2PlaqueMat }),
    [k2SharedMats, assets.mats.building2PlaqueMat],
  );
  const bK2Mats = useMemo(
    () => ({ ...k2SharedMats, plaqueMat: assets.mats.building3PlaqueMat }),
    [k2SharedMats, assets.mats.building3PlaqueMat],
  );

  const courtyardMats = useMemo<BuildingACourtyardMats>(
    () => ({
      deckConcreteMat: assets.mats.deckConcreteMat,
      anthraciteMat: assets.mats.anthraciteMat,
      galvanizedMat: assets.mats.galvanizedMat,
      garageInteriorMat: assets.mats.garageInteriorMat,
      garageDoorMat: assets.mats.garageDoorMat,
      garageLightMat: assets.mats.garageLightMat,
      gravelMat: assets.mats.gravelMat,
      deckLawnMat: assets.mats.deckLawnMat,
      hedgeLeafMat: assets.mats.hedgeLeafMat,
      gravelPathMat: assets.mats.gravelPathMat,
      playPadMat: assets.mats.playPadMat,
      playYellowMat: assets.mats.playYellowMat,
      sandMat: assets.mats.sandMat,
      oakTimberMat: assets.mats.oakTimberMat,
    }),
    [assets.mats],
  );

  const surroundingMats = useMemo<SurroundingHousesMats>(
    () => ({
      ochreMat: assets.mats.ochreMat,
      sageMat: assets.mats.sageMat,
      creamMat: assets.mats.creamMat,
      terracottaMat: assets.mats.terracottaMat,
      roofTileMat: assets.mats.roofTileMat,
      roofSlateMat: assets.mats.roofSlateMat,
      stonePlinthMat: assets.mats.stonePlinthMat,
      trimWhiteMat: assets.mats.trimWhiteMat,
      glassMat: assets.mats.glassMat,
      litGlassMat: assets.mats.litGlassMat,
      chimneyBrickMat: assets.mats.chimneyBrickMat,
      fenceWoodMat: assets.mats.fenceWoodMat,
      gravelPathMat: assets.mats.gravelPathMat,
    }),
    [assets.mats],
  );

  const wingBalconies = useMemo<WingBalconySpec[]>(() => {
    const arr: WingBalconySpec[] = [];
    for (let fl = 1; fl <= 4; fl++) {
      arr.push({
        x: -34.2,
        z: -3.4,
        facing: '+X',
        width: 4.4,
        floorY: GROUND_Y + fl * FLOOR_H,
        isTop: fl === 4,
        hasSolidPanel: fl % 2 === 1,
      });
    }
    for (const bx of [-41.0, -52.0, -57.5]) {
      for (let fl = 1; fl <= 4; fl++) {
        arr.push({
          x: bx,
          z: 6.9,
          facing: '+Z',
          width: 3.4,
          floorY: GROUND_Y + fl * FLOOR_H,
          isTop: fl === 4,
          hasSolidPanel: fl % 2 === 1,
        });
      }
    }
    for (const bz of [13.5, 22.0, 30.5]) {
      for (let fl = 1; fl <= 4; fl++) {
        arr.push({
          x: -65.0,
          z: bz,
          facing: '+X',
          width: 3.4,
          floorY: GROUND_Y + fl * FLOOR_H,
          isTop: fl === 4,
          hasSolidPanel: false,
        });
      }
    }
    for (const bz of [39.0, 46.5]) {
      for (let fl = 1; fl <= 3; fl++) {
        arr.push({
          x: -65.0,
          z: bz,
          facing: '+X',
          width: 3.4,
          floorY: GROUND_Y + fl * FLOOR_H,
          isTop: fl === 3,
          hasSolidPanel: false,
        });
      }
    }
    for (const bz of [54.0, 62.5, 71.0, 79.5, 86.0]) {
      for (let fl = 1; fl <= 4; fl++) {
        arr.push({
          x: 4.8,
          z: bz,
          facing: '-X',
          width: 3.4,
          floorY: GROUND_Y + fl * FLOOR_H,
          isTop: fl === 4,
          hasSolidPanel: false,
        });
      }
    }
    for (const bz of [-11.5, 11.5]) {
      for (let fl = 1; fl <= 5; fl++) {
        arr.push({
          x: 2.25,
          z: 147.6 + bz,
          facing: '+X',
          width: 3.6,
          floorY: GROUND_Y + K2_BRICK_H + (fl - 1) * K2_FLOOR_H,
          isTop: fl === 5,
          hasSolidPanel: fl % 2 === 1,
        });
      }
    }
    return arr;
  }, []);

  const wingWindows = useMemo<WingWindowSpec[]>(() => {
    const list: WingWindowSpec[] = [];

    // 1. A-K1 East gable windows (solid clinker SE corner at fl=0, wz=4.8)
    [-5.8, -3.4, 1.8, 4.8].forEach((wz, wi) => {
      for (let fl = 0; fl <= 4; fl++) {
        if (fl === 0 && wi === 3) continue;
        const fy = GROUND_Y + fl * FLOOR_H;
        const isBalc = wi === 1 && fl > 0;
        const h = isBalc ? 2.15 : 1.55;
        const sill = isBalc ? 0.24 : fl === 0 ? 0.62 : 0.85;
        list.push({
          x: -34.185,
          y: fy + sill + h / 2,
          z: wz,
          w: isBalc ? 2.3 : 1.65,
          h,
          facing: '+X',
          isGround: fl === 0,
          lit: (wi + fl) % 3 === 1,
        });
      }
    });
    [-37.5, -40.8, -49.5, -53.2, -56.8, -59.6].forEach((wx, xi) => {
      for (let fl = 0; fl <= 4; fl++) {
        const fy = GROUND_Y + fl * FLOOR_H;
        list.push({
          x: wx,
          y: fy + (fl === 0 ? 0.55 : 0.85) + 1.55 / 2,
          z: -7.715,
          w: 1.7,
          h: 1.55,
          facing: '-Z',
          isGround: fl === 0,
          lit: (xi * 2 + fl) % 4 === 1,
        });
      }
    });
    for (let fl = 1; fl <= 4; fl++) {
      const fy = GROUND_Y + fl * FLOOR_H;
      list.push({
        x: -44.9,
        y: fy + 0.5 + 2.1 / 2,
        z: -7.725,
        w: 1.4,
        h: 2.1,
        facing: '-Z',
        isGround: false,
        lit: fl % 2 === 1,
      });
    }

    // 2. A-E3 East courtyard windows
    [10.2, 13.5, 17.5, 22.0, 26.2, 30.5].forEach((wz, wi) => {
      for (let fl = 0; fl <= 4; fl++) {
        const fy = GROUND_Y + fl * FLOOR_H;
        list.push({
          x: -64.985,
          y: fy + (fl === 0 ? 0.55 : 0.85) + 1.55 / 2,
          z: wz,
          w: 1.7,
          h: 1.55,
          facing: '+X',
          isGround: fl === 0,
          lit: (wi + fl) % 3 === 0,
        });
      }
    });
    [36.0, 39.0, 43.0, 46.5, 49.5].forEach((wz, wi) => {
      for (let fl = 0; fl <= 3; fl++) {
        const fy = GROUND_Y + fl * FLOOR_H;
        list.push({
          x: -64.985,
          y: fy + (fl === 0 ? 0.55 : 0.85) + 1.55 / 2,
          z: wz,
          w: 1.7,
          h: 1.55,
          facing: '+X',
          isGround: fl === 0,
          lit: (wi + fl) % 4 === 1,
        });
      }
    });

    // 3. Building B windows
    [22.5, 27.5, 32.5, 37.5, 42.5, 46.0].forEach((x, xi) => {
      for (let fl = 0; fl <= 4; fl++) {
        const fy = GROUND_Y + fl * FLOOR_H;
        list.push({
          x,
          y: fy + (fl === 0 ? 0.55 : 0.85) + 1.55 / 2,
          z: 48.385,
          w: 1.75,
          h: 1.55,
          facing: '-Z',
          isGround: fl === 0,
          lit: (xi * 2 + fl) % 5 === 0,
        });
      }
    });
    [51.0, 54.0, 58.2, 62.5, 66.8, 71.0, 75.2, 79.5, 83.2, 86.0].forEach((z, ci) => {
      for (let fl = 0; fl <= 4; fl++) {
        const fy = GROUND_Y + fl * FLOOR_H;
        list.push({
          x: 4.785,
          y: fy + (fl === 0 ? 0.55 : 0.85) + 1.55 / 2,
          z,
          w: 1.75,
          h: 1.55,
          facing: '-X',
          isGround: fl === 0,
          lit: (ci * 3 + fl) % 5 === 2,
        });
      }
    });

    // 4. Building F windows
    [135.5, 139.0, 156.2, 159.5].forEach((wz, wi) => {
      for (let fl = 0; fl <= 5; fl++) {
        const fy = fl === 0 ? GROUND_Y : GROUND_Y + K2_BRICK_H + (fl - 1) * K2_FLOOR_H;
        list.push({
          x: 2.265,
          y: fy + (fl === 0 ? 0.65 : 0.82) + 1.65 / 2,
          z: wz,
          w: 1.7,
          h: 1.65,
          facing: '+X',
          isGround: fl === 0,
          lit: (wi + fl) % 3 === 1,
        });
      }
    });

    return list;
  }, []);

  const solarSpecs = useMemo(() => {
    const arr: Array<{ x: number; y: number; z: number }> = [];
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 5; col++) {
        arr.push({ x: -38.0 - col * 4.6, y: 3.35, z: -3.5 + row * 4.6 });
      }
    }
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 5; col++) {
        arr.push({ x: 22.0 + col * 4.6, y: 3.35, z: 52.0 + row * 4.6 });
      }
    }
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 6; col++) {
        arr.push({ x: 9.0 + row * 4.2, y: 3.35, z: 54.0 + col * 5.2 });
      }
    }
    return arr;
  }, []);

  const wingRailCap = useMemo(() => countOpenBalconyRailParts(wingBalconies, 1.5), [wingBalconies]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const fin = (ref: React.RefObject<THREE.InstancedMesh | null>, c: number) => {
      if (!ref.current) return;
      ref.current.count = c;
      ref.current.instanceMatrix.needsUpdate = true;
      ref.current.computeBoundingSphere();
    };

    if (
      wingSlabRef.current &&
      wingSoffitRef.current &&
      wingFinRef.current &&
      wingRailRef.current &&
      wingPanelRef.current &&
      wingOrangeRef.current
    ) {
      let sIdx = 0;
      let sofIdx = 0;
      let fIdx = 0;
      let rIdx = 0;
      let pIdx = 0;
      let oIdx = 0;
      const depth = 1.5;

      for (const b of wingBalconies) {
        dummy.rotation.set(0, 0, 0);
        const alongX = b.facing === '+X' || b.facing === '-X';
        const sign = b.facing === '+X' || b.facing === '+Z' ? 1 : -1;
        const cx = alongX ? b.x + sign * (depth / 2) : b.x;
        const cz = alongX ? b.z : b.z + sign * (depth / 2);
        const sx = alongX ? depth : b.width;
        const sz = alongX ? b.width : depth;

        dummy.position.set(cx, b.floorY - 0.13, cz);
        dummy.scale.set(sx, 0.16, sz);
        dummy.updateMatrix();
        wingSlabRef.current.setMatrixAt(sIdx++, dummy.matrix);

        dummy.position.set(cx, b.floorY - 0.214, cz);
        dummy.scale.set(sx - 0.02, 0.01, sz - 0.02);
        dummy.updateMatrix();
        wingSoffitRef.current.setMatrixAt(sofIdx++, dummy.matrix);

        if (b.isTop) {
          dummy.position.set(cx, b.floorY + 2.83, cz);
          dummy.scale.set(sx, 0.16, sz);
          dummy.updateMatrix();
          wingSlabRef.current.setMatrixAt(sIdx++, dummy.matrix);
          dummy.position.set(cx, b.floorY + 2.748, cz);
          dummy.scale.set(sx - 0.02, 0.01, sz - 0.02);
          dummy.updateMatrix();
          wingSoffitRef.current.setMatrixAt(sofIdx++, dummy.matrix);
        }

        dummy.position.set(
          alongX ? b.x + sign * 0.43 : b.x - b.width / 2 + 0.08,
          b.floorY + 1.35,
          alongX ? b.z - b.width / 2 + 0.08 : b.z + sign * 0.43,
        );
        dummy.scale.set(alongX ? 0.86 : 0.12, 2.8, alongX ? 0.12 : 0.86);
        dummy.updateMatrix();
        wingFinRef.current.setMatrixAt(fIdx++, dummy.matrix);

        const frontX = alongX ? b.x + sign * (depth - 0.04) : b.x;
        const frontZ = alongX ? b.z : b.z + sign * (depth - 0.04);
        const sideX = alongX ? cx : b.x + b.width / 2 - 0.04;
        const sideZ = alongX ? b.z + b.width / 2 - 0.04 : cz;

        if (b.hasSolidPanel) {
          dummy.position.set(frontX, b.floorY + 0.5, frontZ);
          dummy.scale.set(alongX ? 0.045 : b.width, 0.98, alongX ? b.width : 0.045);
          dummy.updateMatrix();
          wingPanelRef.current.setMatrixAt(pIdx++, dummy.matrix);

          dummy.position.set(sideX, b.floorY + 0.5, sideZ);
          dummy.scale.set(alongX ? depth - 0.04 : 0.045, 0.98, alongX ? 0.045 : depth - 0.04);
          dummy.updateMatrix();
          wingPanelRef.current.setMatrixAt(pIdx++, dummy.matrix);
        } else {
          rIdx = emitOpenBalconyRailings(
            dummy,
            wingRailRef.current,
            rIdx,
            b,
            depth,
            alongX,
            sign,
            frontX,
            frontZ,
            sideX,
            sideZ,
          );
        }

        dummy.position.set(frontX, b.floorY + 1.035, frontZ);
        dummy.scale.set(alongX ? 0.08 : b.width + 0.04, 0.04, alongX ? b.width + 0.04 : 0.08);
        dummy.updateMatrix();
        wingOrangeRef.current.setMatrixAt(oIdx++, dummy.matrix);

        dummy.position.set(sideX, b.floorY + 1.035, sideZ);
        dummy.scale.set(alongX ? depth : 0.08, 0.04, alongX ? 0.08 : depth);
        dummy.updateMatrix();
        wingOrangeRef.current.setMatrixAt(oIdx++, dummy.matrix);
      }

      fin(wingSlabRef, sIdx);
      fin(wingSoffitRef, sofIdx);
      fin(wingFinRef, fIdx);
      fin(wingRailRef, rIdx);
      fin(wingPanelRef, pIdx);
      fin(wingOrangeRef, oIdx);
    }

    if (
      wingWinFrameRef.current &&
      wingWinDetailRef.current &&
      wingWinGlassRef.current &&
      wingWinLitRef.current &&
      wingGroundTrimRef.current
    ) {
      let gIdx = 0;
      let lIdx = 0;
      let gtIdx = 0;
      let dIdx = 0;
      wingWindows.forEach((w, idx) => {
        dummy.rotation.set(0, 0, 0);
        const alongX = w.facing === '+X' || w.facing === '-X';
        const sign = w.facing === '+X' || w.facing === '+Z' ? 1 : -1;

        dummy.position.set(w.x, w.y, w.z);
        dummy.scale.set(alongX ? 0.08 : w.w, w.h, alongX ? w.w : 0.08);
        dummy.updateMatrix();
        wingWinFrameRef.current!.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(alongX ? w.x + sign * 0.036 : w.x, w.y, alongX ? w.z : w.z + sign * 0.036);
        dummy.scale.set(alongX ? 0.024 : w.w - 0.16, w.h - 0.16, alongX ? w.w - 0.16 : 0.024);
        dummy.updateMatrix();
        if (w.lit) wingWinLitRef.current!.setMatrixAt(lIdx++, dummy.matrix);
        else wingWinGlassRef.current!.setMatrixAt(gIdx++, dummy.matrix);

        if (w.w >= 1.45) {
          const mOff = w.w >= 2.2 ? -w.w * 0.16 : 0;
          dummy.position.set(
            alongX ? w.x + sign * 0.044 : w.x + mOff,
            w.y,
            alongX ? w.z + mOff : w.z + sign * 0.044,
          );
          dummy.scale.set(alongX ? 0.036 : 0.048, w.h - 0.08, alongX ? 0.048 : 0.036);
          dummy.updateMatrix();
          wingWinDetailRef.current!.setMatrixAt(dIdx++, dummy.matrix);
        }

        dummy.position.set(
          alongX ? w.x + sign * 0.058 : w.x,
          w.y - w.h / 2 - 0.02,
          alongX ? w.z : w.z + sign * 0.058,
        );
        dummy.scale.set(alongX ? 0.13 : w.w + 0.08, 0.042, alongX ? w.w + 0.08 : 0.13);
        dummy.updateMatrix();
        wingWinDetailRef.current!.setMatrixAt(dIdx++, dummy.matrix);

        if (w.isGround) {
          dummy.position.set(alongX ? w.x - sign * 0.012 : w.x, w.y, alongX ? w.z : w.z - sign * 0.012);
          dummy.scale.set(alongX ? 0.045 : w.w + 0.13, w.h + 0.13, alongX ? w.w + 0.13 : 0.045);
          dummy.updateMatrix();
          wingGroundTrimRef.current!.setMatrixAt(gtIdx++, dummy.matrix);
        }
      });
      fin(wingWinFrameRef, wingWindows.length);
      fin(wingWinDetailRef, dIdx);
      fin(wingWinGlassRef, gIdx);
      fin(wingWinLitRef, lIdx);
      fin(wingGroundTrimRef, gtIdx);
    }

    if (solarPanelRef.current) {
      solarSpecs.forEach((p, idx) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0.36);
        dummy.scale.set(1.75, 0.06, 2.8);
        dummy.updateMatrix();
        solarPanelRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      fin(solarPanelRef, solarSpecs.length);
    }
  }, [wingBalconies, wingWindows, solarSpecs]);

  return (
    <group name="exterior-neighborhood">
      {/* 1. BUILDING A (West Courtyard Block) */}
      <group name="building-a-west">
        <ResidentialWingK2_3D
          name="a-k2-6story"
          position={[SITE_BUILDINGS_OBB.A_K2.cx, 0, SITE_BUILDINGS_OBB.A_K2.cz]}
          rotationY={K2_YAW}
          mats={aK2Mats}
        />

        <BuildingAUndergroundAndCourtyard3D unitBox={assets.geos.unitBox} mats={courtyardMats} />

        {/* A-K1 Wing (5 st., X = -61.2..-34.2, Z = -7.7..+6.9, two-tone East gable) */}
        <mesh position={[-47.7, GROUND_Y + FLOOR_H / 2, -0.4]} geometry={assets.geos.aK1Brick} material={assets.mats.brickMat} />
        <mesh position={[-38.25, -4.175, -4.05]} geometry={assets.geos.aK1EastNorthWhite} material={assets.mats.whitePrecastMat} />
        <mesh position={[-38.25, 1.975, -4.05]} geometry={assets.geos.aK1EastNorthTaupeTop} material={assets.mats.warmBeigeMat} />
        <mesh position={[-38.25, -2.7, 3.25]} geometry={assets.geos.aK1EastSouthTaupe} material={assets.mats.warmBeigeMat} />
        <mesh position={[-44.9, -2.7, -0.4]} geometry={assets.geos.aK1StairGraphite} material={assets.mats.graphitePrecastMat} />
        <mesh position={[-54.35, -4.175, -0.4]} geometry={assets.geos.aK1WestWhite} material={assets.mats.whitePrecastMat} />
        <mesh position={[-54.35, 1.975, -0.4]} geometry={assets.geos.aK1WestTaupeTop} material={assets.mats.warmBeigeMat} />
        <group position={[-44.9, GROUND_Y, -7.7]}>
          <mesh position={[0, 1.24, -0.02]} material={assets.mats.anthraciteMat}>
            <boxGeometry args={[2.25, 2.48, 0.12]} />
          </mesh>
          <mesh position={[0, 1.24, -0.055]} material={assets.mats.litGlassMat}>
            <boxGeometry args={[1.95, 2.26, 0.04]} />
          </mesh>
          <mesh position={[0, 2.58, -0.68]} material={assets.mats.anthraciteMat}>
            <boxGeometry args={[2.85, 0.12, 1.36]} />
          </mesh>
          <mesh position={[0, 2.51, -0.68]} material={assets.mats.entranceLedMat}>
            <boxGeometry args={[2.15, 0.02, 0.18]} />
          </mesh>
        </group>
        <mesh position={[-47.7, 2.98, -0.4]} material={assets.mats.roofGravelMat}>
          <boxGeometry args={[26.4, 0.14, 14.0]} />
        </mesh>
        <mesh position={[-47.7, 3.49, -0.4]} material={assets.mats.anthraciteMat}>
          <boxGeometry args={[27.18, 0.08, 14.78]} />
        </mesh>

        {/* A-E3 Wing (5 st. North Z=+6.9..+34.0, 4 st. South Z=+34.0..+51.6, X=-78.4..-65.0) */}
        <mesh position={[-71.7, GROUND_Y + FLOOR_H / 2, 20.45]} geometry={assets.geos.aE3NorthBrick} material={assets.mats.brickMat} />
        <mesh position={[-71.7, -4.175, 20.45]} geometry={assets.geos.aE3NorthWhite} material={assets.mats.whitePrecastMat} />
        <mesh position={[-71.7, 1.975, 20.45]} geometry={assets.geos.aE3NorthTaupeTop} material={assets.mats.warmBeigeMat} />
        <mesh position={[-71.7, 3.49, 20.45]} material={assets.mats.anthraciteMat}>
          <boxGeometry args={[13.56, 0.08, 27.26]} />
        </mesh>
        <mesh position={[-71.7, GROUND_Y + FLOOR_H / 2, 42.8]} geometry={assets.geos.aE3SouthBrick} material={assets.mats.brickMat} />
        <mesh position={[-71.7, -4.175, 42.8]} geometry={assets.geos.aE3SouthUpper} material={assets.mats.warmBeigeMat} />
        <mesh position={[-71.7, 0.54, 42.8]} material={assets.mats.anthraciteMat}>
          <boxGeometry args={[13.56, 0.08, 17.76]} />
        </mesh>
      </group>

      {/* 2. BUILDING B (South-East Block) */}
      <group name="building-b-south">
        <mesh position={[33.6, GROUND_Y + FLOOR_H / 2, 54.95]} geometry={assets.geos.bK1Brick} material={assets.mats.brickMat} />
        <mesh position={[26.55, -2.7, 54.95]} geometry={assets.geos.bK1White} material={assets.mats.whitePrecastMat} />
        <mesh position={[40.65, -2.7, 54.95]} geometry={assets.geos.bK1Taupe} material={assets.mats.warmBeigeMat} />
        <mesh position={[33.6, 2.98, 54.95]} material={assets.mats.roofGravelMat}>
          <boxGeometry args={[27.6, 0.14, 12.5]} />
        </mesh>
        <mesh position={[33.6, 3.49, 54.95]} material={assets.mats.anthraciteMat}>
          <boxGeometry args={[28.36, 0.08, 13.26]} />
        </mesh>

        <mesh position={[12.15, GROUND_Y + FLOOR_H / 2, 69.45]} geometry={assets.geos.bE2Brick} material={assets.mats.brickMat} />
        <mesh position={[12.15, -2.7, 55.4]} geometry={assets.geos.bE2White} material={assets.mats.whitePrecastMat} />
        <mesh position={[12.15, -2.7, 69.45]} geometry={assets.geos.bE2Taupe} material={assets.mats.warmBeigeMat} />
        <mesh position={[12.15, -2.7, 83.5]} geometry={assets.geos.bE2White} material={assets.mats.whitePrecastMat} />
        <mesh position={[12.15, 2.98, 69.45]} material={assets.mats.roofGravelMat}>
          <boxGeometry args={[14.1, 0.14, 41.5]} />
        </mesh>
        <mesh position={[12.15, 3.49, 69.45]} material={assets.mats.anthraciteMat}>
          <boxGeometry args={[14.86, 0.08, 42.26]} />
        </mesh>

        <ResidentialWingK2_3D
          name="b-k2-6story"
          position={[SITE_BUILDINGS_OBB.B_K2.cx, 0, SITE_BUILDINGS_OBB.B_K2.cz]}
          rotationY={K2_YAW}
          mats={bK2Mats}
          showWestBalconies={false}
          hasPenthouse={false}
        />
      </group>

      {/* 3. BUILDING F (South 6-Story Block) */}
      <group name="building-f-south" position={[-4.5, 0, 147.6]}>
        <mesh position={[0, GROUND_Y + K2_BRICK_H / 2, 0]} geometry={assets.geos.bldgFBrick} material={assets.mats.brickMat} />
        <mesh position={[0, GROUND_Y + K2_BRICK_H + 2 * K2_FLOOR_H, -9.2]} geometry={assets.geos.bldgFLeftWhite} material={assets.mats.whitePrecastMat} />
        <mesh position={[0, GROUND_Y + K2_BRICK_H + 4.5 * K2_FLOOR_H, -9.2]} geometry={assets.geos.bldgFLeftTaupe} material={assets.mats.warmBeigeMat} />
        <mesh position={[-0.45, GROUND_Y + K2_BRICK_H + 2.5 * K2_FLOOR_H, -0.3]} geometry={assets.geos.bldgFStairGraphite} material={assets.mats.graphitePrecastMat} />
        <mesh position={[0, GROUND_Y + K2_BRICK_H + 2.5 * K2_FLOOR_H, 8.9]} geometry={assets.geos.bldgFRightTaupe} material={assets.mats.warmBeigeMat} />
        <mesh position={[5.9, GROUND_Y + 10.6, -0.3]} material={assets.mats.glassMat}>
          <boxGeometry args={[0.08, 17.5, 1.8]} />
        </mesh>
        <mesh position={[0, 7.625, 0]} material={assets.mats.parapetWhiteMat}>
          <boxGeometry args={[13.5, 0.75, 30.8]} />
        </mesh>
        <mesh position={[0, 8.04, 0]} material={assets.mats.anthraciteMat}>
          <boxGeometry args={[13.66, 0.08, 30.96]} />
        </mesh>
      </group>

      {/* 4. MID-RISE NEIGHBORS FAR NW */}
      <group name="north-midrise-blocks">
        <mesh position={[-58.7, GROUND_Y + 6.1, -76.3]} geometry={assets.geos.northBlockABody} material={assets.mats.mutedBrickMat} />
        <mesh position={[-58.7, GROUND_Y + 12.28, -76.3]} material={assets.mats.anthraciteMat}>
          <boxGeometry args={[53.4, 0.16, 11.2]} />
        </mesh>
        {[-78, -68, -58, -48, -38].map((wx, wi) =>
          [0, 1, 2, 3].map((fl) => (
            <mesh
              key={`nbw-${wi}-${fl}`}
              position={[wx, GROUND_Y + 1.8 + fl * 2.85, -70.78]}
              material={(wi + fl) % 3 === 1 ? assets.mats.litGlassMat : assets.mats.glassMat}
            >
              <boxGeometry args={[2.1, 1.5, 0.06]} />
            </mesh>
          )),
        )}

        <mesh position={[5.2, GROUND_Y + 5.9, -84.5]} geometry={assets.geos.northBlockBBody} material={assets.mats.mutedBrickMat} />
        <mesh position={[8.1, GROUND_Y + 13.0, -84.5]} rotation={[0, 0, -0.4]} geometry={assets.geos.northBlockBRoof} material={assets.mats.roofSlateMat} />
        <mesh position={[2.3, GROUND_Y + 13.0, -84.5]} rotation={[0, 0, 0.4]} geometry={assets.geos.northBlockBRoof} material={assets.mats.roofSlateMat} />
      </group>

      {/* Unified Instanced Residential Balconies, Windows & Rooftop Solar Panels */}
      <instancedMesh ref={wingSlabRef} args={[assets.geos.unitBox, assets.mats.concreteSlabMat, wingBalconies.length * 2]} />
      <instancedMesh ref={wingSoffitRef} args={[assets.geos.unitBox, assets.mats.soffitMat, wingBalconies.length * 2]} />
      <instancedMesh ref={wingFinRef} args={[assets.geos.unitBox, assets.mats.graphitePrecastMat, wingBalconies.length]} />
      <instancedMesh ref={wingRailRef} args={[assets.geos.unitBox, assets.mats.anthraciteMat, wingRailCap]} />
      <instancedMesh ref={wingPanelRef} args={[assets.geos.unitBox, assets.mats.compositePanelMat, wingBalconies.length * 2]} />
      <instancedMesh ref={wingOrangeRef} args={[assets.geos.unitBox, assets.mats.orangeRailMat, wingBalconies.length * 2]} />
      <instancedMesh ref={wingGroundTrimRef} args={[assets.geos.unitBox, assets.mats.trimWhiteMat, wingWindows.length]} />
      <instancedMesh ref={wingWinFrameRef} args={[assets.geos.unitBox, assets.mats.anthraciteMat, wingWindows.length]} />
      <instancedMesh ref={wingWinDetailRef} args={[assets.geos.unitBox, assets.mats.anthraciteMat, wingWindows.length * 2]} />
      <instancedMesh ref={wingWinGlassRef} args={[assets.geos.unitBox, assets.mats.glassMat, wingWindows.length]} />
      <instancedMesh ref={wingWinLitRef} args={[assets.geos.unitBox, assets.mats.litGlassMat, wingWindows.length]} />
      <instancedMesh ref={solarPanelRef} args={[assets.geos.unitBox, assets.mats.solarMat, solarSpecs.length]} />

      {/* 5. LOW-RISE BUILDINGS NORTH OF QUARTER A & DISTANT HOUSES */}
      <SurroundingHouses3D unitBox={assets.geos.unitBox} mats={surroundingMats} />
    </group>
  );
});
