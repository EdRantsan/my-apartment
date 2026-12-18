import React, {
  forwardRef,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
  Sky,
} from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import {
  AlertTriangle,
  Aperture,
  Camera,
  Compass,
  DoorOpen,
  Footprints,
  Gamepad2,
  Layers,
  PanelLeftOpen,
  Sun,
  Tag,
} from 'lucide-react';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useFloorplanStore } from '../../store/useFloorplanStore';
import type { CameraBookmark, FloorplanData, Room } from '../../types/floorplan';
import { computePolygonBounds } from '../../utils/geometry';
import { ApartmentScene3D } from './ApartmentScene3D';
import { CameraBookmarksMenu } from './CameraBookmarksMenu';
import {
  buildWalkCollisionBoxes,
  resolveWalkMovement,
  type CollisionBox,
} from './walkCollisions';
import { WalkTouchControls, type TouchMoveVector } from './WalkTouchControls';

const PhotoRenderModal = lazy(() => import('./PhotoRenderModal'));
const ExteriorContext3D = lazy(() => import('./ExteriorContext3D'));

export interface Floorplan3DViewHandle {
  focusRoom: (room: Room) => void;
  resetView: () => void;
  exportScreenshotPng: () => void;
}

type CameraMode = 'orbit' | 'walk';

interface CameraPreset {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'iso',
    label: 'Общий вид',
    position: [4.8, 10.2, 13.8],
    target: [4.7, 0.7, 5.2],
  },
  {
    id: 'living',
    label: 'Гостиная',
    position: [7.6, 3.6, 3.4],
    target: [3.2, 0.7, 4.9],
  },
  {
    id: 'bathroom',
    label: 'Санузел A1-4',
    position: [6.0, 3.5, 7.2],
    target: [6.9, 0.6, 8.95],
  },
  {
    id: 'bed3',
    label: 'Спальня A1-3',
    position: [2.6, 3.4, 3.4],
    target: [4.5, 0.9, 1.5],
  },
  {
    id: 'top',
    label: 'Сверху',
    position: [4.7, 13.8, 5.25],
    target: [4.7, 0.0, 5.2],
  },
];

interface WalkSpawnPoint {
  id: string;
  label: string;
  position: [number, number, number];
  yawRad: number;
  pitchRad?: number;
  requiresBalconyDoorOpen?: boolean;
}

const WALK_SPAWNS: WalkSpawnPoint[] = [
  {
    id: 'walk-sofa-tv',
    label: 'С дивана на ТВ',
    position: [3.35, 1.08, 5.85],
    yawRad: 0.0,
    pitchRad: -0.02,
  },
  {
    id: 'walk-living-eket',
    label: 'Гостиная и EKET',
    position: [5.35, 1.62, 4.95],
    yawRad: 1.05,
    pitchRad: -0.06,
  },
  {
    id: 'walk-kitchen',
    label: 'Кухня',
    position: [5.45, 1.62, 4.45],
    yawRad: -1.45,
    pitchRad: -0.06,
  },
  {
    id: 'walk-balcony',
    label: 'На балконе',
    position: [0.95, 1.62, 4.9],
    yawRad: 1.62,
    pitchRad: -0.14,
    requiresBalconyDoorOpen: true,
  },
  {
    id: 'walk-bath',
    label: 'Санузел A1-4',
    position: [6.45, 1.62, 8.3],
    yawRad: -2.45,
    pitchRad: -0.14,
  },
  {
    id: 'walk-bed3',
    label: 'Спальня A1-3',
    position: [3.3, 1.62, 1.75],
    yawRad: -1.35,
    pitchRad: -0.06,
  },
  {
    id: 'walk-bed5',
    label: 'Спальня A1-5',
    position: [3.4, 1.62, 8.35],
    yawRad: 1.25,
    pitchRad: -0.06,
  },
];

interface LiveWalkPose {
  position: [number, number, number];
  yawRad: number;
  pitchRad: number;
}

/**
 * Computes realistic solar position and atmospheric colors
 * aligned to the building's compass orientation (northAngleDeg = 37°).
 */
function computeSolarSunState(hour: number, northAngleDeg: number) {
  const azimuthFromNorthDeg = 80 + ((hour - 7) / 13.5) * 210;
  const planAngleDeg = (northAngleDeg + azimuthFromNorthDeg) % 360;
  const planAngleRad = (planAngleDeg * Math.PI) / 180;

  const normNoon = (hour - 13.25) / 6.8;
  const altitudeDeg = Math.max(6, Math.round(56 * Math.cos(normNoon * (Math.PI / 2.1))));
  const altRad = (altitudeDeg * Math.PI) / 180;

  const dist = 16;
  const horizDist = dist * Math.cos(altRad);
  const centerX = 4.7;
  const centerZ = 5.2;

  const sunX = centerX + horizDist * Math.sin(planAngleRad);
  const sunZ = centerZ - horizDist * Math.cos(planAngleRad);
  const sunY = Math.max(1.8, dist * Math.sin(altRad));

  const isGoldenHour = hour >= 17.5 || hour <= 8.5;
  const isLateSunset = hour >= 19.2;
  const sunsetFactor = THREE.MathUtils.clamp((25 - altitudeDeg) / 19, 0, 1);

  const sunColor = isLateSunset
    ? '#FFB87A'
    : isGoldenHour
      ? '#FFE9C8'
      : '#FFFDF7';

  // Calibrated for Khronos PBR Neutral tone mapping + 360-degree Environment IBL
  const sunIntensity = isLateSunset ? 1.65 : isGoldenHour ? 2.05 : 2.2;
  const ambientIntensity = isLateSunset ? 0.26 : 0.34;

  const az = ((azimuthFromNorthDeg % 360) + 360) % 360;
  const dirLabel =
    az < 115
      ? 'Восток'
      : az < 160
        ? 'ЮВ'
        : az < 205
          ? 'Юг'
          : az < 255
            ? 'ЮЗ (в окна)'
            : 'Запад (в окна)';

  return {
    isNight: false,
    sunPos: [sunX, sunY, sunZ] as [number, number, number],
    skySunPos: [sunX - centerX, sunY, sunZ - centerZ] as [number, number, number],
    skyTurbidity: THREE.MathUtils.lerp(2.6, 7.2, sunsetFactor),
    skyRayleigh: THREE.MathUtils.lerp(0.65, 1.85, sunsetFactor),
    skyMieCoefficient: THREE.MathUtils.lerp(0.004, 0.014, sunsetFactor),
    horizonHex: isLateSunset ? '#E7D1BC' : isGoldenHour ? '#EBE2D6' : '#DCE7F2',
    sunIntensity,
    sunColor,
    ambientIntensity,
    ambientColor: isGoldenHour ? '#FFF9F0' : '#FFFDF9',
    hemiSky: isGoldenHour ? '#FFF3E2' : '#EDF5FF',
    hemiGround: '#EFE8DC',
    bgHex: isLateSunset ? '#E4DDD2' : '#EFECE4',
    groundHex: isLateSunset ? '#D9D2C7' : '#E7E3D8',
    compassLabel: `${dirLabel} · ${altitudeDeg}°`,
    azimuthDeg: Math.round(az),
    altitudeDeg,
  };
}

