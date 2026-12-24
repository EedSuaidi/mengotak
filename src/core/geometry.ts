import type {
  BadgeLayout,
  BoxStyle,
  ExportBounds,
  NumberedBox,
  Point,
  Rect,
  ResizeHandle,
} from './types';

export type TextWidthMeasurer = (text: string, fontSize: number) => number;

export const MIN_BOX_SIZE = 12;

/**
 * Fallback pure-math text width estimator for tests / non-canvas contexts.
 * Inter Bold numerals average ~0.62em wide.
 */
export function estimateTextWidth(text: string, fontSize: number): number {
  if (!text) return 0;
  let units = 0;
  for (const ch of text) {
    if (ch === '1' || ch === 'i' || ch === 'l' || ch === 'I') {
      units += 0.52;
    } else if (ch >= '0' && ch <= '9') {
      units += 0.64;
    } else if (ch === ' ') {
      units += 0.3;
    } else {
      units += 0.68;
    }
  }
  return units * fontSize;
}

/**
 * Parses a #RGB or #RRGGBB hex string into [r, g, b] in 0..255.
 */
export function parseHexColor(hex: string): [number, number, number] {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  } else if (cleaned.length >= 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [229, 25, 25];
}

/**
 * Calculates readable WCAG contrasting text color (#FFFFFF or #111827) for a given hex background.
 */
export function getAutoContrastColor(hexColor: string): '#FFFFFF' | '#111827' {
  const [r, g, b] = parseHexColor(hexColor);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  // Threshold ~0.42 ensures vibrant reds/oranges/greens/blues get crisp white text
  return luminance > 0.42 ? '#111827' : '#FFFFFF';
}

export function resolveBadgeTextColor(style: BoxStyle): string {
  return style.textColorMode === 'custom'
    ? style.customTextColor
    : getAutoContrastColor(style.color);
}

/**
 * Computes the display label for box at `index`.
 */
export function getDisplayLabel(
  box: Pick<NumberedBox, 'customLabel'>,
  index: number,
  startNumber: number,
): string {
  const trimmed = box.customLabel?.trim();
  if (trimmed && trimmed.length > 0) {
    return trimmed;
  }
  return String(Math.max(0, Math.floor(startNumber)) + index);
}

/**
 * Normalizes a drag gesture from (startX, startY) to (endX, endY) into a positive-size rectangle.
 */
export function normalizeRect(start: Point, end: Point): Rect {
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);
  const width = Math.abs(end.x - start.x);
  const height = Math.abs(end.y - start.y);
  return { x, y, width, height };
}

/**
 * Computes deterministic badge rectangle and centered text coordinates for all 9 anchors x 3 placements.
 */
