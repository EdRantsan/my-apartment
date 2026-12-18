import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { Opening } from '../../types/floorplan';
import { CM_TO_M, getBounds2D } from './sceneUtils';

export interface OpeningSharedMaterials {
  pvcFrameMat: THREE.MeshStandardMaterial;
  exteriorFrameMat: THREE.MeshStandardMaterial;
  windowSillMat: THREE.MeshStandardMaterial;
  exteriorSillMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  brushedSilverMat: THREE.MeshStandardMaterial;
}

/**
 * Interactive 3D Door that smoothly swings open/closed around its exact CAD hinge point.
 * Uses frame-rate-independent damping and demand-mode invalidation (0 GPU work once settled).
 */
export const Door3D = React.memo(function Door3D({
  opening,
  isOpen,
  isSelected,
  entryDoorHex,
  interiorDoorHex,
  materials,
  onToggleDoor,
  onSelectOpening,
}: {
  opening: Opening;
  isOpen: boolean;
  isSelected: boolean;
  entryDoorHex: string;
  interiorDoorHex: string;
  materials: OpeningSharedMaterials;
  onToggleDoor: (id: string) => void;
  onSelectOpening: (id: string) => void;
}) {
  const pivotRef = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const swing = opening.swing;

  const cb = useMemo(() => getBounds2D(opening.cutoutPolygon), [opening.cutoutPolygon]);
  const isHorizontalWall = cb.maxX - cb.minX >= cb.maxY - cb.minY;

  const { hingeX, hingeZ, leafLengthM, closedAngleY, openAngleY, doorHeightM, frameThicknessM } =
    useMemo(() => {
      if (!swing) {
        return {
          hingeX: ((cb.minX + cb.maxX) / 2) * CM_TO_M,
          hingeZ: ((cb.minY + cb.maxY) / 2) * CM_TO_M,
          leafLengthM: (opening.leafWidthCm ?? opening.widthCm) * CM_TO_M,
          closedAngleY: 0,
          openAngleY: 0,
          doorHeightM: opening.heightCm * CM_TO_M,
          frameThicknessM: 0.12,
        };
      }
      const hx = swing.hinge.x * CM_TO_M;
      const hz = swing.hinge.y * CM_TO_M;
      const cx = swing.closedEnd.x * CM_TO_M;
      const cz = swing.closedEnd.y * CM_TO_M;
      const ox = swing.openEnd.x * CM_TO_M;
      const oz = swing.openEnd.y * CM_TO_M;

      const cAngle = Math.atan2(-(cz - hz), cx - hx);
      let oAngle = Math.atan2(-(oz - hz), ox - hx);

      let delta = oAngle - cAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      oAngle = cAngle + delta;

      const len = Math.hypot(cx - hx, cz - hz);
      const wallThick = isHorizontalWall ? cb.maxY - cb.minY : cb.maxX - cb.minX;

      return {
        hingeX: hx,
        hingeZ: hz,
        leafLengthM: len,
        closedAngleY: cAngle,
        openAngleY: oAngle,
        doorHeightM: opening.heightCm * CM_TO_M,
        frameThicknessM: Math.max(0.08, wallThick * CM_TO_M),
      };
    }, [swing, cb, opening.leafWidthCm, opening.widthCm, opening.heightCm, isHorizontalWall]);

  const currentAngleRef = useRef(isOpen ? openAngleY : closedAngleY);

  useEffect(() => {
    invalidate();
  }, [isOpen, isSelected, invalidate]);

  useFrame((state, delta) => {
    if (!pivotRef.current) return;
    const target = isOpen ? openAngleY : closedAngleY;
    const diff = target - currentAngleRef.current;
    if (Math.abs(diff) < 0.0005) {
      if (currentAngleRef.current !== target) {
        currentAngleRef.current = target;
        pivotRef.current.rotation.y = target;
        state.gl.shadowMap.needsUpdate = true;
        state.invalidate();
      }
      return;
    }
    const alpha = 1 - Math.exp(-9 * Math.min(delta, 0.05));
    currentAngleRef.current += diff * alpha;
    pivotRef.current.rotation.y = currentAngleRef.current;
    state.gl.shadowMap.needsUpdate = true;
    state.invalidate();
  });

  const isBalconyDoor = opening.type === 'balcony-door';
  const doorColor =
    opening.type === 'door-entry'
      ? entryDoorHex
      : isBalconyDoor
        ? '#F4F2EC'
        : interiorDoorHex;

  const leafThickM = 0.044;
  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onToggleDoor(opening.id);
    onSelectOpening(opening.id);
  };

  const cxM = ((cb.minX + cb.maxX) / 2) * CM_TO_M;
  const czM = ((cb.minY + cb.maxY) / 2) * CM_TO_M;
  const spanM = (isHorizontalWall ? cb.maxX - cb.minX : cb.maxY - cb.minY) * CM_TO_M;
  const jambThickM = isBalconyDoor ? 0.065 : 0.058;
  const frameDepthM = isBalconyDoor ? 0.13 : frameThicknessM + 0.031;
  const frameHeaderDepthM = isBalconyDoor ? 0.13 : frameDepthM;
  const frameHeaderSpanM = spanM;
  const jambHeightM = doorHeightM - jambThickM;
  const solidLeafBottomM = 0.0075;
  const solidLeafHeightM = doorHeightM - jambThickM - solidLeafBottomM - 0.003;
  const frameShiftX = isBalconyDoor && !isHorizontalWall ? -0.02 : 0;
  const frameShiftZ = isBalconyDoor && isHorizontalWall ? -0.02 : 0;

  // One shared frame material per door instance (or shared PVC material for balcony door)
  const solidDoorMat = useMemo(() => {
    if (isBalconyDoor) return null;
    return new THREE.MeshStandardMaterial({
      color: doorColor,
      roughness: 0.52,
      metalness: 0.04,
    });
  }, [isBalconyDoor, doorColor]);

  useEffect(() => {
    return () => {
      solidDoorMat?.dispose();
    };
  }, [solidDoorMat]);

  useEffect(() => {
    if (!solidDoorMat) return;
    solidDoorMat.emissive.set(isSelected ? '#D97706' : '#000000');
    solidDoorMat.emissiveIntensity = isSelected ? 0.18 : 0;
    invalidate();
  }, [solidDoorMat, isSelected, invalidate]);

  const frameMat = isBalconyDoor ? materials.pvcFrameMat : solidDoorMat!;
  const sashH = doorHeightM - 0.05;
  const halfFrameD = frameDepthM / 2;
  const halfLeafT = leafThickM / 2;

  return (
    <group>
      {/* Door Frame / Casing (dual-color anthracite exterior / white interior for balcony door) */}
      <group position={[cxM + frameShiftX, doorHeightM / 2, czM + frameShiftZ]}>
        {isBalconyDoor && !isHorizontalWall ? (
          <>
            {/* Exterior matte anthracite frame half (-X, facing balcony) */}
            <mesh
              position={[-halfFrameD / 2, 0, -(spanM / 2 - jambThickM / 2)]}
              material={materials.exteriorFrameMat}
              castShadow
              receiveShadow
              onClick={handleClick}
            >
              <boxGeometry args={[halfFrameD, doorHeightM, jambThickM]} />
            </mesh>
            <mesh
              position={[-halfFrameD / 2, 0, spanM / 2 - jambThickM / 2]}
              material={materials.exteriorFrameMat}
              castShadow
              receiveShadow
              onClick={handleClick}
            >
              <boxGeometry args={[halfFrameD, doorHeightM, jambThickM]} />
            </mesh>
            <mesh
              position={[-halfFrameD / 2, doorHeightM / 2 - jambThickM / 2, 0]}
              material={materials.exteriorFrameMat}
              castShadow
              onClick={handleClick}
            >
              <boxGeometry args={[halfFrameD, jambThickM, frameHeaderSpanM]} />
            </mesh>
            <mesh
              position={[-halfFrameD / 2, -doorHeightM / 2 + 0.01, 0]}
              material={materials.exteriorFrameMat}
              receiveShadow
              onClick={handleClick}
            >
              <boxGeometry args={[halfFrameD, 0.02, spanM]} />
            </mesh>

            {/* Interior warm-white PVC frame half (+X, facing living room) */}
            <mesh
              position={[halfFrameD / 2, 0, -(spanM / 2 - jambThickM / 2)]}
              material={materials.pvcFrameMat}
              castShadow
              receiveShadow
              onClick={handleClick}
            >
              <boxGeometry args={[halfFrameD, doorHeightM, jambThickM]} />
            </mesh>
            <mesh
              position={[halfFrameD / 2, 0, spanM / 2 - jambThickM / 2]}
              material={materials.pvcFrameMat}
              castShadow
              receiveShadow
              onClick={handleClick}
            >
              <boxGeometry args={[halfFrameD, doorHeightM, jambThickM]} />
            </mesh>
            <mesh
              position={[halfFrameD / 2, doorHeightM / 2 - jambThickM / 2, 0]}
              material={materials.pvcFrameMat}
              castShadow
              onClick={handleClick}
            >
              <boxGeometry args={[halfFrameD, jambThickM, frameHeaderSpanM]} />
            </mesh>
            <mesh
              position={[halfFrameD / 2, -doorHeightM / 2 + 0.01, 0]}
              material={materials.pvcFrameMat}
              receiveShadow
              onClick={handleClick}
            >
              <boxGeometry args={[halfFrameD, 0.02, spanM]} />
            </mesh>
          </>
        ) : (
          <>
            <mesh
              position={
                isHorizontalWall
                  ? [-(spanM / 2 - jambThickM / 2), -jambThickM / 2, 0]
                  : [0, -jambThickM / 2, -(spanM / 2 - jambThickM / 2)]
              }
              material={frameMat}
              castShadow
              receiveShadow
              onClick={handleClick}
            >
              <boxGeometry
                args={
                  isHorizontalWall
                    ? [jambThickM, jambHeightM, frameDepthM]
                    : [frameDepthM, jambHeightM, jambThickM]
                }
              />
            </mesh>

            <mesh
              position={
                isHorizontalWall
                  ? [spanM / 2 - jambThickM / 2, -jambThickM / 2, 0]
                  : [0, -jambThickM / 2, spanM / 2 - jambThickM / 2]
              }
              material={frameMat}
              castShadow
              receiveShadow
              onClick={handleClick}
            >
              <boxGeometry
                args={
                  isHorizontalWall
                    ? [jambThickM, jambHeightM, frameDepthM]
                    : [frameDepthM, jambHeightM, jambThickM]
                }
              />
            </mesh>

            <mesh
              position={[0, doorHeightM / 2 - jambThickM / 2, 0]}
              material={frameMat}
              castShadow
              receiveShadow
              onClick={handleClick}
            >
              <boxGeometry
                args={
                  isHorizontalWall
                    ? [frameHeaderSpanM, jambThickM, frameHeaderDepthM]
                    : [frameHeaderDepthM, jambThickM, frameHeaderSpanM]
                }
              />
            </mesh>

            {/* Bottom PVC threshold rail on balcony door */}
            {isBalconyDoor && (
              <mesh
                position={[0, -doorHeightM / 2 + 0.01, 0]}
                material={materials.pvcFrameMat}
                receiveShadow
                onClick={handleClick}
              >
                <boxGeometry
                  args={isHorizontalWall ? [spanM, 0.02, frameDepthM] : [frameDepthM, 0.02, spanM]}
                />
              </mesh>
            )}
          </>
        )}
      </group>

      {/* Pivoting Door Leaf */}
      <group
        ref={pivotRef}
        position={[hingeX, 0, hingeZ]}
        rotation={[0, isOpen ? openAngleY : closedAngleY, 0]}
      >
        {isBalconyDoor ? (
          <group position={[leafLengthM / 2, doorHeightM / 2, 0]} onClick={handleClick}>
            {/* Exterior anthracite sash cladding (+Z in local leaf coords faces -X balcony when closed) */}
            <mesh
              position={[0, sashH / 2 - 0.05, halfLeafT / 2]}
              material={materials.exteriorFrameMat}
              castShadow
            >
              <boxGeometry args={[leafLengthM, 0.1, halfLeafT]} />
            </mesh>
            <mesh
              position={[0, -sashH / 2 + 0.085, halfLeafT / 2]}
              material={materials.exteriorFrameMat}
              castShadow
            >
              <boxGeometry args={[leafLengthM, 0.17, halfLeafT]} />
            </mesh>
            <mesh
              position={[-leafLengthM / 2 + 0.055, 0, halfLeafT / 2]}
              material={materials.exteriorFrameMat}
              castShadow
            >
              <boxGeometry args={[0.11, sashH, halfLeafT]} />
            </mesh>
            <mesh
              position={[leafLengthM / 2 - 0.055, 0, halfLeafT / 2]}
              material={materials.exteriorFrameMat}
              castShadow
            >
              <boxGeometry args={[0.11, sashH, halfLeafT]} />
            </mesh>

            {/* Interior warm-white PVC sash face (-Z in local leaf coords faces +X living room when closed) */}
            <mesh
              position={[0, sashH / 2 - 0.05, -halfLeafT / 2]}
              material={materials.pvcFrameMat}
              castShadow
            >
              <boxGeometry args={[leafLengthM, 0.1, halfLeafT]} />
            </mesh>
            <mesh
              position={[0, -sashH / 2 + 0.085, -halfLeafT / 2]}
              material={materials.pvcFrameMat}
              castShadow
            >
              <boxGeometry args={[leafLengthM, 0.17, halfLeafT]} />
            </mesh>
            <mesh
              position={[-leafLengthM / 2 + 0.055, 0, -halfLeafT / 2]}
              material={materials.pvcFrameMat}
              castShadow
            >
              <boxGeometry args={[0.11, sashH, halfLeafT]} />
            </mesh>
            <mesh
              position={[leafLengthM / 2 - 0.055, 0, -halfLeafT / 2]}
              material={materials.pvcFrameMat}
              castShadow
            >
              <boxGeometry args={[0.11, sashH, halfLeafT]} />
            </mesh>

            {/* Reflective architectural glazing WITHOUT expensive transmission render-target pass */}
            <mesh material={materials.glassMat}>
              <boxGeometry args={[leafLengthM - 0.2, sashH - 0.26, 0.014]} />
            </mesh>
          </group>
        ) : (
          <mesh
            position={[leafLengthM / 2, solidLeafBottomM + solidLeafHeightM / 2, 0]}
            material={solidDoorMat!}
            castShadow
            receiveShadow
            onClick={handleClick}
          >
            <boxGeometry args={[leafLengthM, solidLeafHeightM, leafThickM]} />
          </mesh>
        )}

        {/* Silver / Chrome Lever Handle on Square Rosette */}
        <group position={[leafLengthM - 0.08, 1.02, 0]} onClick={handleClick}>
          <mesh position={[0, 0, leafThickM / 2 + 0.005]} material={materials.brushedSilverMat}>
            <boxGeometry args={[0.052, 0.052, 0.01]} />
          </mesh>
          <mesh
            position={[0, 0, leafThickM / 2 + 0.018]}
            rotation={[Math.PI / 2, 0, 0]}
            material={materials.chromeMat}
          >
            <cylinderGeometry args={[0.009, 0.011, 0.022, 12]} />
          </mesh>
          <mesh position={[-0.048, 0, leafThickM / 2 + 0.032]} material={materials.chromeMat}>
            <boxGeometry args={[0.125, 0.018, 0.014]} />
          </mesh>

          <mesh position={[0, 0, -(leafThickM / 2 + 0.005)]} material={materials.brushedSilverMat}>
            <boxGeometry args={[0.052, 0.052, 0.01]} />
          </mesh>
          <mesh
            position={[0, 0, -(leafThickM / 2 + 0.018)]}
            rotation={[Math.PI / 2, 0, 0]}
            material={materials.chromeMat}
          >
            <cylinderGeometry args={[0.009, 0.011, 0.022, 12]} />
          </mesh>
          <mesh position={[-0.048, 0, -(leafThickM / 2 + 0.032)]} material={materials.chromeMat}>
            <boxGeometry args={[0.125, 0.018, 0.014]} />
          </mesh>
        </group>
      </group>
    </group>
  );
});