function formatHour(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Exposes live R3F scene, camera, and invalidate to parent UI,
 * and handles zero-copy PNG screenshot capture immediately after EffectComposer (priority 2)
 * so WebGL can run without `preserveDrawingBuffer: true`.
 */
function ThreeSceneBridge({
  sceneRef,
  cameraRef,
  glRef,
  invalidateRef,
  screenshotRequestRef,
  perfElRef,
  apartmentCode,
}: {
  sceneRef: React.MutableRefObject<THREE.Scene | null>;
  cameraRef: React.MutableRefObject<THREE.PerspectiveCamera | null>;
  glRef: React.MutableRefObject<THREE.WebGLRenderer | null>;
  invalidateRef: React.MutableRefObject<(() => void) | null>;
  screenshotRequestRef: React.MutableRefObject<boolean>;
  perfElRef: React.MutableRefObject<HTMLSpanElement | null>;
  apartmentCode: string;
}) {
  const { scene, camera, gl, invalidate } = useThree();
  useEffect(() => {
    sceneRef.current = scene;
    cameraRef.current = camera as THREE.PerspectiveCamera;
    glRef.current = gl;
    invalidateRef.current = invalidate;
  }, [scene, camera, gl, invalidate, sceneRef, cameraRef, glRef, invalidateRef]);

  // Runs at priority 2 (immediately after EffectComposer's priority 1) in the same WebGL frame
  useFrame((state) => {
    if (perfElRef.current) {
      const { calls, triangles } = state.gl.info.render;
      const { geometries, textures } = state.gl.info.memory;
      const trisK = triangles >= 1000 ? `${(triangles / 1000).toFixed(1)}k` : `${triangles}`;
      perfElRef.current.textContent = `Calls ${calls} · Tris ${trisK} · Geo ${geometries} · Tex ${textures}`;
    }
    if (!screenshotRequestRef.current) return;
    screenshotRequestRef.current = false;
    const dataUrl = state.gl.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `apartment-${apartmentCode}-3d.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, 2);

  return null;
}

/**
 * Triggers a clean on-demand frame render whenever external React props change
 * in `frameloop="demand"` mode, and marks `gl.shadowMap.needsUpdate` only when
 * shadow-affecting state (sun, walls, doors, mode) actually changes.
 */
function DemandInvalidator({
  deps,
  shadowDeps,
}: {
  deps: ReadonlyArray<unknown>;
  shadowDeps: ReadonlyArray<unknown>;
}) {
  const { gl, invalidate } = useThree();
  useEffect(() => {
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, invalidate]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...shadowDeps, gl, invalidate]);

  return null;
}

function OrbitCameraAnimator({
  active,
  preset,
  controlsRef,
  cancelTokenRef,
}: {
  active: boolean;
  preset: CameraPreset | null;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  cancelTokenRef: React.MutableRefObject<boolean>;
}) {
  const { camera, invalidate } = useThree();
  const animatingRef = useRef(false);
  const goalPosRef = useRef(new THREE.Vector3());
  const goalTargetRef = useRef(new THREE.Vector3());

  useEffect(() => {
    if (!active || !preset) return;
    goalPosRef.current.set(...preset.position);
    goalTargetRef.current.set(...preset.target);
    cancelTokenRef.current = false;
    animatingRef.current = true;
    invalidate();
  }, [active, preset, cancelTokenRef, invalidate]);

  useFrame((state, delta) => {
    if (!active || !animatingRef.current || !controlsRef.current) return;
    if (cancelTokenRef.current) {
      animatingRef.current = false;
      return;
    }

    const alpha = 1 - Math.exp(-7 * Math.min(delta, 0.05));
    camera.position.lerp(goalPosRef.current, alpha);
    controlsRef.current.target.lerp(goalTargetRef.current, alpha);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(goalPosRef.current) < 0.025 &&
      controlsRef.current.target.distanceTo(goalTargetRef.current) < 0.025
    ) {
      camera.position.copy(goalPosRef.current);
      controlsRef.current.target.copy(goalTargetRef.current);
      controlsRef.current.update();
      animatingRef.current = false;
      return;
    }

    state.invalidate();
  });

  return null;
}

const MOVEMENT_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

function FirstPersonWalkController({
  active,
  spawn,
  collisionBoxes,
  touchMoveRef,
  livePoseRef,
}: {
  active: boolean;
  spawn: WalkSpawnPoint;
  collisionBoxes: CollisionBox[];
  touchMoveRef: React.MutableRefObject<TouchMoveVector>;
  livePoseRef: React.MutableRefObject<LiveWalkPose>;
}) {
  const { camera, gl, invalidate } = useThree();
  const keysRef = useRef<Set<string>>(new Set());
  const yawRef = useRef(spawn.yawRad);
  const pitchRef = useRef(spawn.pitchRad ?? -0.06);
  const lookPointerIdRef = useRef<number | null>(null);
  const lastLookPosRef = useRef({ x: 0, y: 0 });
  // Keep ref synchronously up to date before paint/effects so spawn & useFrame never observe a stale door state
  const collisionBoxesRef = useRef(collisionBoxes);
  useLayoutEffect(() => {
    collisionBoxesRef.current = collisionBoxes;
  }, [collisionBoxes]);

  // Reusable math scratch objects -> zero per-frame GC allocations in useFrame
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const forwardRef = useRef(new THREE.Vector3());
  const rightRef = useRef(new THREE.Vector3());

  useEffect(() => {
    if (!active) return;
    const safePos = resolveWalkMovement(
      spawn.position[0],
      spawn.position[2],
      spawn.position[0],
      spawn.position[2],
      collisionBoxesRef.current,
    );
    camera.position.set(safePos.x, spawn.position[1], safePos.z);
    yawRef.current = spawn.yawRad;
    pitchRef.current = spawn.pitchRad ?? -0.06;
    eulerRef.current.set(pitchRef.current, yawRef.current, 0, 'YXZ');
    camera.quaternion.setFromEuler(eulerRef.current);
    livePoseRef.current = {
      position: [camera.position.x, camera.position.y, camera.position.z],
      yawRad: yawRef.current,
      pitchRad: pitchRef.current,
    };
    invalidate();
  }, [active, spawn, camera, invalidate, livePoseRef]);

  useEffect(() => {
    if (!active) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (!MOVEMENT_KEYS.has(e.code)) return;
      keysRef.current.add(e.code);
      invalidate();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    const onBlur = () => {
      keysRef.current.clear();
      lookPointerIdRef.current = null;
      touchMoveRef.current.forward = 0;
      touchMoveRef.current.strafe = 0;
    };

    const dom = gl.domElement;
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (lookPointerIdRef.current !== null) return;
      lookPointerIdRef.current = e.pointerId;
      lastLookPosRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (lookPointerIdRef.current !== e.pointerId) return;
      const dx = e.clientX - lastLookPosRef.current.x;
      const dy = e.clientY - lastLookPosRef.current.y;
      lastLookPosRef.current = { x: e.clientX, y: e.clientY };
      const sensitivity = e.pointerType === 'touch' ? 0.0055 : 0.0045;
      yawRef.current -= dx * sensitivity;
      pitchRef.current = THREE.MathUtils.clamp(
        pitchRef.current - dy * (sensitivity * 0.8),
        -Math.PI / 2.4,
        Math.PI / 2.6,
      );
      eulerRef.current.set(pitchRef.current, yawRef.current, 0, 'YXZ');
      camera.quaternion.setFromEuler(eulerRef.current);
      livePoseRef.current.yawRad = yawRef.current;
      livePoseRef.current.pitchRad = pitchRef.current;
      invalidate();
    };
    const onPointerUp = (e: PointerEvent) => {
      if (lookPointerIdRef.current === e.pointerId) {
        lookPointerIdRef.current = null;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    const keys = keysRef.current;
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      keys.clear();
      lookPointerIdRef.current = null;
    };
  }, [active, gl.domElement, camera, invalidate, touchMoveRef, livePoseRef]);

  useFrame((state, delta) => {
    if (!active) return;
    const keys = keysRef.current;
    const touchFwd = touchMoveRef.current.forward;
    const touchStrafe = touchMoveRef.current.strafe;
    const hasTouchMove = Math.abs(touchFwd) > 0.04 || Math.abs(touchStrafe) > 0.04;

    if (keys.size === 0 && !hasTouchMove) return;

    eulerRef.current.set(pitchRef.current, yawRef.current, 0, 'YXZ');
    camera.quaternion.setFromEuler(eulerRef.current);

    // Clamp delta to 50 ms so tab switching never teleports through walls
    const speed = 2.4 * Math.min(delta, 0.05);
    const forward = forwardRef.current
      .set(-Math.sin(yawRef.current), 0, -Math.cos(yawRef.current))
      .normalize();
    const right = rightRef.current
      .set(Math.cos(yawRef.current), 0, -Math.sin(yawRef.current))
      .normalize();

    let moveForward = 0;
    let moveRight = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveForward += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveForward -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveRight += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveRight -= 1;

    if (hasTouchMove) {
      moveForward += touchFwd;
      moveRight += touchStrafe;
    }

    const inputLen = Math.hypot(moveForward, moveRight);
    if (inputLen > 1) {
      moveForward /= inputLen;
      moveRight /= inputLen;
    }

    const prevX = camera.position.x;
    const prevZ = camera.position.z;
    const targetX = prevX + (forward.x * moveForward + right.x * moveRight) * speed;
    const targetZ = prevZ + (forward.z * moveForward + right.z * moveRight) * speed;

    const resolved = resolveWalkMovement(
      prevX,
      prevZ,
      targetX,
      targetZ,
      collisionBoxesRef.current,
    );

    const nextY =
      Math.abs(camera.position.y - 1.62) < 0.004
        ? 1.62
        : THREE.MathUtils.lerp(camera.position.y, 1.62, Math.min(1, delta * 7.5));

    camera.position.set(resolved.x, nextY, resolved.z);
    livePoseRef.current = {
      position: [resolved.x, nextY, resolved.z],
      yawRad: yawRef.current,
      pitchRad: pitchRef.current,
    };
    state.invalidate();
  });

  return null;
}

export interface Floorplan3DViewProps {
  data: FloorplanData;
}

export const Floorplan3DView = forwardRef<Floorplan3DViewHandle, Floorplan3DViewProps>(
  function Floorplan3DView({ data }, ref) {
    const selectedEntity = useFloorplanStore((s) => s.selectedEntity);
    const setSelectedEntity = useFloorplanStore((s) => s.setSelectedEntity);
    const sidebarOpen = useFloorplanStore((s) => s.sidebarOpen);
    const setSidebarOpen = useFloorplanStore((s) => s.setSidebarOpen);
    const cameraBookmarks = useFloorplanStore((s) => s.cameraBookmarks);
    const addCameraBookmark = useFloorplanStore((s) => s.addCameraBookmark);
    const removeCameraBookmark = useFloorplanStore((s) => s.removeCameraBookmark);

    const controlsRef = useRef<OrbitControlsImpl | null>(null);
    const orbitCancelAnimRef = useRef(false);
    const threeSceneRef = useRef<THREE.Scene | null>(null);
    const threeCameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const threeGlRef = useRef<THREE.WebGLRenderer | null>(null);
    const threeInvalidateRef = useRef<(() => void) | null>(null);
    const screenshotRequestRef = useRef(false);
    const perfElRef = useRef<HTMLSpanElement | null>(null);

    const touchMoveRef = useRef<TouchMoveVector>({ forward: 0, strafe: 0 });
    const liveWalkPoseRef = useRef<LiveWalkPose>({
      position: [...WALK_SPAWNS[0].position],
      yawRad: WALK_SPAWNS[0].yawRad,
      pitchRad: WALK_SPAWNS[0].pitchRad ?? -0.06,
    });

    const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
    const [cutawayMode, setCutawayMode] = useState(false);
    const [showRoomBadges, setShowRoomBadges] = useState(true);
    const [sunHour, setSunHour] = useState<number>(17.75);
    const [glCanvasEl, setGlCanvasEl] = useState<HTMLCanvasElement | null>(null);
    const [contextLost, setContextLost] = useState(false);
    const [canvasResetKey, setCanvasResetKey] = useState(0);
    const [photoRenderTarget, setPhotoRenderTarget] = useState<{
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
    } | null>(null);
    const [showPerfHud, setShowPerfHud] = useState(false);

    // Toggle zero-overhead renderer.info HUD with Shift+P (triggers 1 demand repaint on open)
    useEffect(() => {
      const onKey = (e: KeyboardEvent) => {
        if (
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement
        ) {
          return;
        }
        if (e.shiftKey && e.code === 'KeyP') {
          e.preventDefault();
          setShowPerfHud((v) => {
            const next = !v;
            if (next) requestAnimationFrame(() => threeInvalidateRef.current?.());
            return next;
          });
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, []);

    const handleOpenPhotoRender = useCallback(() => {
      const scene = threeSceneRef.current;
      const camera = threeCameraRef.current;
      if (scene && camera) {
        setPhotoRenderTarget({ scene, camera });
      }
    }, []);

    const handleClosePhotoRender = useCallback(() => {
      setPhotoRenderTarget(null);
      // Cleanly reset live WebGL2 state & schedule a double-rAF demand repaint after WebGPU teardown
      requestAnimationFrame(() => {
        const gl = threeGlRef.current;
        if (gl) {
          if (gl.getContext().isContextLost()) {
            setContextLost(true);
            return;
          }
          gl.resetState();
          gl.shadowMap.needsUpdate = true;
        }
        threeInvalidateRef.current?.();
        requestAnimationFrame(() => {
          threeInvalidateRef.current?.();
        });
      });
    }, []);

    const [showTouchJoystick, setShowTouchJoystick] = useState<boolean>(() =>
      typeof window !== 'undefined'
        ? window.matchMedia?.('(pointer: coarse)').matches ?? false
        : false,
    );

    const [activePreset, setActivePreset] = useState<CameraPreset | null>(CAMERA_PRESETS[0]);
    const [activeWalkSpawn, setActiveWalkSpawn] = useState<WalkSpawnPoint>(WALK_SPAWNS[0]);

    const [openDoors, setOpenDoors] = useState<Record<string, boolean>>({
      'door-entry': false,
      'door-balcony': false,
      'door-bed3': false,
      'door-bed5': false,
      'door-bath': false,
    });

    const collisionBoxes = useMemo(
      () => buildWalkCollisionBoxes(data, openDoors),
      [data, openDoors],
    );

    const handleToggleDoor = useCallback((doorId: string) => {
      setOpenDoors((prev) => ({ ...prev, [doorId]: !prev[doorId] }));
    }, []);

    const anyDoorOpen = Object.values(openDoors).some(Boolean);
    const handleToggleAllDoors = useCallback(() => {
      const nextState = !anyDoorOpen;
      setOpenDoors({
        'door-entry': nextState,
        'door-balcony': nextState,
        'door-bed3': nextState,
        'door-bed5': nextState,
        'door-bath': nextState,
      });
    }, [anyDoorOpen]);

    const openInteriorDoorsOnly = useCallback(() => {
      setOpenDoors((prev) => ({
        ...prev,
        'door-entry': false,
        'door-bed3': true,
        'door-bed5': true,
        'door-bath': true,
      }));
    }, []);

    const handleTeleportToPoint = useCallback(
      (worldPos: [number, number, number]) => {
        setCameraMode('walk');
        setCutawayMode(false);
        openInteriorDoorsOnly();
        setActiveWalkSpawn({
          id: `custom-point-${Date.now()}`,
          label: 'Точка на полу',
          position: worldPos,
          yawRad: 0.65,
          pitchRad: -0.06,
        });
      },
      [openInteriorDoorsOnly],
    );

    const handleSelectBuiltInOrbit = useCallback((id: string) => {
      const found = CAMERA_PRESETS.find((p) => p.id === id);
      if (!found) return;
      setCameraMode('orbit');
      setActivePreset({ ...found });
    }, []);

    const handleSelectBuiltInWalk = useCallback(
      (id: string) => {
        const found = WALK_SPAWNS.find((w) => w.id === id);
        if (!found) return;
        setCameraMode('walk');
        setCutawayMode(false);
        setOpenDoors((prev) => ({
          ...prev,
          'door-bed3': true,
          'door-bed5': true,
          'door-bath': true,
          'door-balcony': found.requiresBalconyDoorOpen ? true : prev['door-balcony'],
        }));
        setActiveWalkSpawn({ ...found, id: `${found.id}-${Date.now()}` });
      },
      [],
    );

    const handleSelectCustomBookmark = useCallback((bm: CameraBookmark) => {
      if (bm.mode === 'orbit') {
        setCameraMode('orbit');
        setActivePreset({
          id: `${bm.id}-${Date.now()}`,
          label: bm.label,
          position: [...bm.position],
          target: bm.target ? [...bm.target] : [4.7, 0.7, 5.2],
        });
      } else {
        setCameraMode('walk');
        setCutawayMode(false);
        setOpenDoors((prev) => ({
          ...prev,
          'door-bed3': true,
          'door-bed5': true,
          'door-bath': true,
          'door-balcony': bm.position[0] < 1.75 ? true : prev['door-balcony'],
        }));
        setActiveWalkSpawn({
          id: `${bm.id}-${Date.now()}`,
          label: bm.label,
          position: [...bm.position],
          yawRad: bm.yawRad ?? 0,
          pitchRad: bm.pitchRad ?? -0.06,
        });
      }
    }, []);

    const handleSaveCurrentBookmark = useCallback(
      (label: string) => {
        const id = `bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        if (cameraMode === 'walk') {
          const pose = liveWalkPoseRef.current;
          addCameraBookmark({
            id,
            label,
            mode: 'walk',
            position: [
              Math.round(pose.position[0] * 100) / 100,
              Math.round(pose.position[1] * 100) / 100,
              Math.round(pose.position[2] * 100) / 100,
            ],
            yawRad: Math.round(pose.yawRad * 1000) / 1000,
            pitchRad: Math.round(pose.pitchRad * 1000) / 1000,
          });
        } else {
          const cam = threeCameraRef.current;
          const target = controlsRef.current?.target;
          if (!cam) return;
          addCameraBookmark({
            id,
            label,
            mode: 'orbit',
            position: [
              Math.round(cam.position.x * 100) / 100,
              Math.round(cam.position.y * 100) / 100,
              Math.round(cam.position.z * 100) / 100,
            ],
            target: target
              ? [
                  Math.round(target.x * 100) / 100,
                  Math.round(target.y * 100) / 100,
                  Math.round(target.z * 100) / 100,
                ]
              : [4.7, 0.7, 5.2],
          });
        }
      },
      [addCameraBookmark, cameraMode],
    );

    const exportScreenshotPng = useCallback(() => {
      screenshotRequestRef.current = true;
      threeInvalidateRef.current?.();
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        focusRoom: (room: Room) => {
          const b = computePolygonBounds(room.polygon);
          const cx = (b.x + b.width / 2) * 0.01;
          const cz = (b.y + b.height / 2) * 0.01;
          const span = Math.max(b.width, b.height) * 0.01;
          if (cameraMode === 'walk') {
            setActiveWalkSpawn({
              id: `focus-${room.id}-${Date.now()}`,
              label: room.name,
              position: [cx, 1.62, cz],
              yawRad: 0.5,
              pitchRad: -0.06,
            });
          } else {
            setActivePreset({
              id: `focus-${room.id}-${Date.now()}`,
              label: room.name,
              position: [cx + 0.6, Math.max(3.2, span * 1.15), cz + Math.max(2.2, span * 0.9)],
              target: [cx, 0.65, cz],
            });
          }
        },
        resetView: () => {
          if (cameraMode === 'walk') {
            setActiveWalkSpawn({ ...WALK_SPAWNS[0], id: `reset-${Date.now()}` });
          } else {
            setActivePreset({ ...CAMERA_PRESETS[0], id: `reset-${Date.now()}` });
          }
        },
        exportScreenshotPng,
      }),
      [cameraMode, exportScreenshotPng],
    );

    // Properly attach & clean up WebGL context-lost / context-restored listeners
    useEffect(() => {
      if (!glCanvasEl) return;
      const onLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const onRestored = () => {
        setContextLost(false);
        threeInvalidateRef.current?.();
      };
      glCanvasEl.addEventListener('webglcontextlost', onLost, false);
      glCanvasEl.addEventListener('webglcontextrestored', onRestored, false);
      return () => {
        glCanvasEl.removeEventListener('webglcontextlost', onLost, false);
        glCanvasEl.removeEventListener('webglcontextrestored', onRestored, false);
      };
    }, [glCanvasEl]);

    const sunState = useMemo(
      () => computeSolarSunState(sunHour, data.meta.northAngleDeg),
      [sunHour, data.meta.northAngleDeg],
    );

    // 3 solar IBL phases (rebakes Environment once via frames={1} only when crossing a phase -> 0% idle GPU)
    const iblPhase: 'morning' | 'midday' | 'sunset' =
      sunHour >= 17.5 ? 'sunset' : sunHour <= 10.2 ? 'morning' : 'midday';

    // Schedule one follow-up demand frame after Environment rebakes its CubeCamera so reflections update immediately
    useEffect(() => {
      let raf2: number | null = null;
      const raf1 = requestAnimationFrame(() => {
        threeInvalidateRef.current?.();
        raf2 = requestAnimationFrame(() => {
          threeInvalidateRef.current?.();
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        if (raf2 !== null) cancelAnimationFrame(raf2);
      };
    }, [iblPhase]);

    const iblPalette = useMemo(() => {
      if (iblPhase === 'sunset') {
        return {
          intensity: 0.64,
          bg: '#EAE4DC',
          top: '#FFF7EE',
          topIntensity: 1.45,
          west: '#FFF0DC',
          westIntensity: 2.1,
          east: '#E4EAF2',
          eastIntensity: 1.0,
          horizon: '#686D76',
          ground: '#E2DAD0',
        };
      }
      if (iblPhase === 'morning') {
        return {
          intensity: 0.62,
          bg: '#D5E6F6',
          top: '#FFFFFF',
          topIntensity: 1.55,
          west: '#EAF3FC',
          westIntensity: 1.35,
          east: '#FFF0D6',
          eastIntensity: 1.85,
          horizon: '#475569',
          ground: '#E2D8C8',
        };
      }
      return {
        intensity: 0.64,
        bg: '#DCE8F4',
        top: '#FFFFFF',
        topIntensity: 1.65,
        west: '#FFF4E2',
        westIntensity: 2.05,
        east: '#EAF2FA',
        eastIntensity: 1.15,
        horizon: '#475569',
        ground: '#E4D8C5',
      };
    }, [iblPhase]);

    const photoSunInfo = useMemo(
      () => ({
        sunPos: sunState.sunPos,
        sunColor: sunState.sunColor,
        sunIntensity: sunState.sunIntensity,
        ambientIntensity: sunState.ambientIntensity,
        ambientColor: sunState.ambientColor,
        hemiSky: sunState.hemiSky,
        hemiGround: sunState.hemiGround,
        horizonHex: sunState.horizonHex,
        bgHex: sunState.bgHex,
      }),
      [sunState],
    );

    const sunTarget = useMemo(() => {
      const target = new THREE.Object3D();
      target.position.set(4.7, 0, 5.2);
      return target;
    }, []);

    const maxWallHeightCm = cameraMode === 'walk' ? 260 : cutawayMode ? 120 : 260;

    return (
      <div className="relative w-full h-full bg-[#EFECE4] select-none overflow-hidden touch-none">
        {/* Top 3D Control Bar */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border border-[#DFDBD0] bg-[#FCFBF8]/95 px-2.5 py-1.5 shadow-md backdrop-blur-md">
            {!sidebarOpen && (
              <>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CB] bg-[#F8F6F0] px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#EAE6DC] transition-colors cursor-pointer"
                  title="Открыть боковую панель ([)"
                >
                  <PanelLeftOpen className="w-3.5 h-3.5 text-[#57534E]" />
                  Панель
                </button>
                <div className="h-4 w-px bg-[#DFDBD0] mx-0.5" />
              </>
            )}

            {/* Orbit / Walkthrough Switch */}
            <div className="flex items-center rounded-lg bg-[#EAE6DC] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setCameraMode('orbit');
                  setActivePreset({ ...CAMERA_PRESETS[0] });
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  cameraMode === 'orbit'
                    ? 'bg-[#27272A] text-[#FAF8F3] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
                title="Орбитальная камера (вращение мышью)"
              >
                <Camera className="w-3.5 h-3.5" />
                Орбита
              </button>
              <button
                type="button"
                onClick={() => {
                  setCameraMode('walk');
                  setCutawayMode(false);
                  openInteriorDoorsOnly();
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  cameraMode === 'walk'
                    ? 'bg-[#27272A] text-[#FAF8F3] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
                title="Прогулка от первого лица (рост 162 см, WASD / стрелки, коллизии стен)"
              >
                <Footprints className="w-3.5 h-3.5" />
                От 1-го лица
              </button>
            </div>

            <div className="h-4 w-px bg-[#DFDBD0] mx-0.5" />

            {/* Camera Bookmarks & Presets Dropdown */}
            <CameraBookmarksMenu
              cameraMode={cameraMode}
              builtInOrbitPresets={CAMERA_PRESETS.map((p) => ({
                id: p.id,
                label: p.label,
                mode: 'orbit',
              }))}
              builtInWalkPresets={WALK_SPAWNS.map((w) => ({
                id: w.id,
                label: w.label,
                mode: 'walk',
              }))}
              customBookmarks={cameraBookmarks}
              onSelectBuiltInOrbit={handleSelectBuiltInOrbit}
              onSelectBuiltInWalk={handleSelectBuiltInWalk}
              onSelectCustomBookmark={handleSelectCustomBookmark}
              onSaveCurrentBookmark={handleSaveCurrentBookmark}
              onDeleteCustomBookmark={removeCameraBookmark}
            />

            {cameraMode === 'orbit' && (
              <>
                <button
                  type="button"
                  onClick={() => setCutawayMode((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    cutawayMode
                      ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]/50'
                      : 'bg-[#F6F4EE] text-[#44403C] border-[#D6D3CB] hover:bg-[#EAE6DC]'
                  }`}
                  title="Срезать стены до 120 см для удобного обзора планировки и сантехники"
                >
                  <Layers className="w-3.5 h-3.5" />
                  {cutawayMode ? 'Срез 120 см' : 'Стены 260 см'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowRoomBadges((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    showRoomBadges
                      ? 'bg-[#F6F4EE] text-[#1C1917] border-[#D6D3CB]'
                      : 'bg-transparent text-[#78716C] border-transparent hover:bg-[#F1EFE9]'
                  }`}
                  title="Подписи комнат"
                >
                  <Tag className="w-3.5 h-3.5" />
                  Метки
                </button>
              </>
            )}

            {cameraMode === 'walk' && (
              <button
                type="button"
                onClick={() => setShowTouchJoystick((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  showTouchJoystick
                    ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]/50'
                    : 'bg-[#F6F4EE] text-[#44403C] border-[#D6D3CB] hover:bg-[#EAE6DC]'
                }`}
                title="Показать / скрыть экранный джойстик ходьбы"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                Джойстик
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleAllDoors}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                anyDoorOpen
                  ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]/50'
                  : 'bg-[#F6F4EE] text-[#44403C] border-[#D6D3CB] hover:bg-[#EAE6DC]'
              }`}
              title="Открыть / закрыть все двери на 90°"
            >
              <DoorOpen className="w-3.5 h-3.5" />
              {anyDoorOpen ? 'Закрыть двери' : 'Открыть двери'}
            </button>

            <div className="h-4 w-px bg-[#DFDBD0] mx-0.5" />

            {/* Lazy GPU Path-Tracer Photo Render Trigger */}
            <button
              type="button"
              onClick={handleOpenPhotoRender}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] px-2.5 py-1 text-xs font-semibold text-white shadow-xs hover:bg-[#B45309] transition-colors cursor-pointer"
              title="Фотореалистичный GPU Path-Tracing рендер в 2K / 4K с текущего ракурса"
            >
              <Aperture className="w-3.5 h-3.5" />
              Фоторендер
            </button>
          </div>
        </div>

        {/* Optional Zero-Overhead WebGL Perf HUD (Toggle: Shift+P) */}
        {showPerfHud && (
          <div className="pointer-events-auto absolute top-3 right-3 z-20 flex items-center gap-2 rounded-lg border border-[#DFDBD0] bg-[#1C1917]/90 px-2.5 py-1 text-[11px] font-mono-num text-[#FAF8F3] shadow-md backdrop-blur-xs">
            <span ref={perfElRef}>Calls — · Tris — · Geo — · Tex —</span>
            <button
              type="button"
              onClick={() => setShowPerfHud(false)}
              className="ml-1 text-[#A8A29E] hover:text-white cursor-pointer"
              title="Скрыть статистику (Shift+P)"
            >
              ×
            </button>
          </div>
        )}

        {/* Walk Mode Virtual Touch Joystick (auto on touchscreens, toggleable on desktop) */}
        {cameraMode === 'walk' && showTouchJoystick && (
          <WalkTouchControls
            moveRef={touchMoveRef}
            onInputChange={() => {
              threeInvalidateRef.current?.();
            }}
          />
        )}

        {/* WebGL Context Lost Banner */}
        {contextLost && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#EFECE4]/90 p-6 backdrop-blur-xs">
            <div className="max-w-sm rounded-2xl border border-[#DFDBD0] bg-[#FCFBF8] p-5 text-center shadow-lg">
              <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-[#D97706]" />
              <p className="text-sm font-semibold text-[#1C1917]">
                Контекст WebGL временно потерян
              </p>
              <p className="mt-1 text-xs text-[#57534E]">
                Видеодрайвер сбросил 3D-буфер. Ожидаем автоматического восстановления или нажмите кнопку ниже.
              </p>
              <button
                type="button"
                onClick={() => {
                  setContextLost(false);
                  setCanvasResetKey((k) => k + 1);
                }}
                className="mt-3 rounded-lg bg-[#27272A] px-3 py-1.5 text-xs font-medium text-[#FAF8F3] hover:bg-[#3F3F46] transition-colors cursor-pointer"
              >
                Перезагрузить 3D
              </button>
            </div>
          </div>
        )}

        {/* Bottom-Center Solar & Compass Simulator Pill */}
        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-10">
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-[#DFDBD0] bg-[#FCFBF8]/95 px-3.5 py-2 shadow-md backdrop-blur-md">
            <div className="flex items-center gap-2 shrink-0">
              <Sun className="w-4 h-4 text-[#D97706] shrink-0" />
              <span className="font-mono-num text-xs font-semibold text-[#1C1917] w-[42px] text-center shrink-0">
                {formatHour(sunHour)}
              </span>
              <input
                type="range"
                min={7.5}
                max={20.25}
                step={0.05}
                value={sunHour}
                onChange={(e) => setSunHour(Number(e.target.value))}
                className="arch-slider w-36 sm:w-44 shrink-0 cursor-pointer"
                title="Двигать солнце по траектории (азимут севера 37°)"
              />
            </div>

            <div className="hidden sm:flex items-center gap-1 shrink-0">
              {[
                { label: '09:30', val: 9.5 },
                { label: '13:30', val: 13.5 },
                { label: '18:15', val: 18.25 },
              ].map((t) => {
                const isActive = Math.abs(sunHour - t.val) < 0.25;
                return (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => setSunHour(t.val)}
                    className={`rounded border px-1.5 py-0.5 font-mono-num text-[11px] font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]/50'
                        : 'bg-[#F6F4EE] text-[#57534E] border-transparent hover:bg-[#EAE6DC]'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div
              className="flex items-center gap-1.5 border-l border-[#E5E1D7] pl-2.5 text-[11px] text-[#57534E] w-[132px] shrink-0"
              title="Истинный север повернут на 37° (окна гостиной и спален выходят на юго-запад / запад)"
            >
              <Compass className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
              <span className="font-mono-num font-medium text-[#292524] truncate">
                {sunState.compassLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Three.js Canvas: On-demand frameloop (0% idle GPU) + stable DPR (no FBO realloc stutters) + zero-copy swap */}
        <Canvas
          key={canvasResetKey}
          frameloop="demand"
          shadows
          dpr={[1, 1.25]}
          gl={{
            preserveDrawingBuffer: false,
            antialias: false,
            powerPreference: 'high-performance',
          }}
          onCreated={({ gl }) => {
            // Only re-render the 2048x2048 shadow map when sun/geometry/doors actually move
            gl.shadowMap.autoUpdate = false;
            gl.shadowMap.needsUpdate = true;
            setGlCanvasEl(gl.domElement);
          }}
          camera={{
            position: [4.8, 10.2, 13.8],
            fov: 45,
            near: 0.08,
            far: 480,
          }}
          onPointerMissed={() => setSelectedEntity(null)}
        >
          <ThreeSceneBridge
            sceneRef={threeSceneRef}
            cameraRef={threeCameraRef}
            glRef={threeGlRef}
            invalidateRef={threeInvalidateRef}
            screenshotRequestRef={screenshotRequestRef}
            perfElRef={perfElRef}
            apartmentCode={data.meta.apartmentCode}
          />

          {/* Physical Sky + far atmospheric horizon fog in Walk mode; clean architectural studio backdrop in Orbit mode */}
          {cameraMode === 'walk' ? (
            <>
              <Sky
                distance={420}
                sunPosition={sunState.skySunPos}
                turbidity={sunState.skyTurbidity}
                rayleigh={sunState.skyRayleigh}
                mieCoefficient={sunState.skyMieCoefficient}
                mieDirectionalG={0.84}
              />
              <fog attach="fog" args={[sunState.horizonHex, 115, 295]} />
            </>
          ) : (
            <>
              <color attach="background" args={[sunState.bgHex]} />
              <fog attach="fog" args={[sunState.bgHex, 24, 54]} />
            </>
          )}
          <DemandInvalidator
            deps={[
              sunHour,
              maxWallHeightCm,
              openDoors,
              showRoomBadges,
              cameraMode,
              selectedEntity,
            ]}
            shadowDeps={[sunHour, maxWallHeightCm, openDoors, cameraMode]}
          />

          {/* Gap-Free 360-Degree Architectural Studio IBL synced to solar phase (frames={1} -> 0 per-frame cost) */}
          <Environment
            key={iblPhase}
            resolution={256}
            frames={1}
            environmentIntensity={iblPalette.intensity}
          >
            <color attach="background" args={[iblPalette.bg]} />
            <Lightformer
              form="rect"
              intensity={iblPalette.topIntensity}
              color={iblPalette.top}
              scale={[24, 24, 1]}
              position={[0, 10, 0]}
              rotation={[Math.PI / 2, 0, 0]}
            />
            <Lightformer
              form="rect"
              intensity={iblPalette.westIntensity}
              color={iblPalette.west}
              scale={[14, 8, 1]}
              position={[-12, 4, 2]}
              rotation={[0, Math.PI / 2, 0]}
            />
            <Lightformer
              form="rect"
              intensity={iblPalette.eastIntensity}
              color={iblPalette.east}
              scale={[14, 8, 1]}
              position={[12, 4, -2]}
              rotation={[0, -Math.PI / 2, 0]}
            />
            <Lightformer
              form="rect"
              intensity={0.45}
              color={iblPalette.horizon}
              scale={[18, 1.4, 1]}
              position={[0, 1.2, 12]}
              rotation={[0, Math.PI, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.0}
              color={iblPalette.ground}
              scale={[28, 28, 1]}
              position={[0, -8, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            />
          </Environment>

          {/* Calibrated Architectural Day Lighting Setup (Khronos PBR Neutral) */}
          <ambientLight intensity={sunState.ambientIntensity} color={sunState.ambientColor} />
          <hemisphereLight args={[sunState.hemiSky, sunState.hemiGround, 0.62]} />

          {/* Physically-Oriented Sun Directional Light with tightened ±6.2 m frustum (~2.6x sharper shadows) */}
          <primitive object={sunTarget} />
          <directionalLight
            position={sunState.sunPos}
            target={sunTarget}
            intensity={sunState.sunIntensity}
            color={sunState.sunColor}
            castShadow
            shadow-mapSize-width={2048}
            shadow-mapSize-height={2048}
            shadow-camera-left={-6.2}
            shadow-camera-right={6.2}
            shadow-camera-top={6.2}
            shadow-camera-bottom={-6.2}
            shadow-camera-near={1}
            shadow-camera-far={34}
            shadow-bias={-0.00025}
            shadow-normalBias={0.018}
          />

          {/* Soft Opposite Indirect Fill Light */}
          <directionalLight position={[12, 9, 4]} intensity={0.22} color="#F8FAFC" />

          {/* Fake GI Bounce 1: Warm Natural-Oak Parquet -> Ceiling & Underside Bounce (no shadow cost, ignored by Path-Tracer) */}
          <directionalLight
            position={[3.5, -5.0, 5.2]}
            target={sunTarget}
            intensity={0.18 + Math.min(0.18, sunState.sunIntensity * 0.08)}
            color="#F5D6AE"
          />

          {/* Fake GI Bounce 2: West Window Sheer-Curtain Diffuse Sky Wrap inward across living room */}
          <directionalLight
            position={[-4.0, 2.2, 4.9]}
            target={sunTarget}
            intensity={0.22 + Math.min(0.16, sunState.sunIntensity * 0.07)}
            color={
              iblPhase === 'sunset'
                ? '#FFEBD4'
                : iblPhase === 'morning'
                  ? '#F5EFE4'
                  : '#EAF4FF'
            }
          />

          {/* Walk Mode: Lazy-loaded 1:1 courtyard exterior + 1-frame baked interior floor ContactShadows; Orbit Mode: Clean studio maquette ground */}
          {cameraMode === 'walk' ? (
            <>
              <Suspense fallback={null}>
                <ExteriorContext3D isDusk={sunHour >= 18.2} />
              </Suspense>
              <ContactShadows
                position={[4.4, 0.0022, 5.0]}
                opacity={0.34}
                scale={11.5}
                resolution={512}
                blur={1.85}
                far={0.72}
                frames={1}
                color="#2B2118"
              />
            </>
          ) : (
            <>
              <mesh position={[4.5, -0.065, 5.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                <planeGeometry args={[48, 48]} />
                <meshStandardMaterial color={sunState.groundHex} roughness={0.95} />
              </mesh>
              <ContactShadows
                position={[4.5, -0.025, 5.2]}
                opacity={0.26}
                scale={18}
                blur={2.2}
                far={4}
                frames={1}
              />
            </>
          )}

          {/* Parametric 3D Apartment Model */}
          <ApartmentScene3D
            data={data}
            maxWallHeightCm={maxWallHeightCm}
            openDoors={openDoors}
            showRoomBadges={showRoomBadges && cameraMode === 'orbit'}
            isWalkMode={cameraMode === 'walk'}
            selectedEntity={selectedEntity}
            onSelectEntity={setSelectedEntity}
            onToggleDoor={handleToggleDoor}
            onTeleportToPoint={handleTeleportToPoint}
          />

          {/* High-Speed ArchViz Post-Processing: Warm Half-Res N8AO (6/2) + Delicate LED Bloom + SMAA + Khronos PBR Neutral */}
          <EffectComposer multisampling={0} stencilBuffer={false}>
            <N8AO
              halfRes
              depthAwareUpsampling
              aoRadius={0.28}
              distanceFalloff={0.85}
              intensity={1.05}
              aoSamples={6}
              denoiseSamples={2}
              color="#47433E"
            />
            <Bloom
              mipmapBlur
              luminanceThreshold={1.15}
              luminanceSmoothing={0.25}
              intensity={0.22}
            />
            <SMAA />
            <ToneMapping mode={ToneMappingMode.NEUTRAL} />
          </EffectComposer>

          {/* Camera Controllers */}
          {cameraMode === 'orbit' && (
            <>
              <OrbitControls
                ref={controlsRef}
                makeDefault
                target={[4.7, 0.7, 5.2]}
                minDistance={1.4}
                maxDistance={24}
                maxPolarAngle={Math.PI / 2 - 0.03}
                enableDamping
                dampingFactor={0.08}
                onStart={() => {
                  orbitCancelAnimRef.current = true;
                }}
              />
              <OrbitCameraAnimator
                active={cameraMode === 'orbit'}
                preset={activePreset}
                controlsRef={controlsRef}
                cancelTokenRef={orbitCancelAnimRef}
              />
            </>
          )}

          <FirstPersonWalkController
            active={cameraMode === 'walk'}
            spawn={activeWalkSpawn}
            collisionBoxes={collisionBoxes}
            touchMoveRef={touchMoveRef}
            livePoseRef={liveWalkPoseRef}
          />
        </Canvas>

        {/* Lazy GPU Path-Tracer Photo Render Modal (0 KB until opened) */}
        {photoRenderTarget && (
          <Suspense
            fallback={
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/75 backdrop-blur-sm">
                <div className="rounded-xl border border-[#DFDBD0] bg-[#FCFBF8] px-5 py-3 text-xs font-medium text-[#1C1917] shadow-lg">
                  Загрузка движка GPU Path-Tracing…
                </div>
              </div>
            }
          >
            <PhotoRenderModal
              sourceScene={photoRenderTarget.scene}
              sourceCamera={photoRenderTarget.camera}
              sunInfo={photoSunInfo}
              isWalkMode={cameraMode === 'walk'}
              apartmentCode={data.meta.apartmentCode}
              onClose={handleClosePhotoRender}
            />
          </Suspense>
        )}
      </div>
    );
  },
);

export default Floorplan3DView;
