import floorplanRaw from './floorplan.json';
import furnitureRaw from './furniture.json';
import type { FloorplanData, FurnitureDatabase, StructuralFloorplanData } from '../types/floorplan';

export const structuralFloorplan = floorplanRaw as unknown as StructuralFloorplanData;
export const furnitureDatabase = furnitureRaw as unknown as FurnitureDatabase;

export const apartmentData: FloorplanData = {
  ...structuralFloorplan,
  ...furnitureDatabase,
};
