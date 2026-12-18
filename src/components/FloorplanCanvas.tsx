import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useFloorplanStore } from '../store/useFloorplanStore';
import { FurnitureAndFixturesLayer } from './FurnitureAndFixturesLayer';
import { CanvasSvgDefs } from './canvas/CanvasSvgDefs';
import { RulerOverlayLayer } from './canvas/RulerOverlayLayer';
import {
  getLodTier,
  StaticDimensionsLayer,
  StaticOpeningsLayer,
  StaticRoomLabelsLayer,
  StaticRoomsLayer,
  StaticShaftsLayer,
  StaticWallsLayer,
} from './canvas/StaticFloorplanLayers';
import type {
  FloorplanData,
  Point2D,
  RectBounds,
} from '../types/floorplan';
import {
  buildSnapIndex,
  constrainOrthogonal,
  distanceCm,
  findSmartGuides,
  findSnapTarget,
  type SmartGuide,
  type SnapCandidate,
} from '../utils/geometry';

export interface FloorplanCanvasHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  fitToView: () => void;
  focusBounds: (bounds: RectBounds) => void;
  getSvgElement: () => SVGSVGElement | null;
}

interface FloorplanCanvasProps {
  data: FloorplanData;
  onScaleDisplayChange: (scale: number) => void;
}

interface Camera {
  x: number;
  y: number;
  scale: number;
}

/* -------------------------------------------------------------------------- */
/* Main Interactive FloorplanCanvas (rAF Pan/Zoom + Multi-Touch + Ruler 2.0)  */
/* -------------------------------------------------------------------------- */

