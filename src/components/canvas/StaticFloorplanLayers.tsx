import React from 'react';
import type {
  DimensionAnnotation,
  FinishSpec,
  Opening,
  Room,
  Shaft,
  ViewMode,
  WallSegment,
} from '../../types/floorplan';
import { distanceCm, formatCm, polygonToSvgPoints } from '../../utils/geometry';

export type LodTier = 'low' | 'mid' | 'high';

const ROOM_FILLS: Record<string, string> = {
  hallway: '#EFECE5',
  'living-kitchen': '#FAF8F3',
  bedroom: '#F8F5EE',
  bathroom: '#EDF2F4',
  balcony: '#F2F0EA',
};

const ROOM_FILLS_HOVER: Record<string, string> = {
  hallway: '#E7E1D4',
  'living-kitchen': '#F3ECE0',
  bedroom: '#EFE8D8',
  bathroom: '#DFEAEE',
  balcony: '#E8E4DA',
};

export function getLodTier(scale: number): LodTier {
  if (scale < 0.52) return 'low';
  if (scale >= 1.15) return 'high';
  return 'mid';
}

/* -------------------------------------------------------------------------- */
/* Memoized Static Floorplan Layers (Zero re-render during Pan/Zoom!)         */
/* -------------------------------------------------------------------------- */

export interface RoomsLayerProps {
  rooms: Room[];
  viewMode: ViewMode;
  hoveredRoomId: string | null;
  selectedRoomId: string | null;
  onHoverRoom: (id: string | null) => void;
  onSelectRoom: (id: string) => void;
  isInteractingRef: React.MutableRefObject<boolean>;
}

export const StaticRoomsLayer = React.memo(function StaticRoomsLayer({
  rooms,
  viewMode,
  hoveredRoomId,
  selectedRoomId,
  onHoverRoom,
  onSelectRoom,
  isInteractingRef,
}: RoomsLayerProps) {
  const showFinishes = viewMode === 'furniture';

  const getRoomFill = (room: Room, active: boolean) => {
    if (showFinishes) {
      if (room.floorMaterial === 'parquet') return 'url(#finish-oak-parquet)';
      if (room.floorMaterial === 'tile-hallway') return 'url(#finish-oak-parquet)';
      if (room.floorMaterial === 'tile-bathroom') return 'url(#finish-tile-bath)';
      if (room.category === 'balcony') return 'url(#balcony-runnen-acacia)';
    }
    if (room.category === 'balcony' && !active) return 'url(#balcony-grid)';
    return active
      ? ROOM_FILLS_HOVER[room.category] ?? '#EFECE4'
      : ROOM_FILLS[room.category] ?? '#FAF8F3';
  };

  return (
    <g>
      {rooms.map((room) => {
        const isSelected = selectedRoomId === room.id;
        const isHovered = hoveredRoomId === room.id;
        const active = isSelected || isHovered;
        const fill = getRoomFill(room, active);

        return (
          <g
            key={room.id}
            onPointerEnter={() => {
              if (!isInteractingRef.current) onHoverRoom(room.id);
            }}
            onPointerLeave={() => {
              if (!isInteractingRef.current) onHoverRoom(null);
            }}
            onClick={(e) => {
              if (isInteractingRef.current) return;
              e.stopPropagation();
              onSelectRoom(room.id);
            }}
          >
            <polygon
              points={polygonToSvgPoints(room.polygon)}
              fill={fill}
              stroke={isSelected ? '#B45309' : isHovered ? '#D97706' : 'none'}
              strokeWidth={isSelected ? 2.2 : isHovered ? 1.4 : 0}
            />
            {/* Exact hallway Eterea Avorio 61x61 tile zone (split from oak parquet passage) */}
            {showFinishes && room.tilePolygon && (
              <>
                <polygon
                  points={polygonToSvgPoints(room.tilePolygon)}
                  fill="url(#finish-tile-hall)"
                  className="pointer-events-none"
                />
                {/* Subtle aluminum threshold strip along parquet/tile seam (y = 655.1 cm) */}
                <line
                  x1={554.5}
                  y1={655.1}
                  x2={664.5}
                  y2={655.1}
                  stroke="#A89F91"
                  strokeWidth={1.2}
                  className="pointer-events-none"
                />
              </>
            )}
            {/* Clearly visible hover & selection highlight over textured floors */}
            {showFinishes && active && (
              <polygon
                points={polygonToSvgPoints(room.polygon)}
                fill={isSelected ? '#B45309' : '#1C1917'}
                fillOpacity={isSelected ? 0.15 : 0.09}
                stroke={isSelected ? '#B45309' : '#D97706'}
                strokeWidth={isSelected ? 3.2 : 2.4}
                className="pointer-events-none"
              />
            )}
            {room.category === 'balcony' && !showFinishes && (
              <polygon
                points={polygonToSvgPoints(room.polygon)}
                fill={ROOM_FILLS.balcony}
                fillOpacity={0.4}
                className="pointer-events-none"
              />
            )}
          </g>
        );
      })}
    </g>
  );
});