/**
 * 3D Window with PVC frame, interior/exterior sill, center mullion, and reflective double glazing.
 */
export const Window3D = React.memo(function Window3D({
  opening,
  maxWallHeightCm,
  materials,
  onSelectOpening,
}: {
  opening: Opening;
  maxWallHeightCm: number;
  materials: OpeningSharedMaterials;
  onSelectOpening: (id: string) => void;
}) {
  const cb = useMemo(() => getBounds2D(opening.cutoutPolygon), [opening.cutoutPolygon]);
  if (maxWallHeightCm <= opening.sillHeightCm) return null;

  const isHorizontal = cb.maxX - cb.minX >= cb.maxY - cb.minY;
  const cx = ((cb.minX + cb.maxX) / 2) * CM_TO_M;
  const cz = ((cb.minY + cb.maxY) / 2) * CM_TO_M;
  const sillM = opening.sillHeightCm * CM_TO_M;
  const effectiveTopCm = Math.min(opening.sillHeightCm + opening.heightCm, maxWallHeightCm);
  const winHeightM = Math.max(0.1, (effectiveTopCm - opening.sillHeightCm) * CM_TO_M);
  const cy = sillM + winHeightM / 2;

  const spanM = (isHorizontal ? cb.maxX - cb.minX : cb.maxY - cb.minY) * CM_TO_M;
  const wallDepthM = (isHorizontal ? cb.maxY - cb.minY : cb.maxX - cb.minX) * CM_TO_M;
  const frameDepthM = 0.09;
  const halfFrameD = frameDepthM / 2;
  const frameWidthM = 0.065;

  return (
    <group
      position={[cx, cy, cz]}
      onClick={(e) => {
        e.stopPropagation();
        onSelectOpening(opening.id);
      }}
    >
      {!isHorizontal ? (
        <>
          {/* Interior Warm-White Window Sill (Подоконник, +X half inside room) */}
          <mesh
            position={[wallDepthM / 4 + 0.012, -winHeightM / 2 + 0.015, 0]}
            material={materials.windowSillMat}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[wallDepthM / 2 + 0.024, 0.03, spanM + 0.04]} />
          </mesh>
          {/* Exterior Matte Anthracite Metal Drip Sill (Наружный отлив, -X half outside facade) */}
          <mesh
            position={[-(wallDepthM / 4 + 0.014), -winHeightM / 2 + 0.008, 0]}
            material={materials.exteriorSillMat}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[wallDepthM / 2 + 0.028, 0.016, spanM + 0.02]} />
          </mesh>

          {/* Dual-Color PVC Frame: Exterior Anthracite (-X) + Interior White (+X) */}
          {[
            { xOff: -halfFrameD / 2, mat: materials.exteriorFrameMat, key: 'ext' },
            { xOff: halfFrameD / 2, mat: materials.pvcFrameMat, key: 'int' },
          ].map(({ xOff, mat, key }) => (
            <group key={key}>
              <mesh position={[xOff, winHeightM / 2 - frameWidthM / 2, 0]} material={mat} castShadow>
                <boxGeometry args={[halfFrameD, frameWidthM, spanM]} />
              </mesh>
              <mesh position={[xOff, -winHeightM / 2 + frameWidthM / 2, 0]} material={mat} castShadow>
                <boxGeometry args={[halfFrameD, frameWidthM, spanM]} />
              </mesh>
              <mesh position={[xOff, 0, -(spanM / 2 - frameWidthM / 2)]} material={mat} castShadow>
                <boxGeometry args={[halfFrameD, winHeightM, frameWidthM]} />
              </mesh>
              <mesh position={[xOff, 0, spanM / 2 - frameWidthM / 2]} material={mat} castShadow>
                <boxGeometry args={[halfFrameD, winHeightM, frameWidthM]} />
              </mesh>
              {/* Vertical Mullion (импост створки) — only on windows with an operable casement (bedrooms) */}
              {opening.casement && (
                <mesh position={[xOff, 0, -spanM * 0.14]} material={mat} castShadow>
                  <boxGeometry args={[halfFrameD * 0.9, winHeightM - frameWidthM, frameWidthM * 0.85]} />
                </mesh>
              )}
            </group>
          ))}
        </>
      ) : (
        <>
          {/* Fallback Horizontal Window Sill & Frame */}
          <mesh
            position={[0, -winHeightM / 2 + 0.015, 0]}
            material={materials.windowSillMat}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[spanM + 0.04, 0.03, wallDepthM + 0.04]} />
          </mesh>
          <mesh position={[0, winHeightM / 2 - frameWidthM / 2, 0]} material={materials.pvcFrameMat} castShadow>
            <boxGeometry args={[spanM, frameWidthM, frameDepthM]} />
          </mesh>
          <mesh position={[0, -winHeightM / 2 + frameWidthM / 2, 0]} material={materials.pvcFrameMat} castShadow>
            <boxGeometry args={[spanM, frameWidthM, frameDepthM]} />
          </mesh>
          <mesh position={[-(spanM / 2 - frameWidthM / 2), 0, 0]} material={materials.pvcFrameMat} castShadow>
            <boxGeometry args={[frameWidthM, winHeightM, frameDepthM]} />
          </mesh>
          <mesh position={[spanM / 2 - frameWidthM / 2, 0, 0]} material={materials.pvcFrameMat} castShadow>
            <boxGeometry args={[frameWidthM, winHeightM, frameDepthM]} />
          </mesh>
          {opening.casement && (
            <mesh position={[-spanM * 0.14, 0, 0]} material={materials.pvcFrameMat} castShadow>
              <boxGeometry args={[frameWidthM * 0.85, winHeightM - frameWidthM, frameDepthM * 0.9]} />
            </mesh>
          )}
        </>
      )}

      {/* Double-Glazed Glass Pane */}
      <mesh material={materials.glassMat}>
        <boxGeometry
          args={
            isHorizontal
              ? [spanM - frameWidthM * 2, winHeightM - frameWidthM * 2, 0.018]
              : [0.018, winHeightM - frameWidthM * 2, spanM - frameWidthM * 2]
          }
        />
      </mesh>
    </group>
  );
});
