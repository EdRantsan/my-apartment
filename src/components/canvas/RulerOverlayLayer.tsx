import React from 'react';
import type { MeasurementItem, Point2D } from '../../types/floorplan';
import {
  distanceCm,
  formatCm,
  type SmartGuide,
  type SnapCandidate,
} from '../../utils/geometry';

interface RulerOverlayLayerProps {
  rulerActive: boolean;
  rulerAnchor: Point2D | null;
  rulerPreview: Point2D | null;
  measurements: MeasurementItem[];
  smartGuides: SmartGuide[];
  activeSnap: SnapCandidate | null;
  invScale: number;
  onRemoveMeasurement: (id: string) => void;
}

export const RulerOverlayLayer = React.memo(function RulerOverlayLayer({
  rulerActive,
  rulerAnchor,
  rulerPreview,
  measurements,
  smartGuides,
  activeSnap,
  invScale,
  onRemoveMeasurement,
}: RulerOverlayLayerProps) {
  const renderMeasurementLine = (start: Point2D, end: Point2D, isLive: boolean, id?: string) => {
    const dist = distanceCm(start, end);
    const dx = Math.abs(end.x - start.x);
    const dy = Math.abs(end.y - start.y);
    const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    const color = isLive ? '#D97706' : '#B45309';

    return (
      <g key={id ?? 'live-ruler'} data-export-ignore={isLive ? 'true' : undefined}>
        {dx > 2 && dy > 2 && (
          <polyline
            points={`${start.x},${start.y} ${end.x},${start.y} ${end.x},${end.y}`}
            fill="none"
            stroke={color}
            strokeWidth={0.8 * invScale}
            strokeDasharray={`${3 * invScale} ${3 * invScale}`}
            data-ruler-stroke="0.9"
            data-ruler-dash="3.5 3.5"
            opacity={0.45}
          />
        )}
        <line
          x1={start.x}
          y1={start.y}
          x2={end.x}
          y2={end.y}
          stroke={color}
          strokeWidth={2 * invScale}
          strokeDasharray={isLive ? `${6 * invScale} ${4 * invScale}` : undefined}
          data-ruler-stroke="2.2"
        />
        <circle
          cx={start.x}
          cy={start.y}
          r={3.8 * invScale}
          data-ruler-radius="4.2"
          data-ruler-stroke="2"
          fill="#FFFBEB"
          stroke={color}
          strokeWidth={1.8 * invScale}
        />
        <circle
          cx={end.x}
          cy={end.y}
          r={3.8 * invScale}
          data-ruler-radius="4.2"
          data-ruler-stroke="1.6"
          fill={color}
          stroke="#FFFBEB"
          strokeWidth={1.4 * invScale}
        />

        {dist >= 0.5 && (
          <g
            transform={`translate(${mid.x}, ${mid.y}) scale(${invScale})`}
            data-ruler-badge-pos={`${mid.x}, ${mid.y}`}
          >
            {(() => {
              const isDiag = dx > 2 && dy > 2;
              const pillW = isDiag ? 128 : 96;
              const pillH = isDiag ? 32 : 20;
              const halfW = pillW / 2;
              return (
                <>
                  <rect
                    x={-halfW}
                    y={-22}
                    width={pillW}
                    height={pillH}
                    rx={5}
                    fill="#1C1917"
                    fillOpacity={0.92}
                    stroke={color}
                    strokeWidth={1}
                    className="pointer-events-none"
                  />
                  <text
                    x={0}
                    y={-8}
                    textAnchor="middle"
                    fontSize={11.5}
                    fontWeight={600}
                    fill="#FEF3C7"
                    className="font-mono-num pointer-events-none"
                  >
                    {formatCm(dist)} см
                  </text>
                  {isDiag && (
                    <text
                      x={0}
                      y={5}
                      textAnchor="middle"
                      fontSize={9}
                      fill="#D6D3D1"
                      className="font-mono-num pointer-events-none"
                    >
                      Δx {formatCm(dx)} · Δy {formatCm(dy)}
                    </text>
                  )}
                  {!isLive && id && (
                    <g
                      data-export-ignore="true"
                      transform={`translate(${halfW}, -22)`}
                      className="cursor-pointer"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        onRemoveMeasurement(id);
                      }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <circle r={13} fill="transparent" />
                      <circle r={8.5} fill="#DC2626" stroke="#FAF8F3" strokeWidth={1.5} />
                      <text
                        x={0}
                        y={3.5}
                        textAnchor="middle"
                        fontSize={11}
                        fontWeight={700}
                        fill="#FFFFFF"
                        className="pointer-events-none select-none"
                      >
                        ×
                      </text>
                    </g>
                  )}
                </>
              );
            })()}
          </g>
        )}
      </g>
    );
  };

  return (
    <>
      {/* 9. Smart Alignment Guides (Ruler 2.0) */}
      {rulerActive && smartGuides.length > 0 && (
        <g data-export-ignore="true" className="pointer-events-none">
          {smartGuides.map((g, idx) =>
            g.orientation === 'v' ? (
              <line
                key={`sg-v-${idx}`}
                x1={g.coord}
                y1={-150}
                x2={g.coord}
                y2={1200}
                stroke="#0284C7"
                strokeWidth={1 * invScale}
                strokeDasharray={`${4 * invScale} ${3 * invScale}`}
                opacity={0.7}
              />
            ) : (
              <line
                key={`sg-h-${idx}`}
                x1={-150}
                y1={g.coord}
                x2={1050}
                y2={g.coord}
                stroke="#0284C7"
                strokeWidth={1 * invScale}
                strokeDasharray={`${4 * invScale} ${3 * invScale}`}
                opacity={0.7}
              />
            ),
          )}
        </g>
      )}

      {/* 10. Pinned Measurements & Live Ruler Line */}
      <g>
        {measurements.map((m) => renderMeasurementLine(m.start, m.end, false, m.id))}
        {rulerActive && rulerAnchor && rulerPreview && renderMeasurementLine(rulerAnchor, rulerPreview, true)}
      </g>

      {/* 11. Active Snap Indicator (Corner ■ / Midpoint ◆ / Edge ●) */}
      {rulerActive && activeSnap && (
        <g data-export-ignore="true" className="pointer-events-none">
          {activeSnap.kind === 'corner' && (
            <rect
              x={activeSnap.point.x - 5 * invScale}
              y={activeSnap.point.y - 5 * invScale}
              width={10 * invScale}
              height={10 * invScale}
              fill="rgba(217, 119, 6, 0.2)"
              stroke="#D97706"
              strokeWidth={1.8 * invScale}
            />
          )}
          {activeSnap.kind === 'midpoint' && (
            <polygon
              points={`${activeSnap.point.x},${activeSnap.point.y - 6.5 * invScale} ${activeSnap.point.x + 6.5 * invScale},${activeSnap.point.y} ${activeSnap.point.x},${activeSnap.point.y + 6.5 * invScale} ${activeSnap.point.x - 6.5 * invScale},${activeSnap.point.y}`}
              fill="rgba(2, 132, 199, 0.22)"
              stroke="#0284C7"
              strokeWidth={1.8 * invScale}
            />
          )}
          {activeSnap.kind === 'edge' && (
            <circle
              cx={activeSnap.point.x}
              cy={activeSnap.point.y}
              r={5.5 * invScale}
              fill="rgba(217, 119, 6, 0.18)"
              stroke="#D97706"
              strokeWidth={1.6 * invScale}
            />
          )}
          <g
            transform={`translate(${activeSnap.point.x + 9 * invScale}, ${activeSnap.point.y - 9 * invScale}) scale(${invScale})`}
          >
            <rect
              x={0}
              y={-11}
              width={activeSnap.kind === 'midpoint' ? 58 : 44}
              height={15}
              rx={3}
              fill={activeSnap.kind === 'midpoint' ? '#0284C7' : '#D97706'}
            />
            <text
              x={activeSnap.kind === 'midpoint' ? 29 : 22}
              y={-0.5}
              textAnchor="middle"
              fontSize={9.5}
              fontWeight={600}
              fill="#FFFFFF"
            >
              {activeSnap.label}
            </text>
          </g>
        </g>
      )}
    </>
  );
});
