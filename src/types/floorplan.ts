export interface Point2D {
  x: number;
  y: number;
}

export interface RectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ViewMode = '2d-plan' | 'furniture' | '3d';

export type RoomCategory = 'hallway' | 'living-kitchen' | 'bedroom' | 'bathroom' | 'balcony';

export interface RoomFeature {
  id: string;
  name: string;
  type: 'kitchen-niche' | 'alcove';
  polygon: Point2D[];
  widthCm: number;
  depthCm: number;
  labelPoint: Point2D;
}

export interface Room {
  id: string;
  code: string;
  name: string;
  category: RoomCategory;
  areaM2: number;
  computedAreaM2: number;
  ceilingHeightCm: number;
  floorElevationCm: number;
  floorMaterial?: 'parquet' | 'tile-hallway' | 'tile-bathroom' | 'outdoor-slab';
  /** Optional sub-polygon for rooms with split flooring (e.g. hallway tile vs parquet passage) */
  tilePolygon?: Point2D[];
  /** Length in cm of virtual/open room edges without a physical wall (excluded from perimeter/wall paint area) */
  openBoundaryLengthCm?: number;
  polygon: Point2D[];
  labelPoint: Point2D;
  dimensionsSummary: string;
  features?: RoomFeature[];
}

export type WallRole =
  | 'exterior'
  | 'load-bearing'
  | 'partition'
  | 'shaft-wall'
  | 'balcony-wall'
  | 'balcony-railing';

export interface WallSegment {
  id: string;
  role: WallRole;
  label?: string;
  start: Point2D;
  end: Point2D;
  thicknessCm: number;
  heightCm: number;
  polygon: Point2D[];
}

export type OpeningType = 'window' | 'balcony-door' | 'door-entry' | 'door-interior';

export interface DoorSwing {
  hinge: Point2D;
  closedEnd: Point2D;
  openEnd: Point2D;
  sweepFlag: 0 | 1;
  radiusCm: number;
  swingAngleDeg: number;
  opensIntoRoomId: string;
}

export interface WindowCasement {
  hinge: Point2D;
  closedEnd: Point2D;
  openEnd: Point2D;
  sweepFlag: 0 | 1;
  radiusCm: number;
}

export interface Opening {
  id: string;
  type: OpeningType;
  label: string;
  wallId: string;
  start: Point2D;
  end: Point2D;
  cutoutPolygon: Point2D[];
  widthCm: number;
  leafWidthCm?: number;
  heightCm: number;
  sillHeightCm: number;
  frameDepthCm?: number;
  swing?: DoorSwing;
  casement?: WindowCasement;
  connectsRooms: [string, string];
}

export interface Shaft {
  id: string;
  name: string;
  type: 'tech-shaft' | 'riser' | 'plumbing-duct';
  polygon: Point2D[];
  widthCm: number;
  depthCm: number;
  heightCm: number;
  labelPoint: Point2D;
}

export interface DimensionAnnotation {
  id: string;
  scope: 'room' | 'opening' | 'niche' | 'balcony';
  start: Point2D;
  end: Point2D;
  offsetCm: number;
  valueCm: number;
  label?: string;
}

export interface UtilityPoint {
  id: string;
  type: 'socket' | 'switch' | 'water' | 'drain' | 'radiator' | 'vent';
  roomId: string;
  position: Point2D;
  elevationCm: number;
  label?: string;
}

export interface FinishSpec {
  collectionName: string;
  parquet: {
    name: string;
    baseColorHex: string;
    plankWidthCm: number;
    plankLengthCm: number;
  };
  hallwayTile: {
    name: string;
    sizeCm: [number, number];
    colorHex: string;
    groutHex: string;
  };
  bathroomFloorTile: {
    name: string;
    sizeCm: [number, number];
    colorHex: string;
    groutHex: string;
  };
  bathroomWallTile: {
    name: string;
    sizeCm: [number, number];
    colorHex: string;
  };
  wallPaint: {
    ncsCode: string;
    colorHex: string;
  };
  entryDoor: {
    ncsCode: string;
    colorHex: string;
  };
  interiorDoor: {
    ncsCode: string;
    colorHex: string;
  };
  electricalFinish: string;
}

export type FixtureKind = 'bathtub' | 'sink' | 'toilet' | 'towel-warmer' | 'radiator';

export interface BathroomFixture {
  id: string;
  kind: FixtureKind;
  roomId: string;
  name: string;
  model: string;
  x: number;
  y: number;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  elevationCm: number;
  /** Direction the front of the fixture faces in 2D plan */
  facing: 'north' | 'south' | 'east' | 'west';
  notes?: string;
}

export type FurnitureKind =
  | 'wardrobe'
  | 'sofa'
  | 'ottoman'
  | 'tv'
  | 'media-wall'
  | 'laundry-cabinet'
  | 'console-shelf'
  | 'entry-mat'
  | 'turntable'
  | 'vinyl-rack'
  | 'plant'
  | 'xbox'
  | 'speaker'
  | 'rug'
  | 'soundbar'
  | 'lamp'
  | 'decor'
  | 'painting'
  | 'mirror';

export interface FurnitureItem {
  id: string;
  kind: FurnitureKind;
  roomId: string;
  name: string;
  model?: string;
  colorName?: string;
  colorHex?: string;
  x: number;
  y: number;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  elevationCm?: number;
  seatHeightCm?: number;
  sections?: number;
  /** Side of the furniture piece where front/doors face */
  frontSide: 'north' | 'south' | 'east' | 'west';
  notes?: string;
}

export interface FloorplanMeta {
  apartmentCode: string;
  address: string;
  floor: number;
  units: 'cm';
  precisionCm: number;
  totalIndoorAreaM2: number;
  balconyAreaM2: number;
  totalAreaM2: number;
  defaultWallHeightCm: number;
  slabThicknessCm?: number;
  boundsCm: RectBounds;
  northAngleDeg: number;
}

export interface FloorplanData {
  schemaVersion: string;
  meta: FloorplanMeta;
  finishes: FinishSpec;
  rooms: Room[];
  walls: WallSegment[];
  openings: Opening[];
  shafts: Shaft[];
  fixtures: BathroomFixture[];
  furniture: FurnitureItem[];
  dimensions: DimensionAnnotation[];
  utilities?: UtilityPoint[];
}

export type StructuralFloorplanData = Omit<FloorplanData, 'finishes' | 'fixtures' | 'furniture'>;

export type FurnitureDatabase = Pick<FloorplanData, 'finishes' | 'fixtures' | 'furniture'>;

export type GridStepCm = 10 | 50 | 100;

export interface LayerVisibility {
  dimensions: boolean;
  roomLabels: boolean;
  doorArcs: boolean;
  grid: boolean;
  gridStepCm: GridStepCm;
  shaftsAndNiche: boolean;
}

export interface MeasurementItem {
  id: string;
  start: Point2D;
  end: Point2D;
  distanceCm: number;
  dxCm: number;
  dyCm: number;
}

export type SelectedEntity =
  | { kind: 'room'; id: string }
  | { kind: 'opening'; id: string }
  | { kind: 'fixture'; id: string }
  | { kind: 'furniture'; id: string }
  | null;

export interface CameraBookmark {
  id: string;
  label: string;
  mode: 'orbit' | 'walk';
  position: [number, number, number];
  /** Orbit lookAt target (when mode === 'orbit') */
  target?: [number, number, number];
  /** Walk camera yaw in radians (when mode === 'walk') */
  yawRad?: number;
  /** Walk camera pitch in radians (when mode === 'walk') */
  pitchRad?: number;
}
