import { describe, expect, it } from 'vitest';
import {
  applyResizeHandle,
  computeBadgeLayout,
  computeExportBounds,
  getAutoContrastColor,
  getDisplayLabel,
  hitTestBox,
  hitTestResizeHandle,
  normalizeRect,
} from './geometry';
import {
  BADGE_ANCHOR_GRID,
  DEFAULT_BOX_STYLE,
  type BadgePlacement,
  type NumberedBox,
} from './types';

function makeBox(overrides: Partial<NumberedBox> = {}): NumberedBox {
  return {
    id: 'box-1',
    x: 100,
    y: 200,
    width: 300,
    height: 80,
    customLabel: null,
    style: { ...DEFAULT_BOX_STYLE },
    ...overrides,
  };
}

describe('geometry.ts', () => {
  it('computes high-contrast text color automatically', () => {
    expect(getAutoContrastColor('#E51919')).toBe('#FFFFFF');
    expect(getAutoContrastColor('#111827')).toBe('#FFFFFF');
    expect(getAutoContrastColor('#2563EB')).toBe('#FFFFFF');
    expect(getAutoContrastColor('#FACC15')).toBe('#111827');
    expect(getAutoContrastColor('#FFFFFF')).toBe('#111827');
  });

  it('normalizes drag gestures in any direction', () => {
    expect(normalizeRect({ x: 300, y: 250 }, { x: 100, y: 50 })).toEqual({
      x: 100,
      y: 50,
      width: 200,
      height: 200,
    });
  });

  it('places default top-right outside badge flush with top-right outer border like reference image', () => {
    const box = makeBox({
      x: 100,
      y: 200,
      width: 300,
      height: 80,
      style: {
        ...DEFAULT_BOX_STYLE,
        strokeWidth: 4,
        badgeAnchor: 'top-right',
        badgePlacement: 'outside',
        badgeShape: 'square',
        badgeFontSize: 20,
      },
    });
    const layout = computeBadgeLayout(box, '1');
    const outerRight = 100 + 300 + 2; // x + width + strokeWidth/2
    const outerTop = 200 - 2; // y - strokeWidth/2

    expect(layout.radius).toBe(0);
    expect(layout.width).toBe(layout.height); // single digit forms a clean square
    expect(layout.x + layout.width).toBeCloseTo(outerRight, 3);
    expect(layout.y + layout.height).toBeCloseTo(outerTop + 0.5, 3);
    expect(layout.textColor).toBe('#FFFFFF');
  });

  it('produces valid finite layouts for all 9 anchors x 3 placements', () => {
    const placements: BadgePlacement[] = ['outside', 'on-border', 'inside'];
    for (const placement of placements) {
      for (const anchor of BADGE_ANCHOR_GRID) {
        const box = makeBox({
          style: {
            ...DEFAULT_BOX_STYLE,
            badgeAnchor: anchor,
            badgePlacement: placement,
          },
        });
        const layout = computeBadgeLayout(box, '12');
        expect(Number.isFinite(layout.x)).toBe(true);
        expect(Number.isFinite(layout.y)).toBe(true);
        expect(layout.width).toBeGreaterThanOrEqual(layout.height);
      }
    }
  });

  it('centers badge when anchor is center regardless of placement', () => {
    const box = makeBox({
      x: 50,
      y: 100,
      width: 200,
      height: 100,
      style: {
        ...DEFAULT_BOX_STYLE,
        badgeAnchor: 'center',
        badgePlacement: 'outside',
      },
    });
    const layout = computeBadgeLayout(box, '3');
    expect(layout.textX).toBeCloseTo(150, 3);
    expect(layout.textY).toBeCloseTo(150, 3);
  });

  it('computes rounded and circle badge radii cleanly', () => {
    const circleBox = makeBox({
      style: { ...DEFAULT_BOX_STYLE, badgeShape: 'circle' },
    });
    const circleLayout = computeBadgeLayout(circleBox, '1');
    expect(circleLayout.radius).toBeCloseTo(circleLayout.height / 2, 3);

    const roundedBox = makeBox({
      style: { ...DEFAULT_BOX_STYLE, badgeShape: 'rounded' },
    });
    const roundedLayout = computeBadgeLayout(roundedBox, '1');
    expect(roundedLayout.radius).toBeGreaterThan(0);
    expect(roundedLayout.radius).toBeLessThan(roundedLayout.height / 2);
  });

  it('expands export bounds when a top-edge badge protrudes outside the image', () => {
    const topEdgeBox = makeBox({
      x: 20,
      y: 4,
      width: 200,
      height: 60,
      style: {
        ...DEFAULT_BOX_STYLE,
        badgeAnchor: 'top-right',
        badgePlacement: 'outside',
        badgeFontSize: 24,
      },
    });

    const expanded = computeExportBounds(400, 800, [topEdgeBox], 1, true);
    expect(expanded.expanded).toBe(true);
    expect(expanded.offsetY).toBeGreaterThan(0);
    expect(expanded.height).toBe(800 + expanded.offsetY);

    const unexpanded = computeExportBounds(400, 800, [topEdgeBox], 1, false);
    expect(unexpanded.expanded).toBe(false);
    expect(unexpanded.width).toBe(400);
    expect(unexpanded.height).toBe(800);
    expect(unexpanded.offsetX).toBe(0);
    expect(unexpanded.offsetY).toBe(0);
  });

  it('hit tests nested boxes favoring smaller interior box, badges, and handles', () => {
    const outer = makeBox({ id: 'outer', x: 50, y: 50, width: 400, height: 300 });
    const inner = makeBox({ id: 'inner', x: 150, y: 120, width: 100, height: 60 });

    // Point inside both boxes selects smaller inner box
    const hit = hitTestBox({ x: 200, y: 150 }, [outer, inner], 1, 1, true);
    expect(hit?.id).toBe('inner');

    // Point on outer box's badge selects outer box even when includeInterior is false
    const outerBadge = computeBadgeLayout(outer, '1');
    const badgeHit = hitTestBox(
      { x: outerBadge.textX, y: outerBadge.textY },
      [outer, inner],
      1,
      1,
      false,
    );
    expect(badgeHit?.id).toBe('outer');

    // Handle hit test
    expect(hitTestResizeHandle({ x: 50, y: 50 }, outer, 1)).toBe('nw');
    expect(hitTestResizeHandle({ x: 450, y: 350 }, outer, 1)).toBe('se');
  });

  it('clamps minimum box size during resize handle drag', () => {
    const resized = applyResizeHandle(
      { x: 100, y: 100, width: 50, height: 50 },
      'nw',
      200,
      200,
      12,
    );
    expect(resized.width).toBe(12);
    expect(resized.height).toBe(12);
    expect(resized.x).toBe(138);
    expect(resized.y).toBe(138);
  });

  it('resolves display labels respecting customLabel and startNumber', () => {
    expect(getDisplayLabel({ customLabel: null }, 0, 1)).toBe('1');
    expect(getDisplayLabel({ customLabel: null }, 2, 5)).toBe('7');
    expect(getDisplayLabel({ customLabel: '2a' }, 1, 1)).toBe('2a');
    expect(getDisplayLabel({ customLabel: '   ' }, 1, 1)).toBe('2');
  });
});
