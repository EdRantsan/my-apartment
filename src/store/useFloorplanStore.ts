import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  CameraBookmark,
  LayerVisibility,
  MeasurementItem,
  SelectedEntity,
  ViewMode,
} from '../types/floorplan';

interface FloorplanStoreState {
  // Persisted workspace preferences & measurements
  viewMode: ViewMode;
  layers: LayerVisibility;
  measurements: MeasurementItem[];
  cameraBookmarks: CameraBookmark[];
  sidebarOpen: boolean;

  // Ephemeral interactive state
  rulerActive: boolean;
  hoveredRoomId: string | null;
  selectedEntity: SelectedEntity;

  // Actions
  setViewMode: (mode: ViewMode) => void;
  setLayers: (patch: Partial<LayerVisibility>) => void;
  setRulerActive: (active: boolean) => void;
  toggleRuler: () => void;
  addMeasurement: (item: MeasurementItem) => void;
  removeMeasurement: (id: string) => void;
  clearMeasurements: () => void;
  addCameraBookmark: (bookmark: CameraBookmark) => void;
  removeCameraBookmark: (id: string) => void;
  setHoveredRoomId: (id: string | null) => void;
  setSelectedEntity: (entity: SelectedEntity) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
}

export const useFloorplanStore = create<FloorplanStoreState>()(
  persist(
    (set) => ({
      viewMode: '2d-plan',
      layers: {
        dimensions: true,
        roomLabels: true,
        doorArcs: true,
        grid: true,
        gridStepCm: 50,
        shaftsAndNiche: true,
      },
      measurements: [],
      cameraBookmarks: [],
      sidebarOpen: typeof window !== 'undefined' ? window.innerWidth >= 900 : true,

      rulerActive: false,
      hoveredRoomId: null,
      selectedEntity: null,

      setViewMode: (viewMode) =>
        set((state) => ({
          viewMode,
          // Clear fixture/furniture selection when switching back to clean 2D Plan
          selectedEntity:
            viewMode === '2d-plan' &&
            (state.selectedEntity?.kind === 'fixture' || state.selectedEntity?.kind === 'furniture')
              ? null
              : state.selectedEntity,
        })),
      setLayers: (patch) =>
        set((state) => ({ layers: { ...state.layers, ...patch } })),
      setRulerActive: (rulerActive) => set({ rulerActive }),
      toggleRuler: () => set((state) => ({ rulerActive: !state.rulerActive })),
      addMeasurement: (item) =>
        set((state) => ({ measurements: [...state.measurements, item] })),
      removeMeasurement: (id) =>
        set((state) => ({
          measurements: state.measurements.filter((m) => m.id !== id),
        })),
      clearMeasurements: () => set({ measurements: [] }),
      addCameraBookmark: (bookmark) =>
        set((state) => ({
          cameraBookmarks: [...state.cameraBookmarks, bookmark],
        })),
      removeCameraBookmark: (id) =>
        set((state) => ({
          cameraBookmarks: state.cameraBookmarks.filter((b) => b.id !== id),
        })),
      setHoveredRoomId: (hoveredRoomId) => set({ hoveredRoomId }),
      setSelectedEntity: (selectedEntity) => set({ selectedEntity }),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
    }),
    {
      name: 'web-apartment-state-v3',
      partialize: (state) => ({
        viewMode: state.viewMode,
        layers: state.layers,
        measurements: state.measurements,
        cameraBookmarks: state.cameraBookmarks,
        sidebarOpen: state.sidebarOpen,
      }),
    },
  ),
);
