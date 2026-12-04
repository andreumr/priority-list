import {
  MAX_DAY_HEIGHT,
  MIN_DAY_HEIGHT,
  clampDayHeight,
  computeAnchoredScrollTop,
  computePinchZoom,
  getZoomMode,
} from './zoom';

describe('zoom calculations', () => {
  it('clamps dayHeight within [MIN_DAY_HEIGHT, MAX_DAY_HEIGHT]', () => {
    expect(clampDayHeight(10)).toBe(MIN_DAY_HEIGHT);
    expect(clampDayHeight(300)).toBe(MAX_DAY_HEIGHT);
    expect(clampDayHeight(72.4)).toBe(72);
  });

  it('derives zoom modes accurately across thresholds', () => {
    expect(getZoomMode(36)).toBe('ultra-compact');
    expect(getZoomMode(68)).toBe('compact');
    expect(getZoomMode(76)).toBe('expanded');
    expect(getZoomMode(120)).toBe('expanded');
  });

  it('scales dayHeight on pinch and anchors scrollTop to pinch midpoint', () => {
    // Anchor at y=200 with scrollTop=400 and height=60 -> day index = (400+200)/60 = 10
    // Pinching 2x doubles height to 120 -> 10 * 120 - 200 = 1000
    const res = computePinchZoom({
      startHeight: 60,
      currentHeight: 60,
      startDistance: 100,
      currentDistance: 200,
      anchorY: 200,
      scrollTop: 400,
    });
    expect(res.nextHeight).toBe(120);
    expect(res.nextScrollTop).toBe(1000);
  });

  it('never returns negative scrollTop when zooming out near the top', () => {
    const nextScroll = computeAnchoredScrollTop(20, 150, 100, 40);
    expect(nextScroll).toBe(0);
  });
});
