import { Hand, Maximize2, Minus, PanelLeftOpen, Plus, Ruler, Trash2 } from 'lucide-react';
import { useFloorplanStore } from '../store/useFloorplanStore';

interface ViewportToolbarProps {
  scale: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitToView: () => void;
}

export function ViewportToolbar({
  scale,
  onZoomIn,
  onZoomOut,
  onFitToView,
}: ViewportToolbarProps) {
  const rulerActive = useFloorplanStore((s) => s.rulerActive);
  const setRulerActive = useFloorplanStore((s) => s.setRulerActive);
  const measurementsCount = useFloorplanStore((s) => s.measurements.length);
  const clearMeasurements = useFloorplanStore((s) => s.clearMeasurements);
  const sidebarOpen = useFloorplanStore((s) => s.sidebarOpen);
  const setSidebarOpen = useFloorplanStore((s) => s.setSidebarOpen);

  const zoomPercent = Math.round(scale * 100);

  return (
    <>
      {/* Floating button to re-open sidebar when collapsed */}
      {!sidebarOpen && (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="absolute top-4 left-4 z-20 inline-flex items-center gap-1.5 rounded-lg border border-[#DFDBD0] bg-[#FCFBF8]/95 px-3 py-2 text-xs font-medium text-[#1C1917] shadow-sm backdrop-blur-xs hover:bg-[#F3EFE6] transition-colors cursor-pointer"
          title="Открыть панель ([)"
        >
          <PanelLeftOpen className="w-4 h-4 text-[#57534E]" />
          Панель
        </button>
      )}

      {/* Bottom floating HUD */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 flex items-center justify-center px-4">
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[#DFDBD0] bg-[#FCFBF8]/95 px-2.5 py-1.5 shadow-sm backdrop-blur-xs">
          {/* Tool switcher: Pan vs Ruler */}
          <div className="flex items-center rounded-lg bg-[#F0EDE5] p-0.5">
            <button
              type="button"
              onClick={() => setRulerActive(false)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                !rulerActive
                  ? 'bg-[#FCFBF8] text-[#1C1917] shadow-2xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
              title="Режим перемещения (Pan)"
            >
              <Hand className="w-3.5 h-3.5" />
              Обзор
            </button>
            <button
              type="button"
              onClick={() => setRulerActive(true)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                rulerActive
                  ? 'bg-[#B45309] text-white shadow-2xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
              title="Инструмент «Рулетка» (M)"
            >
              <Ruler className="w-3.5 h-3.5" />
              Рулетка
            </button>
          </div>

          {measurementsCount > 0 && (
            <button
              type="button"
              onClick={clearMeasurements}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-[#DC2626] hover:bg-[#FEE2E2] transition-colors cursor-pointer"
              title="Удалить все замеры рулетки"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="font-mono-num">{measurementsCount}</span>
            </button>
          )}

          <div className="h-5 w-px bg-[#E5E1D7] mx-0.5" />

          {/* Zoom controls */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onZoomOut}
              className="p-1.5 rounded-md text-[#44403C] hover:bg-[#EFECE4] transition-colors cursor-pointer"
              title="Уменьшить"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono-num text-xs font-medium text-[#292524] min-w-[46px] text-center">
              {zoomPercent}%
            </span>
            <button
              type="button"
              onClick={onZoomIn}
              className="p-1.5 rounded-md text-[#44403C] hover:bg-[#EFECE4] transition-colors cursor-pointer"
              title="Увеличить"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onFitToView}
              className="ml-0.5 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-[#44403C] hover:bg-[#EFECE4] transition-colors cursor-pointer"
              title="Вписать в экран (F)"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Вписать</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
