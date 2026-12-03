export const HOW_IT_WORKS_WIDE_MIN_WIDTH = 901;
export const HOW_IT_WORKS_COMPACT_HEIGHT = 760;

export interface HowItWorksFoldInput {
  inspectorOpen: boolean;
  dockCollapsed: boolean;
  viewportWidth: number;
  viewportHeight?: number;
}

export function isWideHowItWorksViewport(viewportWidth: number) {
  return viewportWidth >= HOW_IT_WORKS_WIDE_MIN_WIDTH;
}

export function initialHowItWorksOpen() {
  // The viewport is unavailable during server rendering and first-client hydration.
  return true;
}

export function defaultHowItWorksOpen(viewportWidth: number, viewportHeight = Infinity) {
  return isWideHowItWorksViewport(viewportWidth) && viewportHeight >= HOW_IT_WORKS_COMPACT_HEIGHT;
}

export function shouldFoldHowItWorks({
  inspectorOpen,
  dockCollapsed,
  viewportWidth,
  viewportHeight = Infinity,
}: HowItWorksFoldInput) {
  return viewportHeight < HOW_IT_WORKS_COMPACT_HEIGHT || (
    !isWideHowItWorksViewport(viewportWidth) && (inspectorOpen || !dockCollapsed)
  );
}