export function computeBadgeLayout(
  box: Pick<NumberedBox, 'x' | 'y' | 'width' | 'height' | 'style'>,
  label: string,
  measureTextWidth: TextWidthMeasurer = estimateTextWidth,
): BadgeLayout {
  const { style } = box;
  const fontSize = Math.max(8, style.badgeFontSize);
  const textWidth = Math.max(measureTextWidth(label, fontSize), fontSize * 0.45);

  const badgeH = Math.max(16, Math.round(fontSize * 1.45));
  const padX = Math.max(5, Math.round(fontSize * 0.34));

  let badgeW: number;
  let radius: number;

  if (style.badgeShape === 'circle') {
    const circleNeeded = Math.ceil(textWidth + padX * 1.8);
    badgeW = Math.max(badgeH, circleNeeded);
    radius = badgeH / 2;
  } else if (style.badgeShape === 'rounded') {
    badgeW = Math.max(badgeH, Math.ceil(textWidth + padX * 2));
    radius = Math.max(4, Math.round(badgeH * 0.26));
  } else {
    // 'square' — matches reference image 1
    badgeW = Math.max(badgeH, Math.ceil(textWidth + padX * 2));
    radius = 0;
  }

  const halfStroke = style.strokeWidth / 2;
  const outerLeft = box.x - halfStroke;
  const outerRight = box.x + box.width + halfStroke;
  const outerTop = box.y - halfStroke;
  const outerBottom = box.y + box.height + halfStroke;

  const innerLeft = box.x + halfStroke;
  const innerRight = box.x + box.width - halfStroke;
  const innerTop = box.y + halfStroke;
  const innerBottom = box.y + box.height - halfStroke;

  const centerX = box.x + box.width / 2;
  const centerY = box.y + box.height / 2;

  // Tiny overlap prevents sub-pixel antialiasing seam between badge and border stroke
  const seam = 0.5;

  let badgeX = centerX - badgeW / 2;
  let badgeY = centerY - badgeH / 2;

  if (style.badgeAnchor === 'center') {
    badgeX = centerX - badgeW / 2;
    badgeY = centerY - badgeH / 2;
  } else if (style.badgePlacement === 'outside') {
    switch (style.badgeAnchor) {
      case 'top-left':
        badgeX = outerLeft;
        badgeY = outerTop - badgeH + seam;
        break;
      case 'top-center':
        badgeX = centerX - badgeW / 2;
        badgeY = outerTop - badgeH + seam;
        break;
      case 'top-right':
        badgeX = outerRight - badgeW;
        badgeY = outerTop - badgeH + seam;
        break;
      case 'middle-left':
        badgeX = outerLeft - badgeW + seam;
        badgeY = centerY - badgeH / 2;
        break;
      case 'middle-right':
        badgeX = outerRight - seam;
        badgeY = centerY - badgeH / 2;
        break;
      case 'bottom-left':
        badgeX = outerLeft;
        badgeY = outerBottom - seam;
        break;
      case 'bottom-center':
        badgeX = centerX - badgeW / 2;
        badgeY = outerBottom - seam;
        break;
      case 'bottom-right':
        badgeX = outerRight - badgeW;
        badgeY = outerBottom - seam;
        break;
    }
  } else if (style.badgePlacement === 'on-border') {
    switch (style.badgeAnchor) {
      case 'top-left':
        badgeX = box.x - badgeW / 2;
        badgeY = box.y - badgeH / 2;
        break;
      case 'top-center':
        badgeX = centerX - badgeW / 2;
        badgeY = box.y - badgeH / 2;
        break;
      case 'top-right':
        badgeX = box.x + box.width - badgeW / 2;
        badgeY = box.y - badgeH / 2;
        break;
      case 'middle-left':
        badgeX = box.x - badgeW / 2;
        badgeY = centerY - badgeH / 2;
        break;
      case 'middle-right':
        badgeX = box.x + box.width - badgeW / 2;
        badgeY = centerY - badgeH / 2;
        break;
      case 'bottom-left':
        badgeX = box.x - badgeW / 2;
        badgeY = box.y + box.height - badgeH / 2;
        break;
      case 'bottom-center':
        badgeX = centerX - badgeW / 2;
        badgeY = box.y + box.height - badgeH / 2;
        break;
      case 'bottom-right':
        badgeX = box.x + box.width - badgeW / 2;
        badgeY = box.y + box.height - badgeH / 2;
        break;
    }
  } else {
    // 'inside'
    switch (style.badgeAnchor) {
      case 'top-left':
        badgeX = innerLeft - seam;
        badgeY = innerTop - seam;
        break;
      case 'top-center':
        badgeX = centerX - badgeW / 2;
        badgeY = innerTop - seam;
        break;
      case 'top-right':
        badgeX = innerRight - badgeW + seam;
        badgeY = innerTop - seam;
        break;
      case 'middle-left':
        badgeX = innerLeft - seam;
        badgeY = centerY - badgeH / 2;
        break;
      case 'middle-right':
        badgeX = innerRight - badgeW + seam;
        badgeY = centerY - badgeH / 2;
        break;
      case 'bottom-left':
        badgeX = innerLeft - seam;
        badgeY = innerBottom - badgeH + seam;
        break;
      case 'bottom-center':
        badgeX = centerX - badgeW / 2;
        badgeY = innerBottom - badgeH + seam;
        break;
      case 'bottom-right':
        badgeX = innerRight - badgeW + seam;
        badgeY = innerBottom - badgeH + seam;
        break;
    }
  }

  return {
    x: badgeX,
    y: badgeY,
    width: badgeW,
    height: badgeH,
    radius,
    textX: badgeX + badgeW / 2,
    textY: badgeY + badgeH / 2,
    textColor: resolveBadgeTextColor(style),
    fontSize,
  };
}

/**
 * Computes full export dimensions and image offset.
 * When `autoExpand` is true, expands canvas margins if any box/badge extends outside [0..imageW, 0..imageH].
 */
export function computeExportBounds(
  imageWidth: number,
  imageHeight: number,
  boxes: readonly NumberedBox[],
  startNumber: number,
  autoExpand: boolean,
  measureTextWidth: TextWidthMeasurer = estimateTextWidth,
): ExportBounds {
  if (!autoExpand || boxes.length === 0) {
    return {
      width: imageWidth,
      height: imageHeight,
      offsetX: 0,
      offsetY: 0,
      expanded: false,
    };
  }

  let minX = 0;
  let minY = 0;
  let maxX = imageWidth;
  let maxY = imageHeight;

  boxes.forEach((box, index) => {
    const halfStroke = box.style.strokeWidth / 2;
    const label = getDisplayLabel(box, index, startNumber);
    const badge = computeBadgeLayout(box, label, measureTextWidth);

    minX = Math.min(minX, box.x - halfStroke, badge.x);
    minY = Math.min(minY, box.y - halfStroke, badge.y);
    maxX = Math.max(maxX, box.x + box.width + halfStroke, badge.x + badge.width);
    maxY = Math.max(maxY, box.y + box.height + halfStroke, badge.y + badge.height);
  });

  const padLeft = Math.ceil(Math.max(0, -minX));
  const padTop = Math.ceil(Math.max(0, -minY));
  const padRight = Math.ceil(Math.max(0, maxX - imageWidth));
  const padBottom = Math.ceil(Math.max(0, maxY - imageHeight));

  const expanded = padLeft > 0 || padTop > 0 || padRight > 0 || padBottom > 0;
  return {
    width: imageWidth + padLeft + padRight,
    height: imageHeight + padTop + padBottom,
    offsetX: padLeft,
    offsetY: padTop,
    expanded,
  };
}

