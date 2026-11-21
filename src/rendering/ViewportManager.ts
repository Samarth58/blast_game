/**
 * Viewport scaling transform calculations.
 * Pure mathematical functions independent of DOM or rendering context.
 */

export interface ViewportTransform {
  /** Uniform scale factor applied to logical resolution */
  scale: number;
  /** Actual scaled canvas display width in CSS pixels */
  width: number;
  /** Actual scaled canvas display height in CSS pixels */
  height: number;
  /** Horizontal letterbox/pillarbox offset in container */
  offsetX: number;
  /** Vertical letterbox/pillarbox offset in container */
  offsetY: number;
}

/**
 * Calculates contain-fit dimensions and centering offsets for a logical viewport.
 *
 * scale = min(containerWidth / logicalWidth, containerHeight / logicalHeight)
 *
 * @param containerWidth Available container / window width
 * @param containerHeight Available container / window height
 * @param logicalWidth Base design width (default: 540)
 * @param logicalHeight Base design height (default: 960)
 */
export function calculateViewportFit(
  containerWidth: number,
  containerHeight: number,
  logicalWidth = 540,
  logicalHeight = 960
): ViewportTransform {
  if (containerWidth <= 0 || containerHeight <= 0 || logicalWidth <= 0 || logicalHeight <= 0) {
    return {
      scale: 0,
      width: 0,
      height: 0,
      offsetX: 0,
      offsetY: 0,
    };
  }

  const scale = Math.min(
    containerWidth / logicalWidth,
    containerHeight / logicalHeight
  );

  const width = Math.round(logicalWidth * scale);
  const height = Math.round(logicalHeight * scale);
  const offsetX = Math.round((containerWidth - width) / 2);
  const offsetY = Math.round((containerHeight - height) / 2);

  return {
    scale,
    width,
    height,
    offsetX,
    offsetY,
  };
}