export interface ShaftsAndNicheLayerProps {
  rooms: Room[];
  shafts: Shaft[];
}

export const StaticShaftsLayer = React.memo(function StaticShaftsLayer({
  rooms,
  shafts,
}: ShaftsAndNicheLayerProps) {
  return (
    <g className="pointer-events-none">
      {rooms.map((room) =>
        room.features?.map((feat) => (
          <g key={feat.id}>
            <polygon
              points={polygonToSvgPoints(feat.polygon)}
              fill="url(#niche-tint)"
              stroke="#B45309"
              strokeWidth={0.9}
              strokeDasharray="5 4"
              opacity={0.75}
            />
            <text
              x={feat.labelPoint.x}
              y={feat.labelPoint.y + 3}
              textAnchor="middle"
              fontSize={9}
              fontWeight={500}
              fill="#92400E"
              opacity={0.9}
            >
              Ниша кухни
            </text>
          </g>
        )),
      )}

      {shafts.map((shaft) => (
        <g key={shaft.id}>
          <polygon
            points={polygonToSvgPoints(shaft.polygon)}
            fill="url(#shaft-hatch)"
            stroke="#57534E"
            strokeWidth={0.9}
          />
          {shaft.type === 'riser' && shaft.polygon.length === 4 && (
            <>
              <line
                x1={shaft.polygon[0].x}
                y1={shaft.polygon[0].y}
                x2={shaft.polygon[2].x}
                y2={shaft.polygon[2].y}
                stroke="#78716C"
                strokeWidth={0.65}
              />
              <line
                x1={shaft.polygon[1].x}
                y1={shaft.polygon[1].y}
                x2={shaft.polygon[3].x}
                y2={shaft.polygon[3].y}
                stroke="#78716C"
                strokeWidth={0.65}
              />
            </>
          )}
        </g>
      ))}
    </g>
  );
});

export interface WallsLayerProps {
  walls: WallSegment[];
  showThicknessBadges: boolean;
}