export function getResizeHandlePositions(box: Rect): Record<ResizeHandle, Point> {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  return {
    nw: { x: box.x, y: box.y },
    n: { x: cx, y: box.y },
    ne: { x: right, y: box.y },
    e: { x: right, y: cy },
    se: { x: right, y: bottom },
    s: { x: cx, y: bottom },
    sw: { x: box.x, y: bottom },
    w: { x: box.x, y: cy },
  };
}

export function hitTestResizeHandle(
  point: Point,
  box: Rect,
  zoom: number,
  screenTolerancePx = 9,
): ResizeHandle | null {
  const tol = screenTolerancePx / Math.max(zoom, 0.05);
  const handles = getResizeHandlePositions(box);
  const order: ResizeHandle[] = ['nw', 'ne', 'se', 'sw', 'n', 'e', 's', 'w'];
  for (const key of order) {
    const pos = handles[key];
    if (Math.abs(point.x - pos.x) <= tol && Math.abs(point.y - pos.y) <= tol) {
      return key;
    }
  }
  return null;
}

export function isPointInRect(point: Point, rect: Rect, pad = 0): boolean {
  return (
    point.x >= rect.x - pad &&
    point.x <= rect.x + rect.width + pad &&
    point.y >= rect.y - pad &&
    point.y <= rect.y + rect.height + pad
  );
}

export function isPointNearBoxBorder(
  point: Point,
  box: Pick<NumberedBox, 'x' | 'y' | 'width' | 'height' | 'style'>,
  zoom: number,
): boolean {
  const margin = Math.max(box.style.strokeWidth / 2 + 5 / Math.max(zoom, 0.05), 7 / Math.max(zoom, 0.05));
  const inOuter = isPointInRect(point, box, margin);
  if (!inOuter) return false;

  const innerW = box.width - margin * 2;
  const innerH = box.height - margin * 2;
  if (innerW <= 0 || innerH <= 0) return true;

  const inInner = isPointInRect(
    point,
    {
      x: box.x + margin,
      y: box.y + margin,
      width: innerW,
      height: innerH,
    },
    0,
  );
  return !inInner;
}

/**
 * Finds the best box at `point`.
 * Priority: 1) Badge hit (topmost first), 2) Border hit (topmost first),
 * 3) Interior hit (if `includeInterior` is true, smallest area first so nested boxes are easy to select).
 */
export function hitTestBox(
  point: Point,
  boxes: readonly NumberedBox[],
  startNumber: number,
  zoom: number,
  includeInterior: boolean,
  measureTextWidth: TextWidthMeasurer = estimateTextWidth,
): NumberedBox | null {
  const pad = 2 / Math.max(zoom, 0.05);

  // 1. Check badges topmost first
  for (let i = boxes.length - 1; i >= 0; i--) {
    const box = boxes[i];
    const label = getDisplayLabel(box, i, startNumber);
    const badge = computeBadgeLayout(box, label, measureTextWidth);
    if (isPointInRect(point, badge, pad)) {
      return box;
    }
  }

  // 2. Check borders topmost first
  for (let i = boxes.length - 1; i >= 0; i--) {
    const box = boxes[i];
    if (isPointNearBoxBorder(point, box, zoom)) {
      return box;
    }
  }

  // 3. Check interiors (smallest area first to favor nested boxes)
  if (includeInterior) {
    let best: NumberedBox | null = null;
    let bestArea = Infinity;
    for (let i = boxes.length - 1; i >= 0; i--) {
      const box = boxes[i];
      if (isPointInRect(point, box, 0)) {
        const area = box.width * box.height;
        if (area < bestArea) {
          bestArea = area;
          best = box;
        }
      }
    }
    return best;
  }

  return null;
}

/**
 * Applies a resize delta on a handle relative to `initialRect`, clamping minimum dimensions cleanly.
 */
export function applyResizeHandle(
  initialRect: Rect,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  minSize = MIN_BOX_SIZE,
): Rect {
  let left = initialRect.x;
  let top = initialRect.y;
  let right = initialRect.x + initialRect.width;
  let bottom = initialRect.y + initialRect.height;

  if (handle.includes('w')) {
    left = Math.min(right - minSize, left + dx);
  }
  if (handle.includes('e')) {
    right = Math.max(left + minSize, right + dx);
  }
  if (handle.includes('n')) {
    top = Math.min(bottom - minSize, top + dy);
  }
  if (handle.includes('s')) {
    bottom = Math.max(top + minSize, bottom + dy);
  }

  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
}

export function getCursorForHandle(handle: ResizeHandle): string {
  switch (handle) {
    case 'nw':
    case 'se':
      return 'nwse-resize';
    case 'ne':
    case 'sw':
      return 'nesw-resize';
    case 'n':
    case 's':
      return 'ns-resize';
    case 'e':
    case 'w':
      return 'ew-resize';
  }
}
