import { fireEvent, render, screen } from '@testing-library/react';
import { Timeline } from './Timeline';
import type { DayRecordMap } from '../lib/repository';
import { MIN_DAY_HEIGHT } from '../lib/zoom';

describe('Timeline', () => {
  const todayIso = '2026-12-30';
  const records: DayRecordMap = {
    '2026-12-30': {
      date: '2026-12-30',
      dueItems: ['- APA Problemes 3', '- LI Practica 5', '~ Seguiment TFG?'],
      priorities: ['TFG', 'LI estudiar'],
      updatedAt: 1000,
    },
    '2027-01-01': {
      date: '2027-01-01',
      dueItems: [],
      priorities: ["CAP D'ANY"],
      updatedAt: 1000,
    },
  };

  it('renders continuous DD/MM rollover across year boundary with identical uniform row height', () => {
    render(
      <Timeline
        todayIso={todayIso}
        records={records}
        dayHeight={68}
        onDayHeightChange={() => {}}
        onSelectDay={() => {}}
        scrollToTodaySignal={0}
      />,
    );

    const dec31 = screen.getByRole('button', { name: /thursday 31 december/i });
    const jan01 = screen.getByRole('button', { name: /friday 1 january/i });
    const busyDay = screen.getByRole('button', { name: /wednesday 30 december/i });

    expect(dec31).toHaveAttribute('data-date', '2026-12-31');
    expect(jan01).toHaveAttribute('data-date', '2027-01-01');
    expect(busyDay).toHaveStyle({ height: '68px' });
    expect(dec31).toHaveStyle({ height: '68px' });
    expect(jan01).toHaveStyle({ height: '68px' });
  });

  it('highlights Today and scrolls Today into view on initial launch', () => {
    const { container } = render(
      <Timeline
        todayIso={todayIso}
        records={records}
        dayHeight={68}
        onDayHeightChange={() => {}}
        onSelectDay={() => {}}
        scrollToTodaySignal={0}
      />,
    );

    const viewport = container.querySelector('.timeline-viewport') as HTMLElement;
    const todayRow = screen.getByRole('button', { name: /wednesday 30 december/i });
    expect(todayRow).toHaveAttribute('data-today', 'true');
    // 60 past days before todayIso * 68px = 4080px
    expect(viewport.scrollTop).toBe(60 * 68);
  });

  it('extends past days and compensates scrollTop when scrolled near top', () => {
    const { container } = render(
      <Timeline
        todayIso={todayIso}
        records={records}
        dayHeight={68}
        onDayHeightChange={() => {}}
        onSelectDay={() => {}}
        scrollToTodaySignal={0}
      />,
    );

    const viewport = container.querySelector('.timeline-viewport') as HTMLElement;
    const list = container.querySelector('.timeline-list') as HTMLElement;
    const totalDays = () => Number(list.dataset.totalDays);
    const initialRowCount = totalDays();

    Object.defineProperty(viewport, 'clientHeight', { value: 700, configurable: true });
    Object.defineProperty(viewport, 'scrollHeight', {
      value: initialRowCount * 68,
      configurable: true,
    });

    viewport.scrollTop = 100;
    fireEvent.scroll(viewport);

    expect(totalDays()).toBe(initialRowCount + 60);
    // 100 + (60 * 68) = 4180
    expect(viewport.scrollTop).toBe(100 + 60 * 68);
  });

  it('renders only a bounded window of rows however far the range has been extended', () => {
    const { container } = render(
      <Timeline
        todayIso={todayIso}
        records={records}
        dayHeight={68}
        onDayHeightChange={() => {}}
        onSelectDay={() => {}}
        scrollToTodaySignal={0}
      />,
    );
    const viewport = container.querySelector('.timeline-viewport') as HTMLElement;
    const list = container.querySelector('.timeline-list') as HTMLElement;
    Object.defineProperty(viewport, 'clientHeight', { value: 700, configurable: true });

    for (let i = 0; i < 10; i += 1) {
      Object.defineProperty(viewport, 'scrollHeight', {
        value: Number(list.dataset.totalDays) * 68,
        configurable: true,
      });
      viewport.scrollTop = 100;
      fireEvent.scroll(viewport);
    }

    expect(Number(list.dataset.totalDays)).toBeGreaterThan(600);
    expect(container.querySelectorAll('.day-row').length).toBeLessThan(40);
  });

  it('reports a bounded load range instead of the whole extended range', () => {
    const onLoadRangeChange = vi.fn();
    render(
      <Timeline
        todayIso={todayIso}
        records={records}
        dayHeight={68}
        onDayHeightChange={() => {}}
        onSelectDay={() => {}}
        scrollToTodaySignal={0}
        onLoadRangeChange={onLoadRangeChange}
      />,
    );
    const [start, end] = onLoadRangeChange.mock.calls.at(-1)!;
    expect(start <= todayIso && end >= todayIso).toBe(true);
    // Far narrower than the 240-day initial range.
    const days = (new Date(end).getTime() - new Date(start).getTime()) / 86_400_000;
    expect(days).toBeLessThan(150);
  });

  it('keeps all 3 due items rendered as 3 distinct pills at minimum zoom without (+N) collapse', () => {
    render(
      <Timeline
        todayIso={todayIso}
        records={records}
        dayHeight={MIN_DAY_HEIGHT}
        onDayHeightChange={() => {}}
        onSelectDay={() => {}}
        scrollToTodaySignal={0}
      />,
    );

    const viewport = screen.getByRole('main', { name: /downwards priority timeline/i });
    expect(viewport).toHaveAttribute('data-zoom-mode', 'ultra-compact');

    const busyDay = screen.getByRole('button', { name: /wednesday 30 december/i });
    const duePills = busyDay.querySelectorAll('.entry-due');
    expect(duePills).toHaveLength(3);
    expect(busyDay.textContent).not.toMatch(/\(\+\d+\)/);
  });

  it('updates dayHeight on 2-finger pinch gestures and ctrl+wheel without exceeding bounds', () => {
    const onDayHeightChange = vi.fn();
    render(
      <Timeline
        todayIso={todayIso}
        records={records}
        dayHeight={60}
        onDayHeightChange={onDayHeightChange}
        onSelectDay={() => {}}
        scrollToTodaySignal={0}
      />,
    );

    const viewport = screen.getByRole('main', { name: /downwards priority timeline/i });
    fireEvent.touchStart(viewport, {
      touches: [
        { clientX: 100, clientY: 100 },
        { clientX: 100, clientY: 200 },
      ],
    });
    fireEvent.touchMove(viewport, {
      touches: [
        { clientX: 100, clientY: 50 },
        { clientX: 100, clientY: 250 },
      ],
    });
    expect(onDayHeightChange).toHaveBeenCalledWith(120);

    fireEvent.wheel(viewport, { ctrlKey: true, deltaY: 200, clientY: 100 });
    expect(onDayHeightChange).toHaveBeenCalledWith(MIN_DAY_HEIGHT);
  });
});
