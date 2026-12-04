export const MIN_DAY_HEIGHT = 36;
export const MAX_DAY_HEIGHT = 132;
export const DEFAULT_DAY_HEIGHT = 68;
export const EXPANDED_THRESHOLD_HEIGHT = 76;
export const ULTRA_COMPACT_THRESHOLD_HEIGHT = 50;

export type ZoomMode = 'expanded' | 'compact' | 'ultra-compact';

export function clampDayHeight(height: number): number {
  return Math.min(MAX_DAY_HEIGHT, Math.max(MIN_DAY_HEIGHT, Math.round(height)));
}

export function getZoomMode(dayHeight: number): ZoomMode {
  if (dayHeight >= EXPANDED_THRESHOLD_HEIGHT) return 'expanded';
  if (dayHeight < ULTRA_COMPACT_THRESHOLD_HEIGHT) return 'ultra-compact';
  return 'compact';
}

export interface PinchZoomInput {
  startHeight: number;
  currentHeight: number;
  startDistance: number;
  currentDistance: number;
  anchorY: number;
  scrollTop: number;
}

export interface ZoomResult {
  nextHeight: number;
  nextScrollTop: number;
}

/**
 * Computes clamped dayHeight from pinch scale while keeping the day under anchorY stationary.
 */
export function computePinchZoom(input: PinchZoomInput): ZoomResult {
  const safeStartDist = Math.max(1, input.startDistance);
  const scale = input.currentDistance / safeStartDist;
  const nextHeight = clampDayHeight(input.startHeight * scale);
  const nextScrollTop = computeAnchoredScrollTop(
    input.scrollTop,
    input.anchorY,
    input.currentHeight,
    nextHeight,
  );
  return { nextHeight, nextScrollTop };
}

/**
 * Computes new scrollTop when dayHeight changes so the vertical position under anchorY remains fixed.
 */
export function computeAnchoredScrollTop(
  scrollTop: number,
  anchorY: number,
  previousHeight: number,
  nextHeight: number,
): number {
  if (previousHeight <= 0 || previousHeight === nextHeight) {
    return scrollTop;
  }
  const dayPosition = (scrollTop + anchorY) / previousHeight;
  return Math.max(0, dayPosition * nextHeight - anchorY);
}

export function getTouchDistance(
  t1: { clientX: number; clientY: number },
  t2: { clientX: number; clientY: number },
): number {
  const dx = t2.clientX - t1.clientX;
  const dy = t2.clientY - t1.clientY;
  return Math.hypot(dx, dy);
}

export function getTouchMidpointY(
  t1: { clientY: number },
  t2: { clientY: number },
): number {
  return (t1.clientY + t2.clientY) / 2;
}
