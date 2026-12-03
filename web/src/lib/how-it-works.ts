export const HOW_IT_WORKS_WIDE_MIN_WIDTH = 901;

export interface HowItWorksFoldInput {
  inspectorOpen: boolean;
  dockCollapsed: boolean;
  viewportWidth: number;
}

export function isWideHowItWorksViewport(viewportWidth: number) {
  return viewportWidth >= HOW_IT_WORKS_WIDE_MIN_WIDTH;
}

export function initialHowItWorksOpen() {
  // The viewport is unavailable during server rendering and first-client hydration.
  return true;
}

export function defaultHowItWorksOpen(viewportWidth: number) {
  return isWideHowItWorksViewport(viewportWidth);
}

export function shouldFoldHowItWorks({
  inspectorOpen,
  dockCollapsed,
  viewportWidth,
}: HowItWorksFoldInput) {
  return !isWideHowItWorksViewport(viewportWidth) && (inspectorOpen || !dockCollapsed);
}
