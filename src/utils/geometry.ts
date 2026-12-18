import type { FloorplanData, Opening, Point2D, RectBounds, Room } from '../types/floorplan';

export interface SnapCandidate {
  point: Point2D;
  kind: 'corner' | 'midpoint' | 'edge';
  label: string;
}

export interface SmartGuide {
  orientation: 'h' | 'v';
  coord: number;
  refPoint: Point2D;
}

export interface SnapIndex {
  corners: Point2D[];
  midpoints: Point2D[];
  edges: Array<{ a: Point2D; b: Point2D }>;
}

export interface RoomMetrics {
  perimeterCm: number;
  perimeterM: number;
  grossWallAreaM2: number;
  openingsAreaM2: number;
  netWallAreaM2: number;
  connectedOpenings: Opening[];
  bounds: RectBounds;
}

export function polygonToSvgPoints(polygon: Point2D[]): string {
  return polygon.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

export function distanceCm(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function formatCm(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
}

export function computePolygonAreaM2(polygon: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const p1 = polygon[i];
    const p2 = polygon[(i + 1) % polygon.length];
    sum += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.abs(sum) / 2 / 10000;
}

export function computePolygonBounds(polygon: Point2D[]): RectBounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of polygon) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function computeRoomMetrics(room: Room, openings: Opening[]): RoomMetrics {
  let rawPerimeterCm = 0;
  for (let i = 0; i < room.polygon.length; i++) {
    const a = room.polygon[i];
    const b = room.polygon[(i + 1) % room.polygon.length];
    rawPerimeterCm += distanceCm(a, b);
  }
  const perimeterCm = Math.max(0, rawPerimeterCm - (room.openBoundaryLengthCm ?? 0));
  const perimeterM = perimeterCm / 100;
  const grossWallAreaM2 = perimeterM * (room.ceilingHeightCm / 100);

  const connectedOpenings = openings.filter((op) => op.connectsRooms.includes(room.id));
  const openingsAreaM2 = connectedOpenings.reduce(
    (acc, op) => acc + (op.widthCm * op.heightCm) / 10000,
    0,
  );
  const netWallAreaM2 = Math.max(0, grossWallAreaM2 - openingsAreaM2);

  return {
    perimeterCm: Math.round(perimeterCm * 10) / 10,
    perimeterM: Math.round(perimeterM * 100) / 100,
    grossWallAreaM2: Math.round(grossWallAreaM2 * 100) / 100,
    openingsAreaM2: Math.round(openingsAreaM2 * 100) / 100,
    netWallAreaM2: Math.round(netWallAreaM2 * 100) / 100,
    connectedOpenings,
    bounds: computePolygonBounds(room.polygon),
  };
}

export function buildSnapIndex(data: FloorplanData, includeFurniture = false): SnapIndex {
  const cornerMap = new Map<string, Point2D>();
  const midpointMap = new Map<string, Point2D>();
  const edges: Array<{ a: Point2D; b: Point2D }> = [];

  const addPolygon = (poly: Point2D[], includeMidpoints: boolean) => {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const key = `${a.x.toFixed(1)},${a.y.toFixed(1)}`;
      if (!cornerMap.has(key)) cornerMap.set(key, a);

      const segLen = distanceCm(a, b);
      if (segLen > 0.5) {
        edges.push({ a, b });
        if (includeMidpoints && segLen >= 20) {
          const mid: Point2D = {
            x: Math.round(((a.x + b.x) / 2) * 10) / 10,
            y: Math.round(((a.y + b.y) / 2) * 10) / 10,
          };
          const mKey = `${mid.x.toFixed(1)},${mid.y.toFixed(1)}`;
          if (!cornerMap.has(mKey) && !midpointMap.has(mKey)) {
            midpointMap.set(mKey, mid);
          }
        }
      }
    }
  };

  const addRect = (x: number, y: number, w: number, h: number, includeMidpoints = true) => {
    addPolygon(
      [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ],
      includeMidpoints,
    );
  };

  for (const room of data.rooms) {
    addPolygon(room.polygon, true);
    if (room.features) {
      for (const feat of room.features) addPolygon(feat.polygon, true);
    }
  }
  for (const wall of data.walls) {
    addPolygon(wall.polygon, false);
  }
  for (const opening of data.openings) {
    addPolygon(opening.cutoutPolygon, true);
    if (opening.swing) {
      const openKey = `${opening.swing.openEnd.x.toFixed(1)},${opening.swing.openEnd.y.toFixed(1)}`;
      if (!cornerMap.has(openKey)) cornerMap.set(openKey, opening.swing.openEnd);
    }
  }
  for (const shaft of data.shafts) {
    addPolygon(shaft.polygon, false);
  }

  // In Furniture mode, also snap Ruler 2.0 to furniture, fixtures, and radiator + thermostatic head
  if (includeFurniture) {
    for (const item of data.furniture) {
      addRect(item.x, item.y, item.widthCm, item.depthCm, true);
    }
    for (const fix of data.fixtures) {
      addRect(fix.x, fix.y, fix.widthCm, fix.depthCm, true);
      if (fix.kind === 'radiator') {
        // Also snap to the southern tip of the 10 cm thermostatic valve (y + depthCm + 10)
        addRect(fix.x + 2.5, fix.y + fix.depthCm, fix.widthCm - 2.5, 10.0, false);
      }
    }
  }

  return {
    corners: Array.from(cornerMap.values()),
    midpoints: Array.from(midpointMap.values()),
    edges,
  };
}

