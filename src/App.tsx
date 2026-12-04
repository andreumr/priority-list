import { useCallback, useEffect, useMemo, useState } from 'react';
import { DayEditorSheet } from './components/DayEditorSheet';
import { Timeline } from './components/Timeline';
import { addDays, getTodayIso } from './lib/dates';
import { createBrowserDayRepository } from './lib/repository';
import type { DayRecordMap, DayRepository } from './lib/repository';
import { DEFAULT_DAY_HEIGHT } from './lib/zoom';

export interface AppProps {
  repository?: DayRepository;
  todayIso?: string;
}

export function App({ repository: providedRepo, todayIso: providedToday }: AppProps) {
  const todayIso = useMemo(() => providedToday ?? getTodayIso(), [providedToday]);
  const repository = useMemo(
    () => providedRepo ?? createBrowserDayRepository(),
    [providedRepo],
  );

  const [records, setRecords] = useState<DayRecordMap>({});
  const [dayHeight, setDayHeight] = useState(DEFAULT_DAY_HEIGHT);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [scrollToTodaySignal, setScrollToTodaySignal] = useState(0);
  const [loadedRange, setLoadedRange] = useState(() => ({
    startIso: addDays(todayIso, -60),
    endIso: addDays(todayIso, 180),
  }));

  useEffect(() => {
    let cancelled = false;
    repository.loadRange(loadedRange.startIso, loadedRange.endIso).then((loaded) => {
      if (!cancelled) {
        setRecords(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [repository, loadedRange]);

  const handleRangeChange = useCallback((startIso: string, endIso: string) => {
    setLoadedRange((prev) => {
      if (prev.startIso === startIso && prev.endIso === endIso) return prev;
      return { startIso, endIso };
    });
  }, []);

  const handleSaveDay = useCallback(
    async (dateIso: string, dueItems: string[], priorities: string[]) => {
      const saved = await repository.saveDay({
        date: dateIso,
        dueItems,
        priorities,
      });
      setRecords((prev) => {
        const next = { ...prev };
        if (saved) {
          next[dateIso] = saved;
        } else {
          delete next[dateIso];
        }
        return next;
      });
    },
    [repository],
  );

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-topbar">
          <h1 className="app-title">Priority Calendar</h1>
          <div className="app-actions">
            <button
              type="button"
              className="today-button"
              onClick={() => setScrollToTodaySignal((n) => n + 1)}
            >
              Today
            </button>
          </div>
        </div>
        <div className="column-headers" aria-hidden="true">
          <span>Day</span>
          <span>Due / Events</span>
          <span className="column-header-priority">Priority</span>
        </div>
      </header>

      <Timeline
        todayIso={todayIso}
        records={records}
        dayHeight={dayHeight}
        onDayHeightChange={setDayHeight}
        onSelectDay={setSelectedDate}
        scrollToTodaySignal={scrollToTodaySignal}
        onRangeChange={handleRangeChange}
      />

      {selectedDate && (
        <DayEditorSheet
          dateIso={selectedDate}
          isToday={selectedDate === todayIso}
          record={records[selectedDate]}
          onSave={(dueItems, priorities) =>
            void handleSaveDay(selectedDate, dueItems, priorities)
          }
          onClose={() => setSelectedDate(null)}
        />
      )}
    </div>
  );
}
