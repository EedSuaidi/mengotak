import {
  computeBadgeLayout,
  computeExportBounds,
  getDisplayLabel,
  getResizeHandlePositions,
} from './geometry';
import type { NumberedBox, ResizeHandle } from './types';

export const BADGE_FONT_FAMILY = '"Inter", "Segoe UI", system-ui, sans-serif';

export function buildBadgeFont(fontSize: number): string {
  return `800 ${fontSize}px ${BADGE_FONT_FAMILY}`;
}

export function createCanvasTextMeasurer(ctx: CanvasRenderingContext2D) {
  return (text: string, fontSize: number): number => {
    ctx.save();
    ctx.font = buildBadgeFont(fontSize);
    const width = ctx.measureText(text).width;
    ctx.restore();
    return width;
  };
}

/**
 * Traces a rounded rectangle path with clamped radius.
 */
export function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  if (r === 0) {
    ctx.rect(x, y, width, height);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

export interface OpticalTextMetrics {
  actualBoundingBoxAscent?: number;
  actualBoundingBoxDescent?: number;
  actualBoundingBoxLeft?: number;
  actualBoundingBoxRight?: number;
}

/**
 * Computes the exact (x, y) draw origin for `ctx.fillText` so the visible ink
 * bounding box is centered both vertically and horizontally at `(centerX, centerY)`.
 * Expects `metrics` measured with `textAlign = 'center'` and `textBaseline = 'alphabetic'`.
 */
export function computeOpticalTextOrigin(
  centerX: number,
  centerY: number,
  metrics: OpticalTextMetrics,
): { x: number; y: number; useAlphabetic: boolean } {
  const hasVertical =
    typeof metrics.actualBoundingBoxAscent === 'number' &&
    typeof metrics.actualBoundingBoxDescent === 'number' &&
    metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent > 0;

  if (!hasVertical) {
    return { x: centerX, y: centerY, useAlphabetic: false };
  }

  const ascent = metrics.actualBoundingBoxAscent!;
  const descent = metrics.actualBoundingBoxDescent!;
  const y = centerY + (ascent - descent) / 2;

  let x = centerX;
  if (
    typeof metrics.actualBoundingBoxLeft === 'number' &&
    typeof metrics.actualBoundingBoxRight === 'number' &&
    metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight > 0
  ) {
    x = centerX + (metrics.actualBoundingBoxLeft - metrics.actualBoundingBoxRight) / 2;
  }

  return { x, y, useAlphabetic: true };
}

/**
 * Renders a single numbered box and its badge onto a 2D context in image coordinates.
 */
export function renderBoxAndBadge(
  ctx: CanvasRenderingContext2D,
  box: NumberedBox,
  label: string,
  options?: { isDraft?: boolean },
): void {
  const measure = createCanvasTextMeasurer(ctx);
  const badge = computeBadgeLayout(box, label, measure);

  ctx.save();
  if (options?.isDraft) {
    ctx.globalAlpha = 0.88;
  }

  // 1. Draw rectangular box outline
  if (box.style.strokeWidth > 0) {
    traceRoundedRect(
      ctx,
      box.x,
      box.y,
      box.width,
      box.height,
      box.style.borderRadius,
    );
    ctx.strokeStyle = box.style.color;
    ctx.lineWidth = box.style.strokeWidth;
    ctx.lineJoin = box.style.borderRadius > 0 ? 'round' : 'miter';
    ctx.stroke();
  }

  // 2. Draw solid filled number badge
  traceRoundedRect(
    ctx,
    badge.x,
    badge.y,
    badge.width,
    badge.height,
    badge.radius,
  );
  ctx.fillStyle = box.style.color;
  ctx.fill();

  // 3. Draw bold centered step label
  ctx.font = buildBadgeFont(badge.fontSize);
  ctx.fillStyle = badge.textColor;
  ctx.textAlign = 'center';
  // Measure with 'alphabetic' baseline BEFORE calling measureText so
  // actualBoundingBoxAscent and actualBoundingBoxDescent match the draw baseline!
  ctx.textBaseline = 'alphabetic';

  const metrics = ctx.measureText(label);
  const origin = computeOpticalTextOrigin(badge.textX, badge.textY, metrics);
  if (!origin.useAlphabetic) {
    ctx.textBaseline = 'middle';
  }
  ctx.fillText(label, origin.x, origin.y);

  ctx.restore();
}

/**
 * Draws selection highlight and 8 crisp resize handles in image coordinates, scaled inversely with `zoom`.
 */
export function renderSelectionOverlay(
  ctx: CanvasRenderingContext2D,
  box: NumberedBox,
  zoom: number,
): void {
  const invZoom = 1 / Math.max(zoom, 0.05);
  const halfStroke = box.style.strokeWidth / 2;
  const pad = 2 * invZoom;

  ctx.save();

  // Subtle dashed selection outline around outer box bounds
  ctx.strokeStyle = '#3B82F6';
  ctx.lineWidth = 1.5 * invZoom;
  ctx.setLineDash([5 * invZoom, 4 * invZoom]);
  ctx.strokeRect(
    box.x - halfStroke - pad,
    box.y - halfStroke - pad,
    box.width + box.style.strokeWidth + pad * 2,
    box.height + box.style.strokeWidth + pad * 2,
  );
  ctx.setLineDash([]);

  // 8 interactive resize handles
  const handles = getResizeHandlePositions(box);
  const handleSize = 8 * invZoom;
  const halfHandle = handleSize / 2;

  (Object.keys(handles) as ResizeHandle[]).forEach((key) => {
    const pt = handles[key];
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = 1.75 * invZoom;
    ctx.fillRect(pt.x - halfHandle, pt.y - halfHandle, handleSize, handleSize);
    ctx.strokeRect(pt.x - halfHandle, pt.y - halfHandle, handleSize, handleSize);
  });

  ctx.restore();
}

export interface RenderedExportResult {
  pngDataUrl: string;
  width: number;
  height: number;
  expanded: boolean;
}

/**
 * Renders the full-resolution annotated image onto an offscreen canvas and returns a lossless PNG data URL.
 */
export function renderExportPngDataUrl(
  image: HTMLImageElement,
  boxes: readonly NumberedBox[],
  startNumber: number,
  autoExpand: boolean,
): RenderedExportResult {
  const probeCanvas = document.createElement('canvas');
  const probeCtx = probeCanvas.getContext('2d');
  if (!probeCtx) {
    throw new Error('Gagal membuat konteks kanvas untuk ekspor.');
  }

  const measure = createCanvasTextMeasurer(probeCtx);
  const bounds = computeExportBounds(
    image.naturalWidth,
    image.naturalHeight,
    boxes,
    startNumber,
    autoExpand,
    measure,
  );

  const canvas = document.createElement('canvas');
  canvas.width = bounds.width;
  canvas.height = bounds.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal menginisialisasi kanvas ekspor.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.save();
  ctx.translate(bounds.offsetX, bounds.offsetY);
  ctx.drawImage(image, 0, 0, image.naturalWidth, image.naturalHeight);

  boxes.forEach((box, index) => {
    const label = getDisplayLabel(box, index, startNumber);
    renderBoxAndBadge(ctx, box, label);
  });
  ctx.restore();

  return {
    pngDataUrl: canvas.toDataURL('image/png'),
    width: bounds.width,
    height: bounds.height,
    expanded: bounds.expanded,
  };
}
