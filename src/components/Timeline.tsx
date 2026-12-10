import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { addDays, diffDays, formatDayLabel, generateDateRange } from '../lib/dates';
import type { DayRecordMap } from '../lib/repository';
import {
  clampDayHeight,
  computeAnchoredScrollTop,
  computePinchZoom,
  getTouchDistance,
  getTouchMidpointY,
  getZoomMode,
} from '../lib/zoom';
import { describeDay } from '../lib/describeDay';
import { OVERSCAN_VIEWPORTS, computeLoadRange, computeVisibleWindow } from '../lib/window';
import './Timeline.css';

const INITIAL_PAST_DAYS = 60;
const INITIAL_FUTURE_DAYS = 180;
const CHUNK_DAYS = 60;
const EXTEND_THRESHOLD_ROWS = 12;

export interface TimelineProps {
  todayIso: string;
  records: DayRecordMap;
  dayHeight: number;
  onDayHeightChange: (nextHeight: number) => void;
  onSelectDay: (iso: string) => void;
  scrollToTodaySignal: number;
  /** Reports the date window (visible rows plus buffer) whose records should be loaded. */
  onLoadRangeChange?: (startIso: string, endIso: string) => void;
}

export function Timeline({
  todayIso,
  records,
  dayHeight,
  onDayHeightChange,
  onSelectDay,
  scrollToTodaySignal,
  onLoadRangeChange,
}: TimelineProps) {
  const [rangeStart, setRangeStart] = useState(() => addDays(todayIso, -INITIAL_PAST_DAYS));
  const [rangeEnd, setRangeEnd] = useState(() => addDays(todayIso, INITIAL_FUTURE_DAYS));

  const [metrics, setMetrics] = useState({ scrollTop: 0, viewportHeight: 0 });

  const viewportRef = useRef<HTMLElement>(null);
  const didInitialScrollRef = useRef(false);
  const lastScrollSignalRef = useRef(scrollToTodaySignal);
  const pendingPrependDeltaRef = useRef(0);
  const pendingZoomScrollTopRef = useRef<number | null>(null);
  const dayHeightRef = useRef(dayHeight);
  dayHeightRef.current = dayHeight;

  const pinchStateRef = useRef<{
    active: boolean;
    startDistance: number;
    startHeight: number;
  }>({ active: false, startDistance: 0, startHeight: dayHeight });

  const days = useMemo(() => {
    const count = diffDays(rangeStart, rangeEnd) + 1;
    return generateDateRange(rangeStart, count);
  }, [rangeStart, rangeEnd]);

  const syncMetrics = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const next = {
      scrollTop: viewport.scrollTop,
      // jsdom and not-yet-laid-out viewports report 0; fall back to the window height.
      viewportHeight: viewport.clientHeight || window.innerHeight,
    };
    setMetrics((prev) =>
      prev.scrollTop === next.scrollTop && prev.viewportHeight === next.viewportHeight
        ? prev
        : next,
    );
  }, []);

  const visibleWindow = computeVisibleWindow({
    scrollTop: metrics.scrollTop,
    viewportHeight: metrics.viewportHeight || (typeof window === 'undefined' ? 0 : window.innerHeight),
    rowHeight: dayHeight,
    totalRows: days.length,
    overscanRows: Math.max(
      1,
      Math.ceil(
        (OVERSCAN_VIEWPORTS * (metrics.viewportHeight || window.innerHeight)) / dayHeight,
      ),
    ),
  });
  const renderedDays = days.slice(visibleWindow.first, visibleWindow.last + 1);
  const firstRenderedIso = renderedDays[0];
  const lastRenderedIso = renderedDays[renderedDays.length - 1];

  const loadRange =
    firstRenderedIso && lastRenderedIso
      ? computeLoadRange(firstRenderedIso, lastRenderedIso, renderedDays.length)
      : null;
  const loadStart = loadRange?.startIso;
  const loadEnd = loadRange?.endIso;
  useEffect(() => {
    if (loadStart && loadEnd) onLoadRangeChange?.(loadStart, loadEnd);
  }, [loadStart, loadEnd, onLoadRangeChange]);

  useEffect(() => {
    window.addEventListener('resize', syncMetrics);
    return () => window.removeEventListener('resize', syncMetrics);
  }, [syncMetrics]);

  // Initial launch auto-scroll to Today + explicit "Today" button scroll.
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const isInitial = !didInitialScrollRef.current;
    const isExplicitTrigger = scrollToTodaySignal !== lastScrollSignalRef.current;
    lastScrollSignalRef.current = scrollToTodaySignal;

    if (isInitial || isExplicitTrigger) {
      const todayIndex = diffDays(rangeStart, todayIso);
      if (todayIndex >= 0) {
        viewport.scrollTop = todayIndex * dayHeightRef.current;
      }
      didInitialScrollRef.current = true;
      syncMetrics();
    }
  }, [scrollToTodaySignal, todayIso, rangeStart, syncMetrics]);

  // Compensate scrollTop when earlier days are prepended above the viewport.
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || pendingPrependDeltaRef.current === 0) return;
    viewport.scrollTop += pendingPrependDeltaRef.current;
    pendingPrependDeltaRef.current = 0;
    syncMetrics();
  }, [rangeStart, syncMetrics]);

  // Apply anchored scrollTop after dayHeight updates in the DOM.
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || pendingZoomScrollTopRef.current === null) return;
    viewport.scrollTop = pendingZoomScrollTopRef.current;
    pendingZoomScrollTopRef.current = null;
    syncMetrics();
  }, [dayHeight, syncMetrics]);

  // Attach native non-passive touch & ctrl+wheel listeners for pinch-to-zoom.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinchStateRef.current = {
          active: true,
          startDistance: getTouchDistance(e.touches[0], e.touches[1]),
          startHeight: dayHeightRef.current,
        };
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStateRef.current.active) {
        e.preventDefault();
        const rect = viewport.getBoundingClientRect();
        const anchorY = getTouchMidpointY(e.touches[0], e.touches[1]) - rect.top;
        const currentDistance = getTouchDistance(e.touches[0], e.touches[1]);
        const { nextHeight, nextScrollTop } = computePinchZoom({
          startHeight: pinchStateRef.current.startHeight,
          currentHeight: dayHeightRef.current,
          startDistance: pinchStateRef.current.startDistance,
          currentDistance,
          anchorY,
          scrollTop: viewport.scrollTop,
        });
        if (nextHeight !== dayHeightRef.current) {
          pendingZoomScrollTopRef.current = nextScrollTop;
          onDayHeightChange(nextHeight);
        }
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchStateRef.current.active = false;
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const anchorY = e.clientY - rect.top;
      const step = -e.deltaY * 0.25;
      const nextHeight = clampDayHeight(dayHeightRef.current + step);
      if (nextHeight !== dayHeightRef.current) {
        pendingZoomScrollTopRef.current = computeAnchoredScrollTop(
          viewport.scrollTop,
          anchorY,
          dayHeightRef.current,
          nextHeight,
        );
        onDayHeightChange(nextHeight);
      }
    };

    viewport.addEventListener('touchstart', handleTouchStart, { passive: true });
    viewport.addEventListener('touchmove', handleTouchMove, { passive: false });
    viewport.addEventListener('touchend', handleTouchEnd, { passive: true });
    viewport.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    viewport.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      viewport.removeEventListener('touchstart', handleTouchStart);
      viewport.removeEventListener('touchmove', handleTouchMove);
      viewport.removeEventListener('touchend', handleTouchEnd);
      viewport.removeEventListener('touchcancel', handleTouchEnd);
      viewport.removeEventListener('wheel', handleWheel);
    };
  }, [onDayHeightChange]);

  const handleScroll = () => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    syncMetrics();
    const thresholdPx = EXTEND_THRESHOLD_ROWS * dayHeightRef.current;

    if (viewport.scrollTop < thresholdPx) {
      pendingPrependDeltaRef.current += CHUNK_DAYS * dayHeightRef.current;
      setRangeStart((prev) => addDays(prev, -CHUNK_DAYS));
    }

    if (viewport.scrollHeight > 0) {
      const distanceToBottom =
        viewport.scrollHeight - (viewport.scrollTop + viewport.clientHeight);
      if (distanceToBottom < thresholdPx) {
        setRangeEnd((prev) => addDays(prev, CHUNK_DAYS));
      }
    }
  };

  const zoomMode = getZoomMode(dayHeight);
  const timelineStyle = {
    '--day-height': `${dayHeight}px`,
  } as CSSProperties;

  return (
    <main
      ref={viewportRef}
      className={`timeline-viewport timeline-mode-${zoomMode}`}
      style={timelineStyle}
      aria-label="Downwards priority timeline"
      data-day-height={dayHeight}
      data-zoom-mode={zoomMode}
      onScroll={handleScroll}
    >
      <div
        className="timeline-list"
        data-total-days={days.length}
        style={{
          paddingTop: `${visibleWindow.first * dayHeight}px`,
          paddingBottom: `${Math.max(0, days.length - 1 - visibleWindow.last) * dayHeight}px`,
        }}
      >
        {renderedDays.map((iso) => {
          const label = formatDayLabel(iso);
          const isToday = iso === todayIso;
          const record = records[iso];
          const dueItems = record?.dueItems ?? [];
          const priorities = record?.priorities ?? [];

          const rowClassNames = [
            'day-row',
            label.isWeekend ? 'day-row-weekend' : '',
            isToday ? 'day-row-today' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <button
              key={iso}
              type="button"
              className={rowClassNames}
              data-date={iso}
              data-today={isToday ? 'true' : undefined}
              style={{ height: `${dayHeight}px` }}
              aria-label={describeDay(iso, dueItems, priorities, isToday)}
              aria-current={isToday ? 'date' : undefined}
              onClick={() => onSelectDay(iso)}
            >
              <span className="day-date-col">
                <span className="day-weekday">{label.weekday}</span>{' '}
                <span className="day-dm">{label.dayMonth}</span>
              </span>

              <span className="day-due-col">
                <span className="entry-list">
                  {dueItems.map((item, idx) => (
                    <span key={`${iso}-due-${idx}`} className="entry-item entry-due">
                      {item}
                    </span>
                  ))}
                </span>
              </span>

              <span className="day-priority-col">
                <span className="entry-list">
                  {priorities.map((item, idx) => (
                    <span key={`${iso}-pri-${idx}`} className="entry-item entry-priority">
                      {item}
                    </span>
                  ))}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </main>
  );
}
