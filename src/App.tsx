import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccountMenu } from './components/AccountMenu';
import { DayEditorSheet } from './components/DayEditorSheet';
import { Timeline } from './components/Timeline';
import { createAuthApi } from './lib/auth';
import type { AuthApi, AuthUser } from './lib/auth';
import { addDays, getTodayIso, msUntilNextMidnight } from './lib/dates';
import { createBrowserDayRepository } from './lib/repository';
import type { DayRecordMap, DayRepository } from './lib/repository';
import { DEFAULT_DAY_HEIGHT } from './lib/zoom';

export interface AppProps {
  repository?: DayRepository;
  todayIso?: string;
  auth?: AuthApi;
}

export function App({ repository: providedRepo, todayIso: providedToday, auth: providedAuth }: AppProps) {
  const auth = useMemo(() => providedAuth ?? createAuthApi(), [providedAuth]);
  const [user, setUser] = useState<AuthUser | null>(null);

  // Restores an existing session; makes no request when the visitor never signed in.
  useEffect(() => {
    let cancelled = false;
    void auth.restore().then((restored) => {
      if (!cancelled) setUser(restored);
    });
    return () => {
      cancelled = true;
    };
  }, [auth]);

  const [currentIso, setCurrentIso] = useState(() => getTodayIso());
  const todayIso = providedToday ?? currentIso;
  const repository = useMemo(
    () => providedRepo ?? createBrowserDayRepository(),
    [providedRepo],
  );

  // Keep "Today" correct while the app stays open: refresh at local midnight and on refocus.
  useEffect(() => {
    if (providedToday) return;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      setCurrentIso(getTodayIso());
      clearTimeout(timer);
      timer = setTimeout(refresh, msUntilNextMidnight() + 1000);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    timer = setTimeout(refresh, msUntilNextMidnight() + 1000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [providedToday]);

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

  const handleLoadRangeChange = useCallback((startIso: string, endIso: string) => {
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
            <AccountMenu api={auth} user={user} onUserChange={setUser} />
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
        onLoadRangeChange={handleLoadRangeChange}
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