function projectPointOnSegment(p: Point2D, a: Point2D, b: Point2D): Point2D {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return a;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return {
    x: Math.round((a.x + t * dx) * 10) / 10,
    y: Math.round((a.y + t * dy) * 10) / 10,
  };
}

/**
 * Priority snap order:
 * 1) Corner vertices (square marker)
 * 2) Wall / room / opening midpoints (diamond marker)
 * 3) Wall / room edges (circle marker)
 */
export function findSnapTarget(
  rawPoint: Point2D,
  snapIndex: SnapIndex,
  thresholdCm: number,
  snapEnabled: boolean,
): SnapCandidate | null {
  if (!snapEnabled) return null;

  // 1. Corners
  let bestCorner: Point2D | null = null;
  let bestCornerDist = thresholdCm;
  for (const c of snapIndex.corners) {
    const d = distanceCm(rawPoint, c);
    if (d <= bestCornerDist) {
      bestCornerDist = d;
      bestCorner = c;
    }
  }
  if (bestCorner) {
    return { point: bestCorner, kind: 'corner', label: 'Угол' };
  }

  // 2. Midpoints
  let bestMid: Point2D | null = null;
  let bestMidDist = thresholdCm * 0.9;
  for (const m of snapIndex.midpoints) {
    const d = distanceCm(rawPoint, m);
    if (d <= bestMidDist) {
      bestMidDist = d;
      bestMid = m;
    }
  }
  if (bestMid) {
    return { point: bestMid, kind: 'midpoint', label: 'Середина' };
  }

  // 3. Edges
  let bestEdgePt: Point2D | null = null;
  let bestEdgeDist = thresholdCm * 0.8;
  for (const edge of snapIndex.edges) {
    const proj = projectPointOnSegment(rawPoint, edge.a, edge.b);
    const d = distanceCm(rawPoint, proj);
    if (d <= bestEdgeDist) {
      bestEdgeDist = d;
      bestEdgePt = proj;
    }
  }
  if (bestEdgePt) {
    return { point: bestEdgePt, kind: 'edge', label: 'Стена' };
  }

  return null;
}

/**
 * Finds orthogonal Smart Guides when a point aligns along X or Y with
 * existing corners or the active ruler anchor.
 */
export function findSmartGuides(
  pt: Point2D,
  snapIndex: SnapIndex,
  anchor: Point2D | null,
  toleranceCm: number,
): { guides: SmartGuide[]; alignedPoint: Point2D } {
  const guides: SmartGuide[] = [];
  let alignedX = pt.x;
  let alignedY = pt.y;

  let bestDx = toleranceCm;
  let refX: Point2D | null = null;
  let bestDy = toleranceCm;
  let refY: Point2D | null = null;

  const candidates = anchor ? [anchor, ...snapIndex.corners] : snapIndex.corners;
  for (const c of candidates) {
    if (distanceCm(pt, c) < 1) continue;
    const dx = Math.abs(pt.x - c.x);
    if (dx <= bestDx) {
      bestDx = dx;
      refX = c;
    }
    const dy = Math.abs(pt.y - c.y);
    if (dy <= bestDy) {
      bestDy = dy;
      refY = c;
    }
  }

  if (refX) {
    alignedX = refX.x;
    guides.push({ orientation: 'v', coord: refX.x, refPoint: refX });
  }
  if (refY) {
    alignedY = refY.y;
    guides.push({ orientation: 'h', coord: refY.y, refPoint: refY });
  }

  return { guides, alignedPoint: { x: alignedX, y: alignedY } };
}

export function constrainOrthogonal(anchor: Point2D, target: Point2D): Point2D {
  const dx = Math.abs(target.x - anchor.x);
  const dy = Math.abs(target.y - anchor.y);
  if (dx >= dy) {
    return { x: target.x, y: anchor.y };
  }
  return { x: anchor.x, y: target.y };
}
