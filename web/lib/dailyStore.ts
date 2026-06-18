'use client';

import { useState, useEffect, useCallback } from 'react';
import type { DailyLog, MorningCheckIn, DailyBriefing, EndOfDayReview } from './dailyTypes';

const KEY = 'war-room-daily-logs-v1';

function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function readLS<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined') return null;
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

// Non-hook reader — for Jarvis command handlers (no React state)
export function getDailyLogsStatic(): DailyLog[] {
  return readLS<DailyLog[]>(KEY) ?? [];
}

export function getTodayDate(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
}

export function getTodayDisplay(): string {
  return new Date().toLocaleDateString('en-US', {
    timeZone: 'America/Chicago',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function useDaily() {
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLogs(readLS<DailyLog[]>(KEY) ?? []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(KEY, JSON.stringify(logs));
  }, [logs, loaded]);

  const today = getTodayDate();
  const todayLog = logs.find((l) => l.date === today) ?? null;

  const startDay = useCallback(
    (checkIn: MorningCheckIn, briefing: DailyBriefing) => {
      const existing = logs.find((l) => l.date === today);
      if (existing) {
        setLogs((prev) =>
          prev.map((l) =>
            l.id === existing.id
              ? { ...l, checkIn, briefing, dayStarted: true, updatedAt: new Date().toISOString() }
              : l
          )
        );
      } else {
        const newLog: DailyLog = {
          id: uid(),
          date: today,
          checkIn,
          briefing,
          notes: '',
          isImportant: false,
          dayStarted: true,
          dayEnded: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setLogs((prev) => [newLog, ...prev]);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [logs, today]
  );

  const updateBriefing = useCallback(
    (patch: Partial<DailyBriefing>) => {
      setLogs((prev) =>
        prev.map((l) => {
          if (l.date !== today) return l;
          return {
            ...l,
            briefing: l.briefing
              ? { ...l.briefing, ...patch, editedAt: new Date().toISOString() }
              : undefined,
            updatedAt: new Date().toISOString(),
          };
        })
      );
    },
    [today]
  );

  const endDay = useCallback(
    (review: EndOfDayReview) => {
      setLogs((prev) =>
        prev.map((l) => {
          if (l.date !== today) return l;
          return { ...l, endOfDay: review, dayEnded: true, updatedAt: new Date().toISOString() };
        })
      );
    },
    [today]
  );

  const updateLog = useCallback((id: string, patch: Partial<DailyLog>) => {
    setLogs((prev) =>
      prev.map((l) => (l.id === id ? { ...l, ...patch, updatedAt: new Date().toISOString() } : l))
    );
  }, []);

  const deleteLog = useCallback((id: string) => {
    setLogs((prev) => prev.filter((l) => l.id !== id));
  }, []);

  const duplicateLog = useCallback(
    (id: string) => {
      const source = logs.find((l) => l.id === id);
      if (!source) return;
      const newLog: DailyLog = {
        id: uid(),
        date: today,
        checkIn: source.checkIn ? { ...source.checkIn } : undefined,
        briefing: source.briefing
          ? { ...source.briefing, generatedAt: new Date().toISOString(), aiGenerated: false }
          : undefined,
        notes: source.notes,
        isImportant: false,
        dayStarted: !!source.checkIn,
        dayEnded: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setLogs((prev) => {
        const filtered = prev.filter((l) => l.date !== today);
        return [newLog, ...filtered];
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [logs, today]
  );

  const reopenDay = useCallback((id: string) => {
    setLogs((prev) =>
      prev.map((l) =>
        l.id === id ? { ...l, dayEnded: false, updatedAt: new Date().toISOString() } : l
      )
    );
  }, []);

  // ── Calendar helpers ─────────────────────────────────────────────────────────

  // Get existing log for a date, or create a minimal one
  const getOrCreateLog = useCallback(
    (date: string): DailyLog => {
      const existing = logs.find((l) => l.date === date);
      if (existing) return existing;
      const newLog: DailyLog = {
        id: uid(),
        date,
        notes: '',
        isImportant: false,
        dayStarted: false,
        dayEnded: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setLogs((prev) => [newLog, ...prev]);
      return newLog;
    },
    [logs]
  );

  const addNoteToDate = useCallback(
    (date: string, note: string) => {
      const ts = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
      setLogs((prev) => {
        const exists = prev.find((l) => l.date === date);
        if (exists) {
          return prev.map((l) =>
            l.date === date
              ? {
                  ...l,
                  calendarNotes: [...(l.calendarNotes ?? []), `[${ts}] ${note}`],
                  updatedAt: new Date().toISOString(),
                }
              : l
          );
        }
        const newLog: DailyLog = {
          id: uid(), date, notes: '', isImportant: false, dayStarted: false, dayEnded: false,
          calendarNotes: [`[${ts}] ${note}`],
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        };
        return [newLog, ...prev];
      });
    },
    []
  );

  const addPriorityToDate = useCallback(
    (date: string, priority: string) => {
      setLogs((prev) => {
        const exists = prev.find((l) => l.date === date);
        if (exists) {
          return prev.map((l) =>
            l.date === date
              ? { ...l, priorities: [...(l.priorities ?? []), priority], updatedAt: new Date().toISOString() }
              : l
          );
        }
        const newLog: DailyLog = {
          id: uid(), date, notes: '', isImportant: false, dayStarted: false, dayEnded: false,
          priorities: [priority],
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        };
        return [newLog, ...prev];
      });
    },
    []
  );

  const addBlockerToDate = useCallback(
    (date: string, blocker: string) => {
      setLogs((prev) => {
        const exists = prev.find((l) => l.date === date);
        if (exists) {
          return prev.map((l) =>
            l.date === date
              ? { ...l, blockerNotes: [...(l.blockerNotes ?? []), blocker], updatedAt: new Date().toISOString() }
              : l
          );
        }
        const newLog: DailyLog = {
          id: uid(), date, notes: '', isImportant: false, dayStarted: false, dayEnded: false,
          blockerNotes: [blocker],
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        };
        return [newLog, ...prev];
      });
    },
    []
  );

  return {
    logs,
    loaded,
    todayLog,
    startDay,
    updateBriefing,
    endDay,
    updateLog,
    deleteLog,
    duplicateLog,
    reopenDay,
    getOrCreateLog,
    addNoteToDate,
    addPriorityToDate,
    addBlockerToDate,
  };
}
