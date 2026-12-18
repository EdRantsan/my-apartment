import React from 'react';
import {
  Armchair,
  Box,
  Compass,
  Download,
  FileImage,
  Grid3X3,
  Layers,
  Map,
  PanelLeftClose,
} from 'lucide-react';
import { useFloorplanStore } from '../store/useFloorplanStore';
import type { FloorplanData, GridStepCm, Room } from '../types/floorplan';

interface SidebarProps {
  data: FloorplanData;
  onExportSvg: () => void;
  onExportPng: () => void;
  onSelectRoom: (room: Room) => void;
}

const GRID_STEPS: GridStepCm[] = [10, 50, 100];

export const Sidebar = React.memo(function Sidebar({
  data,
  onExportSvg,
  onExportPng,
  onSelectRoom,
}: SidebarProps) {
  const viewMode = useFloorplanStore((s) => s.viewMode);
  const setViewMode = useFloorplanStore((s) => s.setViewMode);
  const sidebarOpen = useFloorplanStore((s) => s.sidebarOpen);
  const setSidebarOpen = useFloorplanStore((s) => s.setSidebarOpen);
  const layers = useFloorplanStore((s) => s.layers);
  const setLayers = useFloorplanStore((s) => s.setLayers);
  const hoveredRoomId = useFloorplanStore((s) => s.hoveredRoomId);
  const setHoveredRoomId = useFloorplanStore((s) => s.setHoveredRoomId);
  const selectedEntity = useFloorplanStore((s) => s.selectedEntity);

  if (!sidebarOpen) return null;

  const selectedRoomId = selectedEntity?.kind === 'room' ? selectedEntity.id : null;

  return (
    <>
      {/* Mobile backdrop when sidebar drawer is open on small screens */}
      <div
        className="fixed inset-0 z-20 bg-black/20 backdrop-blur-[1px] md:hidden"
        onClick={() => setSidebarOpen(false)}
      />

      <aside className="fixed inset-y-0 left-0 z-30 md:static w-80 max-w-[85vw] shrink-0 h-full flex flex-col border-r border-[#DFDBD0] bg-[#FCFBF8] text-[#1C1917] overflow-hidden shadow-lg md:shadow-none">
        {/* Header / Apartment Passport */}
        <div className="px-4 py-3.5 border-b border-[#E7E3D9] bg-[#F8F6F0]">
          <div className="flex items-start justify-between gap-2">
            <h1 className="text-sm font-semibold tracking-tight text-[#1C1917] leading-snug">
              {data.meta.address}
            </h1>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="rounded-md p-1 -mr-1 -mt-0.5 text-[#78716C] hover:bg-[#EAE6DC] hover:text-[#1C1917] transition-colors cursor-pointer shrink-0"
              title="Свернуть панель ([)"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-md border border-[#E5E1D7] bg-[#FCFBF8] p-2">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#78716C]">Квартира</div>
              <div className="font-mono-num text-xs font-semibold">{data.meta.totalIndoorAreaM2} м²</div>
            </div>
            <div className="border-l border-[#EAE6DC] pl-2">
              <div className="text-[10px] uppercase tracking-wider text-[#78716C]">Балкон</div>
              <div className="font-mono-num text-xs font-semibold">{data.meta.balconyAreaM2} м²</div>
            </div>
            <div className="border-l border-[#EAE6DC] pl-2">
              <div className="text-[10px] uppercase tracking-wider text-[#78716C]">Всего</div>
              <div className="font-mono-num text-xs font-semibold">{data.meta.totalAreaM2} м²</div>
            </div>
          </div>

          {/* Primary 3-mode switcher: 2D Plan / Мебель / 3D */}
          <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-lg bg-[#EAE6DC] p-1">
            <button
              type="button"
              onClick={() => setViewMode('2d-plan')}
              className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer ${
                viewMode === '2d-plan'
                  ? 'bg-[#FCFBF8] text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
              title="Чистый архитектурный чертёж (1)"
            >
              <Map className="w-3.5 h-3.5" />
              2D Plan
            </button>
            <button
              type="button"
              onClick={() => setViewMode('furniture')}
              className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer ${
                viewMode === 'furniture'
                  ? 'bg-[#27272A] text-[#FAF8F3] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
              title="Отделка, сантехника и мебель (2)"
            >
              <Armchair className="w-3.5 h-3.5" />
              Мебель
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer ${
                viewMode === '3d'
                  ? 'bg-[#B45309] text-[#FAF8F3] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
              title="Интерактивная 3D-модель квартиры и прогулка от 1-го лица (3)"
            >
              <Box className="w-3.5 h-3.5" />
              3D
            </button>
          </div>
        </div>

        {/* Scrollable Sections */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
          {/* 1. Layers Section */}
          <section className="rounded-lg border border-[#E5E1D7] bg-[#FCFBF8] p-3">
            <div className="flex items-center gap-1.5 mb-2.5">
              <Layers className="w-3.5 h-3.5 text-[#57534E]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#44403C]">
                Слои чертежа
              </h2>
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[#292524]">Размеры стен и проёмов (см)</span>
                <input
                  type="checkbox"
                  checked={layers.dimensions}
                  onChange={(e) => setLayers({ dimensions: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#27272A] rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[#292524]">Названия и площади комнат</span>
                <input
                  type="checkbox"
                  checked={layers.roomLabels}
                  onChange={(e) => setLayers({ roomLabels: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#27272A] rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[#292524]">Дуги открывания дверей</span>
                <input
                  type="checkbox"
                  checked={layers.doorArcs}
                  onChange={(e) => setLayers({ doorArcs: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#27272A] rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[#292524]">Вентшахты и кухонная ниша</span>
                <input
                  type="checkbox"
                  checked={layers.shaftsAndNiche}
                  onChange={(e) => setLayers({ shaftsAndNiche: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#27272A] rounded cursor-pointer"
                />
              </label>

              <div className="pt-2 border-t border-[#EAE6DC]">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5 text-[#292524]">
                    <Grid3X3 className="w-3.5 h-3.5 text-[#78716C]" />
                    Координатная сетка
                  </span>
                  <input
                    type="checkbox"
                    checked={layers.grid}
                    onChange={(e) => setLayers({ grid: e.target.checked })}
                    className="h-3.5 w-3.5 accent-[#27272A] rounded cursor-pointer"
                  />
                </label>

                {layers.grid && (
                  <div className="mt-2 grid grid-cols-3 gap-1">
                    {GRID_STEPS.map((step) => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => setLayers({ gridStepCm: step })}
                        className={`rounded border py-1 font-mono-num text-[11px] font-medium transition-colors cursor-pointer ${
                          layers.gridStepCm === step
                            ? 'border-[#27272A] bg-[#27272A] text-[#FAF8F3]'
                            : 'border-[#DFDBD0] bg-[#F8F6F0] text-[#57534E] hover:bg-[#EDE9DF]'
                        }`}
                      >
                        {step} см
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 4. Room Explication (clickable -> opens Inspector) */}
          <section className="rounded-lg border border-[#E5E1D7] bg-[#FCFBF8] p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#57534E]" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#44403C]">
                  Экспликация
                </h2>
              </div>
              <span className="text-[10px] text-[#A8A29E]">клик - детали</span>
            </div>

            <div className="divide-y divide-[#EFECE4]">
              {data.rooms.map((room) => {
                const isSelected = selectedRoomId === room.id;
                const isHovered = hoveredRoomId === room.id;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onMouseEnter={() => setHoveredRoomId(room.id)}
                    onMouseLeave={() => setHoveredRoomId(null)}
                    onClick={() => onSelectRoom(room)}
                    className={`w-full text-left py-1.5 px-1.5 -mx-1.5 rounded transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#EFE6D5]'
                        : isHovered
                          ? 'bg-[#F5F0E6]'
                          : 'hover:bg-[#F8F6F0]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className="font-mono-num text-[10px] font-semibold text-[#78716C] shrink-0">
                          {room.code}
                        </span>
                        <span className="text-xs font-medium text-[#1C1917] truncate">
                          {room.name}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-2 shrink-0 font-mono-num">
                        <span className="text-xs font-semibold text-[#1C1917]">
                          {room.areaM2.toFixed(1)} м²
                        </span>
                        <span className="text-[10px] text-[#78716C]">h {room.ceilingHeightCm}</span>
                      </div>
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#78716C] font-mono-num">
                      {room.dimensionsSummary}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 5. Export Section */}
          <section className="rounded-lg border border-[#E5E1D7] bg-[#FCFBF8] p-3">
            <div className="flex items-center gap-1.5 mb-2">
              <Download className="w-3.5 h-3.5 text-[#57534E]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#44403C]">
                {viewMode === '3d' ? 'Экспорт 3D-вида' : 'Экспорт чертежа'}
              </h2>
            </div>
            {viewMode === '3d' ? (
              <button
                type="button"
                onClick={onExportPng}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D6D3CB] bg-[#F6F4EE] py-1.5 text-xs font-medium text-[#292524] hover:bg-[#EAE6DC] transition-colors cursor-pointer"
                title="Скачать скриншот текущего 3D-вида в PNG"
              >
                <FileImage className="w-3.5 h-3.5" />
                Скриншот 3D (PNG)
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onExportSvg}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D6D3CB] bg-[#F6F4EE] py-1.5 text-xs font-medium text-[#292524] hover:bg-[#EAE6DC] transition-colors cursor-pointer"
                  title="Скачать векторный чертёж SVG"
                >
                  <Download className="w-3.5 h-3.5" />
                  SVG
                </button>
                <button
                  type="button"
                  onClick={onExportPng}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D6D3CB] bg-[#F6F4EE] py-1.5 text-xs font-medium text-[#292524] hover:bg-[#EAE6DC] transition-colors cursor-pointer"
                  title="Скачать изображение PNG высокого разрешения"
                >
                  <FileImage className="w-3.5 h-3.5" />
                  PNG
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Footer note */}
        <div className="px-4 py-2 border-t border-[#E7E3D9] bg-[#F8F6F0] flex items-center justify-between text-[10px] text-[#78716C] font-mono-num">
          <span>1 ед. = 1 см (±0.1 см)</span>
          <span>{viewMode === '3d' ? 'WebGL · 3D' : 'SVG · 2D'}</span>
        </div>
      </aside>
    </>
  );
});
