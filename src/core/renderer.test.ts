import { describe, expect, it } from 'vitest';
import { computeOpticalTextOrigin } from './renderer';

describe('computeOpticalTextOrigin', () => {
  it('centers digit glyph ink vertically and horizontally inside a badge', () => {
    // Example: 100x100 badge centered at (50, 50), digit "1" measured at alphabetic baseline
    const metrics = {
      actualBoundingBoxAscent: 72,
      actualBoundingBoxDescent: 0,
      actualBoundingBoxLeft: 20,
      actualBoundingBoxRight: 14,
    };

    const origin = computeOpticalTextOrigin(50, 50, metrics);
    expect(origin.useAlphabetic).toBe(true);

    // Verify resulting ink bounding box is dead-center around (50, 50)
    const inkTop = origin.y - metrics.actualBoundingBoxAscent;
    const inkBottom = origin.y + metrics.actualBoundingBoxDescent;
    const inkLeft = origin.x - metrics.actualBoundingBoxLeft;
    const inkRight = origin.x + metrics.actualBoundingBoxRight;

    expect((inkTop + inkBottom) / 2).toBeCloseTo(50, 5);
    expect((inkLeft + inkRight) / 2).toBeCloseTo(50, 5);
  });

  it('falls back to middle baseline when bounding box metrics are unavailable', () => {
    const origin = computeOpticalTextOrigin(40, 60, {});
    expect(origin).toEqual({ x: 40, y: 60, useAlphabetic: false });
  });
});
