import React, { useEffect, useMemo } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { BathroomFixture } from '../../types/floorplan';
import { CM_TO_M } from './sceneUtils';
import { BathtubAndShower3D } from './fixtures/BathtubAndShower3D';
import { Radiator3D, ZehnderTowelWarmer3D } from './fixtures/HeatingFixtures3D';
import { ToiletAndFlush3D } from './fixtures/ToiletAndFlush3D';
import { VanityAndSink3D } from './fixtures/VanityAndSink3D';

/**
 * Modular facade rendering CAD-accurate 3D bathroom & heating fixtures
 * (PAA VARIO LONG, Grohe Tempesta 110, Duravit No.1 + Grohe Eurosmart M, Duravit D-Neo + Grohe
 * Skate Cosmopolitan, Zehnder Aura towel warmer, and living room thermostatic radiator).
 */
export const Fixture3D = React.memo(function Fixture3D({
  fixture,
  isSelected,
  chromeMat,
  brushedSilverMat,
  wallTileMap,
  onSelect,
}: {
  fixture: BathroomFixture;
  isSelected: boolean;
  chromeMat: THREE.MeshStandardMaterial;
  brushedSilverMat: THREE.MeshStandardMaterial;
  wallTileMap: THREE.CanvasTexture;
  onSelect: (id: string) => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const w = fixture.widthCm * CM_TO_M;
  const d = fixture.depthCm * CM_TO_M;
  const h = fixture.heightCm * CM_TO_M;
  const elev = fixture.elevationCm * CM_TO_M;
  const cx = (fixture.x + fixture.widthCm / 2) * CM_TO_M;
  const cz = (fixture.y + fixture.depthCm / 2) * CM_TO_M;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(fixture.id);
  };

  // Shared ceramic materials per ceramic fixture (cleanly disposed on unmount)
  const { ceramicMat, ceramicDoubleMat, ceramicUnderMat } = useMemo(() => {
    if (fixture.kind !== 'bathtub' && fixture.kind !== 'sink' && fixture.kind !== 'toilet') {
      return { ceramicMat: null, ceramicDoubleMat: null, ceramicUnderMat: null };
    }
    return {
      ceramicMat: new THREE.MeshPhysicalMaterial({
        color: '#FFFFFF',
        roughness: 0.13,
        clearcoat: 0.36,
        clearcoatRoughness: 0.14,
      }),
      ceramicDoubleMat: new THREE.MeshPhysicalMaterial({
        color: '#FDFDFC',
        roughness: 0.14,
        clearcoat: 0.34,
        clearcoatRoughness: 0.15,
        side: THREE.DoubleSide,
      }),
      ceramicUnderMat: new THREE.MeshStandardMaterial({
        color: '#F8FAFC',
        roughness: 0.22,
        side: THREE.DoubleSide,
      }),
    };
  }, [fixture.kind]);

  useEffect(() => {
    return () => {
      ceramicMat?.dispose();
      ceramicDoubleMat?.dispose();
      ceramicUnderMat?.dispose();
    };
  }, [ceramicMat, ceramicDoubleMat, ceramicUnderMat]);

  useEffect(() => {
    const col = isSelected ? '#D97706' : '#000000';
    const intensity = isSelected ? 0.2 : 0;
    if (ceramicMat) {
      ceramicMat.emissive.set(col);
      ceramicMat.emissiveIntensity = intensity;
    }
    if (ceramicDoubleMat) {
      ceramicDoubleMat.emissive.set(col);
      ceramicDoubleMat.emissiveIntensity = intensity;
    }
    invalidate();
  }, [ceramicMat, ceramicDoubleMat, isSelected, invalidate]);

  if (fixture.kind === 'bathtub' && ceramicMat && ceramicDoubleMat) {
    return (
      <BathtubAndShower3D
        cx={cx}
        cz={cz}
        fixtureY={fixture.y}
        w={w}
        h={h}
        d={d}
        ceramicMat={ceramicMat}
        ceramicDoubleMat={ceramicDoubleMat}
        chromeMat={chromeMat}
        brushedSilverMat={brushedSilverMat}
        wallTileMap={wallTileMap}
        onClick={handleClick}
      />
    );
  }

  if (fixture.kind === 'sink' && ceramicMat && ceramicDoubleMat && ceramicUnderMat) {
    return (
      <VanityAndSink3D
        cx={cx}
        cz={cz}
        elev={elev}
        w={w}
        ceramicMat={ceramicMat}
        ceramicDoubleMat={ceramicDoubleMat}
        ceramicUnderMat={ceramicUnderMat}
        chromeMat={chromeMat}
        brushedSilverMat={brushedSilverMat}
        onClick={handleClick}
      />
    );
  }

  if (fixture.kind === 'toilet' && ceramicMat && ceramicDoubleMat) {
    return (
      <ToiletAndFlush3D
        cx={cx}
        cz={cz}
        d={d}
        ceramicMat={ceramicMat}
        ceramicDoubleMat={ceramicDoubleMat}
        chromeMat={chromeMat}
        brushedSilverMat={brushedSilverMat}
        onClick={handleClick}
      />
    );
  }

  if (fixture.kind === 'towel-warmer') {
    return (
      <ZehnderTowelWarmer3D
        cx={cx}
        elev={elev}
        cz={cz}
        w={w}
        h={h}
        chromeMat={chromeMat}
        brushedSilverMat={brushedSilverMat}
        onClick={handleClick}
      />
    );
  }

  if (fixture.kind === 'radiator') {
    return (
      <Radiator3D
        cx={cx}
        elev={elev}
        cz={cz}
        w={w}
        h={h}
        d={d}
        isSelected={isSelected}
        chromeMat={chromeMat}
        onClick={handleClick}
      />
    );
  }

  return null;
});
