import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { FloorplanCanvas, type FloorplanCanvasHandle } from './components/FloorplanCanvas';
import { InspectorPanel } from './components/InspectorPanel';
import { Sidebar } from './components/Sidebar';
import type { Floorplan3DViewHandle } from './components/three/Floorplan3DView';
import { WebGLErrorBoundary } from './components/three/WebGLErrorBoundary';
import { ViewportToolbar } from './components/ViewportToolbar';
import { apartmentData } from './data';
import { useFloorplanStore } from './store/useFloorplanStore';
import type { Room } from './types/floorplan';
import { exportFloorplanAsPng, exportFloorplanAsSvg } from './utils/exportPlan';
import { computePolygonBounds } from './utils/geometry';

const Floorplan3DView = lazy(() => import('./components/three/Floorplan3DView'));

export function App() {
  const canvasRef = useRef<FloorplanCanvasHandle | null>(null);
  const view3dRef = useRef<Floorplan3DViewHandle | null>(null);
  const [scaleDisplay, setScaleDisplay] = useState(0.68);

  const viewMode = useFloorplanStore((s) => s.viewMode);
  const selectedEntity = useFloorplanStore((s) => s.selectedEntity);
  const setSelectedEntity = useFloorplanStore((s) => s.setSelectedEntity);
  const toggleRuler = useFloorplanStore((s) => s.toggleRuler);
  const toggleSidebar = useFloorplanStore((s) => s.toggleSidebar);

  // Global keyboard shortcuts (1/2/3 = modes, M = ruler, G = grid, F = fit, [ = sidebar)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === '1') {
        useFloorplanStore.getState().setViewMode('2d-plan');
      } else if (key === '2') {
        useFloorplanStore.getState().setViewMode('furniture');
      } else if (key === '3') {
        useFloorplanStore.getState().setViewMode('3d');
      } else if (key === 'm') {
        toggleRuler();
      } else if (key === 'g') {
        const cur = useFloorplanStore.getState().layers.grid;
        useFloorplanStore.getState().setLayers({ grid: !cur });
      } else if (key === 'f') {
        if (useFloorplanStore.getState().viewMode === '3d') {
          view3dRef.current?.resetView();
        } else {
          canvasRef.current?.fitToView();
        }
      } else if (key === '[') {
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleRuler, toggleSidebar]);

  const handleSelectRoom = useCallback(
    (room: Room) => {
      setSelectedEntity({ kind: 'room', id: room.id });
    },
    [setSelectedEntity],
  );

  const handleFocusRoom = useCallback((room: Room) => {
    if (useFloorplanStore.getState().viewMode === '3d') {
      view3dRef.current?.focusRoom(room);
    } else {
      canvasRef.current?.focusBounds(computePolygonBounds(room.polygon));
    }
  }, []);

  const handleExportSvg = useCallback(() => {
    const svg = canvasRef.current?.getSvgElement();
    if (svg) {
      void exportFloorplanAsSvg(svg, apartmentData);
    } else {
      // If clicked while in 3D mode, switch to 2D furniture mode briefly or export 3D PNG
      view3dRef.current?.exportScreenshotPng();
    }
  }, []);

  const handleExportPng = useCallback(() => {
    if (useFloorplanStore.getState().viewMode === '3d') {
      view3dRef.current?.exportScreenshotPng();
      return;
    }
    const svg = canvasRef.current?.getSvgElement();
    if (svg) void exportFloorplanAsPng(svg, apartmentData);
  }, []);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F6F4EE]">
      <Sidebar
        data={apartmentData}
        onExportSvg={handleExportSvg}
        onExportPng={handleExportPng}
        onSelectRoom={handleSelectRoom}
      />

      <main className="relative flex-1 h-full overflow-hidden">
        {viewMode === '3d' ? (
          <WebGLErrorBoundary
            onFallbackTo2D={() => useFloorplanStore.getState().setViewMode('2d-plan')}
          >
            <Suspense
              fallback={
                <div className="flex h-full w-full items-center justify-center bg-[#EFECE4] text-sm font-medium text-[#57534E]">
                  Загрузка 3D-модели квартиры...
                </div>
              }
            >
              <Floorplan3DView ref={view3dRef} data={apartmentData} />
            </Suspense>
          </WebGLErrorBoundary>
        ) : (
          <FloorplanCanvas
            ref={canvasRef}
            data={apartmentData}
            onScaleDisplayChange={setScaleDisplay}
          />
        )}

        <InspectorPanel
          data={apartmentData}
          selected={selectedEntity}
          onClose={() => setSelectedEntity(null)}
          onFocusRoom={handleFocusRoom}
          onSelectOpening={(id) => setSelectedEntity({ kind: 'opening', id })}
        />

        {viewMode !== '3d' && (
          <ViewportToolbar
            scale={scaleDisplay}
            onZoomIn={() => canvasRef.current?.zoomIn()}
            onZoomOut={() => canvasRef.current?.zoomOut()}
            onFitToView={() => canvasRef.current?.fitToView()}
          />
        )}
      </main>
    </div>
  );
}

export default App;