export const FloorplanCanvas = forwardRef<FloorplanCanvasHandle, FloorplanCanvasProps>(
  function FloorplanCanvas({ data, onScaleDisplayChange }, ref) {
    const viewMode = useFloorplanStore((s) => s.viewMode);
    const layers = useFloorplanStore((s) => s.layers);
    const rulerActive = useFloorplanStore((s) => s.rulerActive);
    const setRulerActive = useFloorplanStore((s) => s.setRulerActive);
    const measurements = useFloorplanStore((s) => s.measurements);
    const addMeasurement = useFloorplanStore((s) => s.addMeasurement);
    const removeMeasurement = useFloorplanStore((s) => s.removeMeasurement);
    const hoveredRoomId = useFloorplanStore((s) => s.hoveredRoomId);
    const setHoveredRoomId = useFloorplanStore((s) => s.setHoveredRoomId);
    const selectedEntity = useFloorplanStore((s) => s.selectedEntity);
    const setSelectedEntity = useFloorplanStore((s) => s.setSelectedEntity);

    const containerRef = useRef<HTMLDivElement | null>(null);
    const svgRef = useRef<SVGSVGElement | null>(null);
    const viewportGroupRef = useRef<SVGGElement | null>(null);
    const scaleBarTrackRef = useRef<HTMLDivElement | null>(null);
    const scaleBarMidRef = useRef<HTMLSpanElement | null>(null);
    const scaleBarMaxRef = useRef<HTMLSpanElement | null>(null);

    // Imperative camera updated at 60-120fps via rAF - zero React re-renders during Pan!
    const cameraRef = useRef<Camera>({ x: 120, y: 40, scale: 0.68 });
    const rafIdRef = useRef<number | null>(null);
    const stageSizeRef = useRef<{ width: number; height: number }>({ width: 1000, height: 800 });
    const hasFittedRef = useRef(false);

    // Only synced to React when scale changes (for ruler badge inverse scale + LOD tier)
    const [uiScale, setUiScale] = useState(0.68);
    const lastNotifiedScaleRef = useRef(0.68);

    // Multi-touch + pan tracking
    const activePointersRef = useRef<Map<number, Point2D>>(new Map());
    const panOriginRef = useRef<{
      pointerId: number;
      clientX: number;
      clientY: number;
      camX: number;
      camY: number;
      captured: boolean;
    } | null>(null);
    const pinchOriginRef = useRef<{
      dist: number;
      midScreen: Point2D;
      camX: number;
      camY: number;
      camScale: number;
    } | null>(null);
    const dragMovedRef = useRef(false);
    const isInteractingRef = useRef(false);
    const [isPanningUi, setIsPanningUi] = useState(false);

    // Ruler 2.0 state
    const [rulerAnchor, setRulerAnchor] = useState<Point2D | null>(null);
    const [rulerPreview, setRulerPreview] = useState<Point2D | null>(null);
    const [activeSnap, setActiveSnap] = useState<SnapCandidate | null>(null);
    const [smartGuides, setSmartGuides] = useState<SmartGuide[]>([]);
    const [shiftHeld, setShiftHeld] = useState(false);

    const snapIndex = useMemo(
      () => buildSnapIndex(data, viewMode === 'furniture'),
      [data, viewMode],
    );

    const applyCameraToDom = useCallback(() => {
      rafIdRef.current = null;
      const { x, y, scale } = cameraRef.current;
      if (viewportGroupRef.current) {
        viewportGroupRef.current.setAttribute('transform', `translate(${x}, ${y}) scale(${scale})`);
      }

      // Update metric scale bar directly in DOM
      const barCm = scale >= 2.2 ? 50 : scale >= 0.9 ? 100 : 200;
      if (scaleBarTrackRef.current) {
        scaleBarTrackRef.current.style.width = `${Math.round(barCm * scale)}px`;
      }
      if (scaleBarMidRef.current) scaleBarMidRef.current.textContent = String(barCm / 2);
      if (scaleBarMaxRef.current) scaleBarMaxRef.current.textContent = `${barCm} см`;

      // Sync React scale only if scale actually changed noticeably (keeps panning 0-re-render!)
      if (Math.abs(scale - lastNotifiedScaleRef.current) > 0.004) {
        lastNotifiedScaleRef.current = scale;
        setUiScale(scale);
        onScaleDisplayChange(scale);
      }
    }, [onScaleDisplayChange]);

    const scheduleCameraFrame = useCallback(() => {
      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(applyCameraToDom);
      }
    }, [applyCameraToDom]);

    useEffect(() => {
      return () => {
        if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
      };
    }, []);

    const focusBounds = useCallback(
      (bounds: RectBounds, pad = 96) => {
        const { width, height } = stageSizeRef.current;
        if (width <= 0 || height <= 0) return;
        const scaleX = Math.max(0.25, (width - pad) / Math.max(1, bounds.width));
        const scaleY = Math.max(0.25, (height - pad) / Math.max(1, bounds.height));
        const nextScale = Math.min(3.5, Math.max(0.28, Math.min(scaleX, scaleY)));
        const nextX = (width - bounds.width * nextScale) / 2 - bounds.x * nextScale;
        const nextY = (height - bounds.height * nextScale) / 2 - bounds.y * nextScale;
        cameraRef.current = { x: nextX, y: nextY, scale: nextScale };
        applyCameraToDom();
      },
      [applyCameraToDom],
    );

    const fitToView = useCallback(() => {
      focusBounds(data.meta.boundsCm, 96);
    }, [data.meta.boundsCm, focusBounds]);

    const zoomByCenter = useCallback(
      (factor: number) => {
        const { width, height } = stageSizeRef.current;
        const cx = width / 2;
        const cy = height / 2;
        const prev = cameraRef.current;
        const nextScale = Math.min(8, Math.max(0.25, prev.scale * factor));
        const ratio = nextScale / prev.scale;
        cameraRef.current = {
          scale: nextScale,
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
        };
        applyCameraToDom();
      },
      [applyCameraToDom],
    );

    useImperativeHandle(
      ref,
      () => ({
        zoomIn: () => zoomByCenter(1.25),
        zoomOut: () => zoomByCenter(1 / 1.25),
        fitToView,
        focusBounds: (b) => focusBounds(b, 160),
        getSvgElement: () => svgRef.current,
      }),
      [zoomByCenter, fitToView, focusBounds],
    );

    // Clear ruler transient state when deactivated via store toggle
    useEffect(() => {
      if (!rulerActive) {
        // oxlint-disable-next-line react/set-state-in-effect
        setRulerAnchor(null);
        setRulerPreview(null);
        setActiveSnap(null);
        setSmartGuides([]);
      }
    }, [rulerActive]);

    // Keyboard handling: Shift for orthogonal ruler, Esc for cancel/exit/deselect
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Shift') setShiftHeld(true);
        if (e.key === 'Escape') {
          if (rulerAnchor) {
            setRulerAnchor(null);
            setRulerPreview(null);
            setSmartGuides([]);
          } else if (rulerActive) {
            setRulerActive(false);
          } else if (selectedEntity) {
            setSelectedEntity(null);
          }
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.key === 'Shift') setShiftHeld(false);
      };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
      };
    }, [rulerAnchor, rulerActive, selectedEntity, setRulerActive, setSelectedEntity]);

    // Container ResizeObserver for initial Fit-to-View
    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          stageSizeRef.current = { width, height };
          if (!hasFittedRef.current && width > 0 && height > 0) {
            hasFittedRef.current = true;
            fitToView();
          }
        }
      });
      ro.observe(el);
      return () => ro.disconnect();
    }, [fitToView]);

    // Non-passive wheel handler (Figma / tldraw standard):
    // - Pinch gesture (ctrlKey) or Ctrl/Cmd + wheel => smooth zoom to cursor
    // - 2-finger scroll in any direction (vertical, horizontal, diagonal) => smooth pan
    useEffect(() => {
      const svgEl = svgRef.current;
      if (!svgEl) return;

      const onNativeWheel = (e: WheelEvent) => {
        e.preventDefault();
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const prev = cameraRef.current;

        if (e.ctrlKey || e.metaKey) {
          const pointerX = e.clientX - rect.left;
          const pointerY = e.clientY - rect.top;
          const zoomFactor = Math.exp(-e.deltaY * 0.01);
          const nextScale = Math.min(8, Math.max(0.25, prev.scale * zoomFactor));
          const ratio = nextScale / prev.scale;
          cameraRef.current = {
            scale: nextScale,
            x: pointerX - (pointerX - prev.x) * ratio,
            y: pointerY - (pointerY - prev.y) * ratio,
          };
          scheduleCameraFrame();
          return;
        }

        // Pan in all directions (2-finger trackpad scroll / wheel)
        const modeScale = e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? rect.height : 1;
        cameraRef.current = {
          ...prev,
          x: prev.x - e.deltaX * modeScale,
          y: prev.y - e.deltaY * modeScale,
        };
        scheduleCameraFrame();
      };

      svgEl.addEventListener('wheel', onNativeWheel, { passive: false });
      return () => svgEl.removeEventListener('wheel', onNativeWheel);
    }, [scheduleCameraFrame]);

    const screenToWorld = useCallback((clientX: number, clientY: number): Point2D => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const { x, y, scale } = cameraRef.current;
      return {
        x: Math.round(((clientX - rect.left - x) / scale) * 10) / 10,
        y: Math.round(((clientY - rect.top - y) / scale) * 10) / 10,
      };
    }, []);

    const resolveRulerPoint = useCallback(
      (rawWorld: Point2D, anchor: Point2D | null, orthogonal: boolean) => {
        const scale = cameraRef.current.scale;
        const thresholdCm = Math.max(4, Math.min(22, 14 / scale));
        let snapped = findSnapTarget(rawWorld, snapIndex, thresholdCm, true);
        let pt = snapped ? snapped.point : rawWorld;
        let guides: SmartGuide[] = [];

        if (anchor && orthogonal) {
          pt = constrainOrthogonal(anchor, pt);
          const orthoSnap = findSnapTarget(pt, snapIndex, thresholdCm * 0.6, true);
          if (orthoSnap && distanceCm(pt, orthoSnap.point) < thresholdCm * 0.5) {
            pt = constrainOrthogonal(anchor, orthoSnap.point);
            snapped = { ...orthoSnap, point: pt };
          } else {
            snapped = null;
          }
        } else if (!snapped) {
          // Smart alignment guides when not directly snapped to a corner/midpoint/edge
          const guideTol = Math.max(1.8, Math.min(8, 6 / scale));
          const res = findSmartGuides(pt, snapIndex, anchor, guideTol);
          guides = res.guides;
          pt = res.alignedPoint;
        }

        return { pt, snapped, guides };
      },
      [snapIndex],
    );

    const endGesture = useCallback((el?: SVGSVGElement, pointerId?: number) => {
      if (pointerId !== undefined) {
        activePointersRef.current.delete(pointerId);
      } else {
        activePointersRef.current.clear();
      }
      if (el && pointerId !== undefined && el.hasPointerCapture(pointerId)) {
        try {
          el.releasePointerCapture(pointerId);
        } catch {
          // Ignore if already released
        }
      }
      if (activePointersRef.current.size < 2) {
        pinchOriginRef.current = null;
      }
      if (activePointersRef.current.size === 0) {
        panOriginRef.current = null;
        isInteractingRef.current = false;
        setIsPanningUi(false);
      }
    }, []);

    const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.button === 1) e.preventDefault();

      // Track multi-touch pointers ONLY for touchscreens so mouse right-clicks / window leaves never leak into pinch state
      if (e.pointerType === 'touch') {
        activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

        // Two-finger touch pinch-to-zoom & pan
        if (activePointersRef.current.size === 2) {
          const pts = Array.from(activePointersRef.current.values());
          const rect = containerRef.current?.getBoundingClientRect();
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const midScreen = {
            x: (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0),
            y: (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0),
          };
          const cam = cameraRef.current;
          pinchOriginRef.current = {
            dist: Math.max(10, dist),
            midScreen,
            camX: cam.x,
            camY: cam.y,
            camScale: cam.scale,
          };
          panOriginRef.current = null;
          isInteractingRef.current = true;
          dragMovedRef.current = true;
          return;
        }
      }

      if (e.button === 0) {
        dragMovedRef.current = false;
      }

      const shouldPan = e.button === 1 || (!rulerActive && e.button === 0);
      if (shouldPan) {
        // Defer setPointerCapture until actual drag (>4px) so simple clicks reach child SVG elements
        const cam = cameraRef.current;
        panOriginRef.current = {
          pointerId: e.pointerId,
          clientX: e.clientX,
          clientY: e.clientY,
          camX: cam.x,
          camY: cam.y,
          captured: false,
        };
        return;
      }

      if (rulerActive && e.button === 0) {
        const rawWorld = screenToWorld(e.clientX, e.clientY);
        const { pt } = resolveRulerPoint(rawWorld, rulerAnchor, e.shiftKey || shiftHeld);
        if (!rulerAnchor) {
          setRulerAnchor(pt);
          setRulerPreview(pt);
        } else {
          const dist = distanceCm(rulerAnchor, pt);
          if (dist >= 0.5) {
            addMeasurement({
              id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              start: rulerAnchor,
              end: pt,
              distanceCm: Math.round(dist * 10) / 10,
              dxCm: Math.round(Math.abs(pt.x - rulerAnchor.x) * 10) / 10,
              dyCm: Math.round(Math.abs(pt.y - rulerAnchor.y) * 10) / 10,
            });
          }
          setRulerAnchor(null);
          setRulerPreview(null);
          setSmartGuides([]);
        }
      }
    };

    const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // Active 2-finger pinch
      if (activePointersRef.current.size === 2 && pinchOriginRef.current) {
        const pts = Array.from(activePointersRef.current.values());
        const rect = containerRef.current?.getBoundingClientRect();
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midScreen = {
          x: (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0),
          y: (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0),
        };
        const origin = pinchOriginRef.current;
        const nextScale = Math.min(8, Math.max(0.25, origin.camScale * (dist / origin.dist)));
        const ratio = nextScale / origin.camScale;
        cameraRef.current = {
          scale: nextScale,
          x: midScreen.x - (origin.midScreen.x - origin.camX) * ratio,
          y: midScreen.y - (origin.midScreen.y - origin.camY) * ratio,
        };
        scheduleCameraFrame();
        return;
      }

      // Single-pointer Pan via rAF (zero React re-renders!)
      const panOrigin = panOriginRef.current;
      if (panOrigin) {
        const dx = e.clientX - panOrigin.clientX;
        const dy = e.clientY - panOrigin.clientY;
        if (!dragMovedRef.current) {
          if (Math.hypot(dx, dy) <= 4) return;
          dragMovedRef.current = true;
          isInteractingRef.current = true;
          setIsPanningUi(true);
          if (!panOrigin.captured) {
            panOrigin.captured = true;
            try {
              e.currentTarget.setPointerCapture(panOrigin.pointerId);
            } catch {
              // Ignore capture errors
            }
          }
        }
        cameraRef.current = {
          ...cameraRef.current,
          x: panOrigin.camX + dx,
          y: panOrigin.camY + dy,
        };
        scheduleCameraFrame();
        return;
      }

      if (rulerActive) {
        const rawWorld = screenToWorld(e.clientX, e.clientY);
        const { pt, snapped, guides } = resolveRulerPoint(rawWorld, rulerAnchor, e.shiftKey || shiftHeld);
        setActiveSnap(snapped);
        setSmartGuides(guides);
        setRulerPreview(pt);
      } else if (activeSnap || smartGuides.length > 0) {
        setActiveSnap(null);
        setSmartGuides([]);
      }
    };

    const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
      endGesture(e.currentTarget, e.pointerId);
    };

    const handleSelectRoom = useCallback(
      (id: string) => {
        if (rulerActive || dragMovedRef.current) return;
        setSelectedEntity({ kind: 'room', id });
      },
      [rulerActive, setSelectedEntity],
    );

    const handleSelectOpening = useCallback(
      (id: string) => {
        if (rulerActive || dragMovedRef.current) return;
        setSelectedEntity({ kind: 'opening', id });
      },
      [rulerActive, setSelectedEntity],
    );

    const handleSelectFixture = useCallback(
      (id: string) => {
        if (rulerActive || dragMovedRef.current) return;
        setSelectedEntity({ kind: 'fixture', id });
      },
      [rulerActive, setSelectedEntity],
    );

    const handleSelectFurniture = useCallback(
      (id: string) => {
        if (rulerActive || dragMovedRef.current) return;
        setSelectedEntity({ kind: 'furniture', id });
      },
      [rulerActive, setSelectedEntity],
    );

    const handleBackgroundClick = () => {
      if (rulerActive || dragMovedRef.current) return;
      if (selectedEntity) setSelectedEntity(null);
    };

    const invScale = 1 / uiScale;
    const lodTier = getLodTier(uiScale);

    const gridStep = layers.gridStepCm;
    const gridMajorStep = gridStep === 10 ? 100 : gridStep === 50 ? 100 : 500;

    const selectedRoomId = selectedEntity?.kind === 'room' ? selectedEntity.id : null;
    const selectedOpeningId = selectedEntity?.kind === 'opening' ? selectedEntity.id : null;
    const selectedFixtureId = selectedEntity?.kind === 'fixture' ? selectedEntity.id : null;
    const selectedFurnitureId = selectedEntity?.kind === 'furniture' ? selectedEntity.id : null;

    const initBarCm = uiScale >= 2.2 ? 50 : uiScale >= 0.9 ? 100 : 200;

    return (
      <div
        ref={containerRef}
        className="relative flex-1 h-full overflow-hidden bg-[#F6F4EE] select-none touch-none"
      >
        <svg
          ref={svgRef}
          className={`w-full h-full block ${
            rulerActive ? 'cursor-crosshair' : isPanningUi ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onLostPointerCapture={() => endGesture()}
          onPointerLeave={() => {
            setActiveSnap(null);
            setSmartGuides([]);
          }}
          onAuxClick={(e) => e.preventDefault()}
          onClick={handleBackgroundClick}
        >
          <CanvasSvgDefs gridStep={gridStep} gridMajorStep={gridMajorStep} />

          <g
            ref={viewportGroupRef}
            data-viewport-group="true"
            // oxlint-disable-next-line react/refs -- synced imperatively via rAF DOM transform for 60fps zero-rerender pan/zoom
            transform={`translate(${cameraRef.current.x}, ${cameraRef.current.y}) scale(${cameraRef.current.scale})`}
          >
            {/* 1. Infinite Coordinate Grid (single <rect>!) */}
            {layers.grid && (
              <rect
                x={-8000}
                y={-8000}
                width={16000}
                height={16000}
                fill="url(#grid-major)"
                className="pointer-events-none"
              />
            )}

            {/* 2. Memoized Room Floor Polygons (2D Paper or Interior Finishes) */}
            <StaticRoomsLayer
              rooms={data.rooms}
              viewMode={viewMode}
              hoveredRoomId={hoveredRoomId}
              selectedRoomId={selectedRoomId}
              onHoverRoom={setHoveredRoomId}
              onSelectRoom={handleSelectRoom}
              isInteractingRef={isInteractingRef}
            />

            {/* 3. Bathroom Fixtures & Furniture */}
            {viewMode === 'furniture' && (
              <FurnitureAndFixturesLayer
                fixtures={data.fixtures}
                furniture={data.furniture}
                selectedFixtureId={selectedFixtureId}
                selectedFurnitureId={selectedFurnitureId}
                onSelectFixture={handleSelectFixture}
                onSelectFurniture={handleSelectFurniture}
                isInteractingRef={isInteractingRef}
              />
            )}

            {/* 4. Memoized Kitchen Niche & Shafts */}
            {layers.shaftsAndNiche && (
              <StaticShaftsLayer rooms={data.rooms} shafts={data.shafts} />
            )}

            {/* 5. Memoized Walls (with LOD wall thickness labels at high zoom) */}
            <StaticWallsLayer
              walls={data.walls}
              showThicknessBadges={layers.dimensions && lodTier === 'high'}
            />

            {/* 6. Memoized Openings (clickable for Inspector!) */}
            <StaticOpeningsLayer
              openings={data.openings}
              finishes={data.finishes}
              viewMode={viewMode}
              doorArcs={layers.doorArcs}
              selectedOpeningId={selectedOpeningId}
              onSelectOpening={handleSelectOpening}
              isInteractingRef={isInteractingRef}
            />

            {/* 7. Memoized Room Labels */}
            {layers.roomLabels && (
              <StaticRoomLabelsLayer
                rooms={data.rooms}
                hoveredRoomId={hoveredRoomId}
                selectedRoomId={selectedRoomId}
              />
            )}

            {/* 8. Memoized LOD Dimensions */}
            {layers.dimensions && (
              <StaticDimensionsLayer dimensions={data.dimensions} lodTier={lodTier} />
            )}

            {/* 9-11. Ruler 2.0 Smart Guides, Pinned Measurements & Snap Indicator */}
            <RulerOverlayLayer
              rulerActive={rulerActive}
              rulerAnchor={rulerAnchor}
              rulerPreview={rulerPreview}
              measurements={measurements}
              smartGuides={smartGuides}
              activeSnap={activeSnap}
              invScale={invScale}
              onRemoveMeasurement={removeMeasurement}
            />
          </g>
        </svg>

        {/* Architectural North Compass (top-right corner) */}
        <div className="pointer-events-none absolute top-4 right-4 flex flex-col items-center gap-1 rounded-lg border border-[#DFDBD0] bg-[#FCFBF8]/90 px-2.5 py-2 shadow-xs backdrop-blur-xs">
          <svg
            width="30"
            height="30"
            viewBox="-20 -20 40 40"
            style={{ transform: `rotate(${data.meta.northAngleDeg}deg)` }}
          >
            <circle cx="0" cy="0" r="15" fill="none" stroke="#C7C2B6" strokeWidth="1" />
            <polygon points="0,-13 4.2,2 0,-1 -4.2,2" fill="#27272A" />
            <polygon points="0,13 4.2,-2 0,1 -4.2,-2" fill="#D6D3CB" stroke="#78716C" strokeWidth="0.6" />
          </svg>
          <span className="font-mono-num text-[10px] font-medium tracking-wider text-[#57534E]">С (N)</span>
        </div>

        {/* Dynamic Metric Scale Bar (bottom-left) */}
        <div className="pointer-events-none absolute bottom-4 left-4 hidden sm:flex flex-col gap-1 rounded-lg border border-[#DFDBD0] bg-[#FCFBF8]/90 px-3 py-2 shadow-xs backdrop-blur-xs">
          <div className="flex items-center justify-between text-[10px] font-medium text-[#57534E] font-mono-num">
            <span>0</span>
            <span ref={scaleBarMidRef}>{initBarCm / 2}</span>
            <span ref={scaleBarMaxRef}>{initBarCm} см</span>
          </div>
          <div
            ref={scaleBarTrackRef}
            className="h-1.5 border border-[#27272A] flex overflow-hidden"
            style={{ width: `${Math.round(initBarCm * uiScale)}px` }}
          >
            <div className="w-1/2 h-full bg-[#27272A]" />
            <div className="w-1/2 h-full bg-[#FAF8F3]" />
          </div>
        </div>
      </div>
    );
  },
);
