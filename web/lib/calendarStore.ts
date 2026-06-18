'use client';

import { useState, useEffect, useCallback } from 'react';

export const CALENDAR_KEY = 'war-room-calendar-v1';

export type CalendarEventType = 'task' | 'note' | 'time-block' | 'reminder' | 'event';
export type ReminderStatus  = 'pending' | 'shown' | 'missed' | 'dismissed';

export interface CalendarEvent {
  id: string;
  title: string;
  date: string;       // YYYY-MM-DD
  startTime?: string; // HH:MM
  endTime?: string;
  type: CalendarEventType;
  sourceId?: string;
  sourceType?: 'task' | 'daily-log' | 'manual';
  priority?: 'high' | 'medium' | 'low';
  completed?: boolean;
  notes?: string;
  remindAt?: string;           // ISO timestamp
  reminderStatus?: ReminderStatus;
  createdAt: string;
  updatedAt: string;
}

function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function readLS<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined') return null;
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch { return null; }
}

export function getCalendarEvents(): CalendarEvent[] {
  return readLS<CalendarEvent[]>(CALENDAR_KEY) ?? [];
}

export function useCalendar() {
  const [events, setEvents]   = useState<CalendarEvent[]>([]);
  const [loaded, setLoaded]   = useState(false);

  useEffect(() => {
    setEvents(readLS<CalendarEvent[]>(CALENDAR_KEY) ?? []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(CALENDAR_KEY, JSON.stringify(events));
  }, [events, loaded]);

  const addEvent = useCallback(
    (partial: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'>): CalendarEvent => {
      const event: CalendarEvent = {
        ...partial,
        id: uid(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setEvents(prev => [event, ...prev]);
      return event;
    },
    []
  );

  const updateEvent = useCallback((id: string, patch: Partial<CalendarEvent>) => {
    setEvents(prev =>
      prev.map(e => e.id === id ? { ...e, ...patch, updatedAt: new Date().toISOString() } : e)
    );
  }, []);

  const deleteEvent = useCallback((id: string) => {
    setEvents(prev => prev.filter(e => e.id !== id));
  }, []);

  const toggleEvent = useCallback((id: string) => {
    setEvents(prev =>
      prev.map(e =>
        e.id === id ? { ...e, completed: !e.completed, updatedAt: new Date().toISOString() } : e
      )
    );
  }, []);

  return { events, loaded, addEvent, updateEvent, deleteEvent, toggleEvent };
}
