import { Archive, Armchair, Bath, BookOpen, Disc3, DoorOpen, Focus, Frame, Gamepad2, Lamp, Leaf, Sparkles, Speaker, Square, Thermometer, Tv, X } from 'lucide-react';
import { useFloorplanStore } from '../store/useFloorplanStore';
import type { FloorplanData, Opening, Room, SelectedEntity } from '../types/floorplan';
import { computeRoomMetrics, formatCm } from '../utils/geometry';

interface InspectorPanelProps {
  data: FloorplanData;
  selected: SelectedEntity;
  onClose: () => void;
  onFocusRoom: (room: Room) => void;
  onSelectOpening: (openingId: string) => void;
}

const OPENING_TYPE_LABELS: Record<Opening['type'], string> = {
  window: 'Окно',
  'balcony-door': 'Балконная дверь',
  'door-entry': 'Входная дверь',
  'door-interior': 'Межкомнатная дверь',
};

export function InspectorPanel({
  data,
  selected,
  onClose,
  onFocusRoom,
  onSelectOpening,
}: InspectorPanelProps) {
  const viewMode = useFloorplanStore((s) => s.viewMode);
  if (!selected) return null;

  // In 3D mode, shift Inspector down slightly so it never overlaps the top 3D HUD bar
  const panelPosClass =
    viewMode === '3d'
      ? 'pointer-events-auto absolute top-16 right-4 z-20 w-72 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-8.5rem)] overflow-y-auto rounded-xl border border-[#DFDBD0] bg-[#FCFBF8]/96 shadow-md backdrop-blur-xs'
      : 'pointer-events-auto absolute top-4 right-18 z-20 w-72 max-w-[calc(100vw-5.5rem)] max-h-[calc(100vh-6.5rem)] overflow-y-auto rounded-xl border border-[#DFDBD0] bg-[#FCFBF8]/96 shadow-md backdrop-blur-xs';

  const getFloorMaterialLabel = (mat?: Room['floorMaterial']) => {
    switch (mat) {
      case 'parquet':
        return data.finishes.parquet.name;
      case 'tile-hallway':
        return data.finishes.hallwayTile.name;
      case 'tile-bathroom':
        return data.finishes.bathroomFloorTile.name;
      case 'outdoor-slab':
        return 'IKEA RUNNEN 605.184.86 (Акация, 30×30 см)';
      default:
        return '-';
    }
  };

  if (selected.kind === 'room') {
    const room = data.rooms.find((r) => r.id === selected.id);
    if (!room) return null;
    const metrics = computeRoomMetrics(room, data.openings);

    return (
      <div className={panelPosClass}>
        <div className="flex items-start justify-between gap-2 border-b border-[#EAE6DC] bg-[#F8F6F0] px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="rounded bg-[#27272A] px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[#FAF8F3]">
                {room.code}
              </span>
              <h3 className="truncate text-xs font-semibold text-[#1C1917]">{room.name}</h3>
            </div>
            <p className="mt-0.5 text-[10px] text-[#78716C] font-mono-num">{room.dimensionsSummary}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#78716C] hover:bg-[#EAE6DC] hover:text-[#1C1917] cursor-pointer"
            title="Закрыть (Esc)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-3.5 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-[#EAE6DC] bg-[#F8F6F0]/70 p-2">
              <div className="text-[10px] text-[#78716C]">Площадь пола</div>
              <div className="font-mono-num text-sm font-semibold text-[#1C1917]">
                {room.areaM2.toFixed(1)} м²
              </div>
              <div className="font-mono-num text-[10px] text-[#78716C]">
                расчёт {room.computedAreaM2.toFixed(2)} м²
              </div>
            </div>
            <div className="rounded-lg border border-[#EAE6DC] bg-[#F8F6F0]/70 p-2">
              <div className="text-[10px] text-[#78716C]">Высота потолка</div>
              <div className="font-mono-num text-sm font-semibold text-[#1C1917]">
                {room.ceilingHeightCm} см
              </div>
              <div className="text-[10px] text-[#78716C] truncate" title={getFloorMaterialLabel(room.floorMaterial)}>
                {getFloorMaterialLabel(room.floorMaterial)}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[#EAE6DC] bg-[#FCFBF8] p-2.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
              <Square className="w-3 h-3" />
              Расчёт для отделки
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#57534E]">Периметр (плинтус)</span>
              <span className="font-mono-num font-semibold text-[#1C1917]">
                {metrics.perimeterM.toFixed(2)} м
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#57534E]">Стены (брутто)</span>
              <span className="font-mono-num text-[#44403C]">
                {metrics.grossWallAreaM2.toFixed(1)} м²
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#57534E]">Стены за вычетом проёмов</span>
              <span className="font-mono-num font-semibold text-[#B45309]">
                {metrics.netWallAreaM2.toFixed(1)} м²
              </span>
            </div>
          </div>

          {metrics.connectedOpenings.length > 0 && (
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#78716C] mb-1">
                Проёмы ({metrics.connectedOpenings.length})
              </div>
              <div className="space-y-1">
                {metrics.connectedOpenings.map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => onSelectOpening(op.id)}
                    className="w-full flex items-center justify-between rounded border border-[#EAE6DC] bg-[#F8F6F0]/60 px-2 py-1 text-left hover:bg-[#EFECE4] transition-colors cursor-pointer"
                  >
                    <span className="truncate text-[11px] text-[#292524]">{op.label}</span>
                    <span className="font-mono-num text-[10px] text-[#57534E] shrink-0 ml-2">
                      {formatCm(op.widthCm)}×{op.heightCm}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => onFocusRoom(room)}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D6D3CB] bg-[#F6F4EE] py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#EAE6DC] transition-colors cursor-pointer"
          >
            <Focus className="w-3.5 h-3.5" />
            Приблизить помещение
          </button>
        </div>
      </div>
    );
  }

  if (selected.kind === 'fixture') {
    const fix = data.fixtures.find((f) => f.id === selected.id);
    if (!fix) return null;

    return (
      <div className={panelPosClass}>
        <div className="flex items-start justify-between gap-2 border-b border-[#EAE6DC] bg-[#F8F6F0] px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {fix.kind === 'radiator' ? (
                <Thermometer className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
              ) : (
                <Bath className="w-3.5 h-3.5 text-[#0369A1] shrink-0" />
              )}
              <h3 className="truncate text-xs font-semibold text-[#1C1917]">{fix.name}</h3>
            </div>
            <p className="mt-0.5 text-[10px] text-[#57534E] font-medium">{fix.model}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#78716C] hover:bg-[#EAE6DC] hover:text-[#1C1917] cursor-pointer"
            title="Закрыть (Esc)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[#57534E]">Габариты в плане</span>
            <span className="font-mono-num font-semibold text-[#1C1917]">
              {formatCm(fix.widthCm)} × {formatCm(fix.depthCm)} см
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#57534E]">Высота (для 3D)</span>
            <span className="font-mono-num font-medium text-[#1C1917]">{fix.heightCm} см</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#57534E]">Отметка установки</span>
            <span className="font-mono-num font-medium text-[#1C1917]">{fix.elevationCm} см</span>
          </div>
          {fix.notes && (
            <p className="pt-2 border-t border-[#EAE6DC] text-[11px] leading-snug text-[#57534E]">
              {fix.notes}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (selected.kind === 'furniture') {
    const item = data.furniture.find((f) => f.id === selected.id);
    if (!item) return null;
    const room = data.rooms.find((r) => r.id === item.roomId);
    const isWardrobe =
      item.kind === 'wardrobe' ||
      item.kind === 'media-wall' ||
      item.kind === 'laundry-cabinet' ||
      item.kind === 'console-shelf' ||
      item.kind === 'entry-mat';
    const isTv = item.kind === 'tv';
    const isHoriz = item.frontSide === 'south' || item.frontSide === 'north';
    const facadeW = item.kind === 'wardrobe' ? (isHoriz ? item.widthCm : item.depthCm) : item.widthCm;
    const depth = item.kind === 'wardrobe' ? (isHoriz ? item.depthCm : item.widthCm) : item.depthCm;

    return (
      <div className={panelPosClass}>
        <div className="flex items-start justify-between gap-2 border-b border-[#EAE6DC] bg-[#F8F6F0] px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {isWardrobe ? (
                <Archive className="w-3.5 h-3.5 text-[#92400E] shrink-0" />
              ) : isTv ? (
                <Tv className="w-3.5 h-3.5 text-[#1E293B] shrink-0" />
              ) : item.kind === 'turntable' || item.kind === 'vinyl-rack' ? (
                <Disc3 className="w-3.5 h-3.5 text-[#1E293B] shrink-0" />
              ) : item.kind === 'plant' ? (
                <Leaf className="w-3.5 h-3.5 text-[#2E6B24] shrink-0" />
              ) : item.kind === 'xbox' ? (
                <Gamepad2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
              ) : item.kind === 'speaker' || item.kind === 'soundbar' ? (
                <Speaker className="w-3.5 h-3.5 text-[#334155] shrink-0" />
              ) : item.kind === 'lamp' ? (
                <Lamp className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
              ) : item.kind === 'decor' ? (
                <BookOpen className="w-3.5 h-3.5 text-[#57534E] shrink-0" />
              ) : item.kind === 'painting' ? (
                <Frame className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
              ) : item.kind === 'mirror' ? (
                <Sparkles className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
              ) : (
                <Armchair className="w-3.5 h-3.5 text-[#92400E] shrink-0" />
              )}
              <h3 className="truncate text-xs font-semibold text-[#1C1917]">{item.name}</h3>
            </div>
            <p className="mt-0.5 text-[10px] text-[#78716C] truncate">
              {item.model ? item.model : room ? `${room.code} ${room.name}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#78716C] hover:bg-[#EAE6DC] hover:text-[#1C1917] cursor-pointer"
            title="Закрыть (Esc)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[#57534E]">Ширина × Глубина</span>
            <span className="font-mono-num font-semibold text-[#1C1917]">
              {formatCm(facadeW)} × {formatCm(depth)} см
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#57534E]">
              {item.kind === 'entry-mat'
                ? 'Толщина'
                : item.kind === 'rug'
                  ? 'Высота ворса'
                  : 'Высота (для 3D)'}
            </span>
            <span className="font-mono-num font-medium text-[#1C1917]">
              {item.kind === 'entry-mat' || item.kind === 'rug'
                ? `${Math.round(item.heightCm * 10)} мм`
                : `${item.heightCm} см`}
            </span>
          </div>
          {item.elevationCm !== undefined && (
            <div className="flex items-center justify-between">
              <span className="text-[#57534E]">
                {item.kind === 'turntable' ||
                item.kind === 'vinyl-rack' ||
                item.kind === 'plant' ||
                item.kind === 'xbox' ||
                item.kind === 'speaker' ||
                item.kind === 'lamp' ||
                item.kind === 'decor' ||
                item.kind === 'mirror' ||
                (item.kind === 'soundbar' && item.elevationCm <= 40)
                  ? 'Уровень установки'
                  : 'Высота подвеса (низ / центр)'}
              </span>
              <span className="font-mono-num font-medium text-[#1C1917]">
                {item.kind === 'lamp' || item.kind === 'decor' || item.kind === 'mirror'
                  ? `${item.elevationCm} см (на полке)`
                  : item.kind === 'turntable' ||
                      item.kind === 'vinyl-rack' ||
                      item.kind === 'plant' ||
                      item.kind === 'xbox' ||
                      item.kind === 'speaker' ||
                      (item.kind === 'soundbar' && item.elevationCm <= 40)
                    ? `${item.elevationCm} см (на тумбе)`
                    : `${item.elevationCm} / ${formatCm(item.elevationCm + item.heightCm / 2)} см`}
              </span>
            </div>
          )}
          {item.seatHeightCm !== undefined && (
            <div className="flex items-center justify-between">
              <span className="text-[#57534E]">Высота сиденья</span>
              <span className="font-mono-num font-medium text-[#1C1917]">{item.seatHeightCm} см</span>
            </div>
          )}
          {item.colorName && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#57534E] shrink-0">
                {isTv ||
                item.kind === 'turntable' ||
                item.kind === 'vinyl-rack' ||
                item.kind === 'xbox' ||
                item.kind === 'speaker' ||
                item.kind === 'soundbar'
                  ? 'Корпус'
                  : item.kind === 'media-wall' ||
                      item.kind === 'laundry-cabinet' ||
                      item.kind === 'console-shelf'
                    ? 'Отделка'
                    : item.kind === 'lamp' || item.kind === 'decor' || item.kind === 'mirror'
                      ? 'Материалы'
                      : item.kind === 'painting'
                        ? 'Палитра'
                        : item.kind === 'rug'
                          ? 'Цвет'
                          : 'Обивка'}
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#292524] truncate">
                {item.colorHex && (
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                    style={{ backgroundColor: item.colorHex }}
                  />
                )}
                {item.colorName}
              </span>
            </div>
          )}
          {item.sections !== undefined && (
            <div className="flex items-center justify-between">
              <span className="text-[#57534E]">Секций</span>
              <span className="font-mono-num font-medium text-[#1C1917]">{item.sections}</span>
            </div>
          )}
          {item.notes && (
            <p className="pt-2 border-t border-[#EAE6DC] text-[11px] leading-snug text-[#57534E]">
              {item.notes}
            </p>
          )}
        </div>
      </div>
    );
  }

  // Opening inspector
  const opening = data.openings.find((o) => o.id === selected.id);
  if (!opening) return null;

  const roomNames = opening.connectsRooms.map((rid) => {
    if (rid === 'exterior') return 'Улица';
    if (rid === 'corridor') return 'Подъезд';
    const found = data.rooms.find((r) => r.id === rid);
    return found ? `${found.code} ${found.name}` : rid;
  });

  const doorNcs =
    opening.type === 'door-entry'
      ? data.finishes.entryDoor.ncsCode
      : opening.type === 'door-interior'
        ? data.finishes.interiorDoor.ncsCode
        : null;

  return (
    <div className={panelPosClass}>
      <div className="flex items-start justify-between gap-2 border-b border-[#EAE6DC] bg-[#F8F6F0] px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <DoorOpen className="w-3.5 h-3.5 text-[#0369A1] shrink-0" />
            <h3 className="truncate text-xs font-semibold text-[#1C1917]">{opening.label}</h3>
          </div>
          <p className="mt-0.5 text-[10px] text-[#78716C]">{OPENING_TYPE_LABELS[opening.type]}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-[#78716C] hover:bg-[#EAE6DC] hover:text-[#1C1917] cursor-pointer"
          title="Закрыть (Esc)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3.5 space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[#57534E]">Ширина проёма</span>
          <span className="font-mono-num font-semibold text-[#1C1917]">{formatCm(opening.widthCm)} см</span>
        </div>
        {opening.leafWidthCm !== undefined && (
          <div className="flex items-center justify-between">
            <span className="text-[#57534E]">Ширина полотна</span>
            <span className="font-mono-num font-semibold text-[#1C1917]">{formatCm(opening.leafWidthCm)} см</span>
          </div>
        )}
        <div className="flex items-center justify-between">
          <span className="text-[#57534E]">Высота проёма</span>
          <span className="font-mono-num font-medium text-[#1C1917]">{opening.heightCm} см</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#57534E]">Высота порога / подоконника</span>
          <span className="font-mono-num font-medium text-[#1C1917]">{opening.sillHeightCm} см</span>
        </div>
        {doorNcs && (
          <div className="flex items-center justify-between">
            <span className="text-[#57534E]">Отделка двери</span>
            <span className="font-mono-num text-[11px] font-medium text-[#292524]">{doorNcs}</span>
          </div>
        )}
        <div className="pt-2 border-t border-[#EAE6DC] flex items-center justify-between gap-2">
          <span className="text-[#57534E] shrink-0">Соединяет</span>
          <span className="text-[11px] font-medium text-[#292524] text-right">
            {roomNames[0]} ↔ {roomNames[1]}
          </span>
        </div>
      </div>
    </div>
  );
}
