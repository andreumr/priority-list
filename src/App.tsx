import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccountMenu } from './components/AccountMenu';
import { DayEditorSheet } from './components/DayEditorSheet';
import { SyncStatusBadge } from './components/SyncStatusBadge';
import { Timeline } from './components/Timeline';
import { createAgentTokensApi } from './lib/agentTokens';
import type { AgentTokensApi } from './lib/agentTokens';
import { createAuthApi } from './lib/auth';
import type { AuthApi, AuthUser } from './lib/auth';
import { addDays, getTodayIso, msUntilNextMidnight } from './lib/dates';
import { createBrowserDayRepository } from './lib/repository';
import type { DayRecordMap, DayRepository, SyncableDayRepository } from './lib/repository';
import { applyTheme, readThemePreference, saveThemePreference, watchSystemTheme } from './lib/theme';
import type { ThemePreference } from './lib/theme';
import { createSyncApi, createSyncEngine } from './lib/sync';
import type { SyncApi, SyncEngine, SyncStatus } from './lib/sync';
import { DEFAULT_DAY_HEIGHT } from './lib/zoom';

export interface AppProps {
  repository?: DayRepository;
  todayIso?: string;
  auth?: AuthApi;
  syncApi?: SyncApi;
  agentTokensApi?: AgentTokensApi;
}

export function App({
  repository: providedRepo,
  todayIso: providedToday,
  auth: providedAuth,
  syncApi: providedSyncApi,
  agentTokensApi: providedAgentTokensApi,
}: AppProps) {
  const auth = useMemo(() => providedAuth ?? createAuthApi(), [providedAuth]);
  const agentTokensApi = useMemo(() => providedAgentTokensApi ?? createAgentTokensApi(), [providedAgentTokensApi]);
  const [user, setUser] = useState<AuthUser | null>(null);

  // Theme: the saved choice (or the device setting) is applied, and followed live while on "System".
  const [themePreference, setThemePreference] = useState<ThemePreference>(() => readThemePreference());
  useEffect(() => {
    applyTheme(themePreference);
    if (themePreference !== 'system') return;
    return watchSystemTheme(() => applyTheme('system'));
  }, [themePreference]);
  const chooseTheme = useCallback((preference: ThemePreference) => {
    saveThemePreference(preference);
    setThemePreference(preference);
  }, []);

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

  // Load the visible window, and reload whenever the repository changes (local edits or
  // records applied by sync from another device).
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void repository.loadRange(loadedRange.startIso, loadedRange.endIso).then((loaded) => {
        if (!cancelled) setRecords(loaded);
      });
    };
    load();
    const unsubscribe = repository.subscribe(load);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [repository, loadedRange]);

  // Background sync, only while signed in. The UI keeps using the local repository.
  const syncApi = useMemo(() => providedSyncApi ?? createSyncApi(), [providedSyncApi]);
  const syncStore = (repository as Partial<SyncableDayRepository>).sync;
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('signed-out');
  const engineRef = useRef<SyncEngine | null>(null);
  const userId = user?.id ?? null;
  const userEmail = user?.email ?? null;

  useEffect(() => {
    if (!userId) {
      setSyncStatus('signed-out');
      return;
    }
    if (!syncStore) {
      // Browser storage that cannot hold sync metadata (e.g. IndexedDB blocked).
      setSyncStatus('error');
      return;
    }
    const engine = createSyncEngine({
      store: syncStore,
      api: syncApi,
      confirmAccountSwitch: async () =>
        window.confirm(
          `This device has entries from a different account. Merge them into ${userEmail ?? 'this account'}?`,
        ),
      onUnauthorized: () => setUser(null),
    });
    engineRef.current = engine;
    const unsubscribe = engine.subscribe(setSyncStatus);
    const trigger = () => engine.requestSync();
    const onVisible = () => {
      if (document.visibilityState === 'visible') engine.requestSync();
    };
    window.addEventListener('online', trigger);
    document.addEventListener('visibilitychange', onVisible);
    void engine.start(userId).then((accepted) => {
      if (!accepted) void auth.signOut().finally(() => setUser(null));
    });
    return () => {
      window.removeEventListener('online', trigger);
      document.removeEventListener('visibilitychange', onVisible);
      unsubscribe();
      engine.stop();
      engineRef.current = null;
    };
  }, [userId, userEmail, syncStore, syncApi, auth]);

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
      engineRef.current?.requestSync();
    },
    [repository],
  );

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-topbar">
          <div className="app-brand">
            <img className="app-mark" src="/favicon.svg" alt="" width="24" height="24" />
            <h1 className="app-title">Priority Calendar</h1>
          </div>
          <div className="app-actions">
            <SyncStatusBadge status={syncStatus} onSync={() => engineRef.current?.syncNow()} />
            <button
              type="button"
              className="today-button"
              onClick={() => setScrollToTodaySignal((n) => n + 1)}
            >
              Today
            </button>
            <AccountMenu
              api={auth}
              user={user}
              onUserChange={setUser}
              agentTokens={agentTokensApi}
              appearance={{ value: themePreference, onChange: chooseTheme }}
              onAccountDeleted={async () => {
                // The account is gone: forget the sync binding but keep every local entry.
                await engineRef.current?.forgetAccount();
              }}
            />
          </div>
        </div>
        <div className="column-headers" aria-hidden="true">
          <span>Day</span>
          <span>Due / Events</span>
          <span>Priority</span>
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