export const StaticWallsLayer = React.memo(function StaticWallsLayer({
  walls,
  showThicknessBadges,
}: WallsLayerProps) {
  const getStyle = (role: WallSegment['role']) => {
    switch (role) {
      case 'exterior':
        return { fill: '#27272A', stroke: '#18181B', strokeWidth: 0.9 };
      case 'load-bearing':
        return { fill: '#303036', stroke: '#18181B', strokeWidth: 0.85 };
      case 'partition':
        return { fill: '#57534E', stroke: '#292524', strokeWidth: 0.75 };
      case 'shaft-wall':
        return { fill: '#6B6660', stroke: '#292524', strokeWidth: 0.7 };
      case 'balcony-wall':
        return { fill: '#3F4349', stroke: '#18181B', strokeWidth: 0.85 };
      case 'balcony-railing':
        return { fill: '#78716C', stroke: '#44403C', strokeWidth: 0.7 };
    }
  };

  return (
    <g className="pointer-events-none">
      {walls.map((wall) => {
        const st = getStyle(wall.role);
        const segLen = distanceCm(wall.start, wall.end);
        const mx = (wall.start.x + wall.end.x) / 2;
        const my = (wall.start.y + wall.end.y) / 2;
        const isVert = Math.abs(wall.end.y - wall.start.y) > Math.abs(wall.end.x - wall.start.x);
        const canShowBadge =
          showThicknessBadges &&
          wall.role !== 'balcony-railing' &&
          wall.role !== 'balcony-wall' &&
          wall.role !== 'shaft-wall' &&
          segLen >= 130;

        return (
          <g key={wall.id}>
            <polygon
              points={polygonToSvgPoints(wall.polygon)}
              fill={st.fill}
              stroke={st.stroke}
              strokeWidth={st.strokeWidth}
              strokeLinejoin="miter"
            />
            {canShowBadge && (
              <g transform={`translate(${mx}, ${my})${isVert ? ' rotate(-90)' : ''}`}>
                <text
                  x={0}
                  y={3}
                  textAnchor="middle"
                  fontSize={7.5}
                  fontWeight={500}
                  fill="#F5F5F4"
                  opacity={0.85}
                  className="font-mono-num select-none"
                >
                  {formatCm(wall.thicknessCm)} см
                </text>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
});

export interface OpeningsLayerProps {
  openings: Opening[];
  finishes: FinishSpec;
  viewMode: ViewMode;
  doorArcs: boolean;
  selectedOpeningId: string | null;
  onSelectOpening: (id: string) => void;
  isInteractingRef: React.MutableRefObject<boolean>;
}

export const StaticOpeningsLayer = React.memo(function StaticOpeningsLayer({
  openings,
  finishes,
  viewMode,
  doorArcs,
  selectedOpeningId,
  onSelectOpening,
  isInteractingRef,
}: OpeningsLayerProps) {
  return (
    <g>
      {openings.map((op) => {
        const isWindow = op.type === 'window';
        const isBalconyDoor = op.type === 'balcony-door';
        const isVertical = Math.abs(op.start.x - op.end.x) < 1;
        const isSelected = selectedOpeningId === op.id;

        const xs = op.cutoutPolygon.map((p) => p.x);
        const ys = op.cutoutPolygon.map((p) => p.y);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        const w = maxX - minX;
        const h = maxY - minY;

        return (
          <g
            key={op.id}
            data-opening={op.id}
            className="cursor-pointer"
            onClick={(e) => {
              if (isInteractingRef.current) return;
              e.stopPropagation();
              onSelectOpening(op.id);
            }}
          >
            <rect
              x={minX}
              y={minY}
              width={w}
              height={h}
              fill={isSelected ? '#FEF3C7' : '#FAF8F3'}
              stroke={isSelected ? '#B45309' : '#292524'}
              strokeWidth={isSelected ? 1.8 : 0.7}
            />

            {(isWindow || isBalconyDoor) && (
              <g className="pointer-events-none">
                <line x1={minX} y1={minY} x2={minX} y2={maxY} stroke="#57534E" strokeWidth={0.8} />
                <line x1={maxX} y1={minY} x2={maxX} y2={maxY} stroke="#57534E" strokeWidth={0.8} />
                <rect
                  x={minX + 8}
                  y={minY}
                  width={7.5}
                  height={h}
                  fill="#E0EEF4"
                  stroke="#0369A1"
                  strokeWidth={0.85}
                />
                <line
                  x1={minX + 11.75}
                  y1={minY}
                  x2={minX + 11.75}
                  y2={maxY}
                  stroke="#0284C7"
                  strokeWidth={0.75}
                />
                <rect x={minX + 8} y={minY} width={7.5} height={5} fill="#334155" />
                <rect x={minX + 8} y={maxY - 5} width={7.5} height={5} fill="#334155" />
              </g>
            )}

            {!isWindow && !isBalconyDoor && (
              <g className="pointer-events-none">
                {isVertical ? (
                  <>
                    <rect x={minX} y={minY} width={w} height={5.5} fill="#44403C" />
                    <rect x={minX} y={maxY - 5.5} width={w} height={5.5} fill="#44403C" />
                  </>
                ) : (
                  <>
                    <rect x={minX} y={minY} width={5.5} height={h} fill="#44403C" />
                    <rect x={maxX - 5.5} y={minY} width={5.5} height={h} fill="#44403C" />
                  </>
                )}
              </g>
            )}

            {doorArcs && op.swing && (
              <g className="pointer-events-none">
                <path
                  d={`M ${op.swing.closedEnd.x} ${op.swing.closedEnd.y} A ${op.swing.radiusCm} ${op.swing.radiusCm} 0 0 ${op.swing.sweepFlag} ${op.swing.openEnd.x} ${op.swing.openEnd.y}`}
                  fill="none"
                  stroke={isSelected ? '#B45309' : '#78716C'}
                  strokeWidth={0.9}
                  strokeDasharray="4 3"
                />
                <line
                  x1={op.swing.hinge.x}
                  y1={op.swing.hinge.y}
                  x2={op.swing.openEnd.x}
                  y2={op.swing.openEnd.y}
                  stroke={
                    isSelected
                      ? '#B45309'
                      : viewMode === 'furniture' && op.type === 'door-entry'
                        ? finishes.entryDoor.colorHex
                        : viewMode === 'furniture' && op.type === 'door-interior'
                          ? finishes.interiorDoor.colorHex
                          : '#292524'
                  }
                  strokeWidth={viewMode === 'furniture' ? 3.2 : 2.4}
                  strokeLinecap="round"
                />
                <circle
                  cx={op.swing.hinge.x}
                  cy={op.swing.hinge.y}
                  r={2.1}
                  fill={isSelected ? '#B45309' : '#292524'}
                />
              </g>
            )}

            {doorArcs && op.casement && (
              <g className="pointer-events-none" opacity={0.7}>
                <path
                  d={`M ${op.casement.closedEnd.x} ${op.casement.closedEnd.y} A ${op.casement.radiusCm} ${op.casement.radiusCm} 0 0 ${op.casement.sweepFlag} ${op.casement.openEnd.x} ${op.casement.openEnd.y}`}
                  fill="none"
                  stroke="#0284C7"
                  strokeWidth={0.7}
                  strokeDasharray="3 3"
                />
                <line
                  x1={op.casement.hinge.x}
                  y1={op.casement.hinge.y}
                  x2={op.casement.openEnd.x}
                  y2={op.casement.openEnd.y}
                  stroke="#0369A1"
                  strokeWidth={1.3}
                />
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
});

export interface RoomLabelsLayerProps {
  rooms: Room[];
  hoveredRoomId: string | null;
  selectedRoomId: string | null;
}

export const StaticRoomLabelsLayer = React.memo(function StaticRoomLabelsLayer({
  rooms,
  hoveredRoomId,
  selectedRoomId,
}: RoomLabelsLayerProps) {
  return (
    <g className="pointer-events-none select-none">
      {rooms.map((room) => {
        const active = hoveredRoomId === room.id || selectedRoomId === room.id;
        return (
          <g key={`lbl-${room.id}`} transform={`translate(${room.labelPoint.x}, ${room.labelPoint.y})`}>
            <rect
              x={-24}
              y={-28}
              width={48}
              height={14}
              rx={3}
              fill={active ? '#27272A' : '#EDEAE2'}
              stroke={active ? '#27272A' : '#C9C4B8'}
              strokeWidth={0.7}
            />
            <text
              x={0}
              y={-18}
              textAnchor="middle"
              fontSize={8.5}
              fontWeight={600}
              fill={active ? '#FAF8F3' : '#57534E'}
              className="font-mono-num"
            >
              {room.code}
            </text>
            <text
              x={0}
              y={-1}
              textAnchor="middle"
              fontSize={12.5}
              fontWeight={600}
              fill="#1C1917"
              stroke="#FAF8F3"
              strokeWidth={3.5}
              paintOrder="stroke"
            >
              {room.name}
            </text>
            <text
              x={0}
              y={14}
              textAnchor="middle"
              fontSize={11}
              fontWeight={500}
              fill="#57534E"
              stroke="#FAF8F3"
              strokeWidth={3}
              paintOrder="stroke"
              className="font-mono-num"
            >
              {room.areaM2.toFixed(1)} м²
            </text>
            <text
              x={0}
              y={25}
              textAnchor="middle"
              fontSize={8.5}
              fill="#78716C"
              stroke="#FAF8F3"
              strokeWidth={2.5}
              paintOrder="stroke"
              className="font-mono-num"
            >
              h {room.ceilingHeightCm} см
            </text>
          </g>
        );
      })}
    </g>
  );
});

export interface DimensionsLayerProps {
  dimensions: DimensionAnnotation[];
  lodTier: LodTier;
}

export const StaticDimensionsLayer = React.memo(function StaticDimensionsLayer({
  dimensions,
  lodTier,
}: DimensionsLayerProps) {
  return (
    <g className="pointer-events-none select-none">
      {dimensions.map((dim) => {
        // LOD: Hide fine opening dimensions when zoomed far out to avoid clutter
        if (lodTier === 'low' && dim.scope === 'opening') return null;

        const dx = dim.end.x - dim.start.x;
        const dy = dim.end.y - dim.start.y;
        const len = Math.hypot(dx, dy);
        if (len < 1) return null;

        const nx = -dy / len;
        const ny = dx / len;
        const off = dim.offsetCm;

        const p1 = { x: dim.start.x + nx * off, y: dim.start.y + ny * off };
        const p2 = { x: dim.end.x + nx * off, y: dim.end.y + ny * off };
        const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };

        const isVertical = Math.abs(dy) > Math.abs(dx);
        const isOpening = dim.scope === 'opening';
        const isNiche = dim.scope === 'niche';
        const strokeColor = isOpening ? '#0369A1' : isNiche ? '#92400E' : '#57534E';

        const extOver = Math.sign(off) * 4;
        const extGap = Math.sign(off) * 2;
        const e1a = { x: dim.start.x + nx * extGap, y: dim.start.y + ny * extGap };
        const e1b = { x: p1.x + nx * extOver, y: p1.y + ny * extOver };
        const e2a = { x: dim.end.x + nx * extGap, y: dim.end.y + ny * extGap };
        const e2b = { x: p2.x + nx * extOver, y: p2.y + ny * extOver };

        const ux = dx / len;
        const uy = dy / len;
        const tick = 3.2;
        const tx = (ux + nx) * tick;
        const ty = (uy + ny) * tick;

        const textLabel = dim.label ?? formatCm(dim.valueCm);

        return (
          <g key={dim.id}>
            <line x1={e1a.x} y1={e1a.y} x2={e1b.x} y2={e1b.y} stroke={strokeColor} strokeWidth={0.55} opacity={0.55} />
            <line x1={e2a.x} y1={e2a.y} x2={e2b.x} y2={e2b.y} stroke={strokeColor} strokeWidth={0.55} opacity={0.55} />
            <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={strokeColor} strokeWidth={0.75} opacity={0.85} />
            <line x1={p1.x - tx} y1={p1.y - ty} x2={p1.x + tx} y2={p1.y + ty} stroke={strokeColor} strokeWidth={1.15} />
            <line x1={p2.x - tx} y1={p2.y - ty} x2={p2.x + tx} y2={p2.y + ty} stroke={strokeColor} strokeWidth={1.15} />
            <g transform={`translate(${mid.x}, ${mid.y})${isVertical ? ' rotate(-90)' : ''}`}>
              <text
                x={0}
                y={-3.5}
                textAnchor="middle"
                fontSize={isOpening ? 9.5 : 10.5}
                fontWeight={500}
                className="font-mono-num"
                fill={strokeColor}
                stroke="#F6F4EE"
                strokeWidth={3.5}
                paintOrder="stroke"
              >
                {textLabel}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
});
