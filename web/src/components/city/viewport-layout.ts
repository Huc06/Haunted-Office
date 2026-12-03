import type { CityBuilding } from "@/lib/city";
import { frameWholeCity, occupiedWholeCityBounds, type WholeCityFrame } from "./ring-layout";

export const CITY_HEADER_HEIGHT = 78;
export const CITY_LEGEND_HEIGHT = 48;
export const CITY_DOCK_GAP = 12;
export const HOW_IT_WORKS_WIDTH = 376;

export interface ViewportSize {
  width: number;
  height: number;
}

export interface CityFreeViewport extends ViewportSize {
  dockHeight: number;
  cardOpen: boolean;
  contentHeight: number;
  aspect: number;
  leftReserve: number;
}

/**
 * Keeps the dock compact at laptop and large-display CSS viewport sizes.
 * The CSS clamp uses the same 106px + 2.1vh curve.
 */
export function bottomUiHeightBudget({ height }: ViewportSize) {
  return Math.round(Math.min(140, Math.max(120, 106 + height * 0.021)));
}

export function cityFreeViewport({
  width,
  height,
  dockHeight,
  cardOpen,
}: ViewportSize & { dockHeight: number; cardOpen: boolean }): CityFreeViewport {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const cappedDockHeight = Math.min(Math.max(0, dockHeight), bottomUiHeightBudget({ width: safeWidth, height: safeHeight }));
  const contentHeight = Math.max(1, safeHeight - CITY_HEADER_HEIGHT - CITY_LEGEND_HEIGHT - CITY_DOCK_GAP - cappedDockHeight);
  const leftReserve = cardOpen
    ? Math.min(0.36, HOW_IT_WORKS_WIDTH / safeWidth)
    : 0;

  return {
    width: safeWidth,
    height: safeHeight,
    dockHeight: cappedDockHeight,
    cardOpen,
    contentHeight,
    aspect: safeWidth / contentHeight,
    leftReserve,
  };
}

/** Frames all occupied city bounds inside the canvas left after the dock and explainer reserve. */
export function frameWholeCityInViewport(
  buildings: readonly CityBuilding[],
  viewport: ViewportSize & { dockHeight: number; cardOpen: boolean },
): WholeCityFrame {
  const freeViewport = cityFreeViewport(viewport);
  return frameWholeCity(buildings, freeViewport.aspect, freeViewport.leftReserve);
}

/** Verifies the ring bounds remain in the unoccluded canvas after chrome reservations. */
export function wholeCityFrameFitsFreeViewport(
  buildings: readonly CityBuilding[],
  viewport: ViewportSize & { dockHeight: number; cardOpen: boolean },
) {
  const freeViewport = cityFreeViewport(viewport);
  const frame = frameWholeCityInViewport(buildings, viewport);
  const bounds = occupiedWholeCityBounds(buildings);
  const verticalTangent = Math.tan((32 * Math.PI) / 360);
  const horizontalTangent = verticalTangent * freeViewport.aspect;
  const slant = Math.hypot(0.84, 1.08);
  const depth = frame.distance * slant;
  const horizontalSpan = depth * horizontalTangent;
  const verticalSpan = depth * verticalTangent;
  const padding = 0.04;
  const freeLeft = frame.position[0] + (2 * (freeViewport.leftReserve + padding) - 1) * horizontalSpan;
  const freeRight = frame.position[0] + (1 - 2 * padding) * horizontalSpan;
  const top = frame.position[2] - (1 - 2 * padding) * verticalSpan;
  const bottom = frame.position[2] + (1 - 2 * padding) * verticalSpan;

  return bounds.minX >= freeLeft &&
    bounds.maxX <= freeRight &&
    bounds.minZ >= top &&
    bounds.maxZ <= bottom;
}
