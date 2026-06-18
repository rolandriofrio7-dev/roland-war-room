'use client';

import { useState, useEffect, useCallback } from 'react';
import type { Task, Section, Priority, DueDate } from './types';
import { defaultTasks } from './defaultData';

const STORAGE_KEY = 'war-room-v1';

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function useWarRoom() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loaded, setLoaded] = useState(false);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Task[];
        setTasks(Array.isArray(parsed) ? parsed : defaultTasks);
      } else {
        setTasks(defaultTasks);
      }
    } catch {
      setTasks(defaultTasks);
    }
    setLoaded(true);
  }, []);

  // Persist to localStorage on every change
  useEffect(() => {
    if (loaded) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    }
  }, [tasks, loaded]);

  const addTask = useCallback((section: Section, text: string, priority: Priority = 'medium', dueDate: DueDate = 'today', scheduledDate?: string) => {
    setTasks((prev) => [
      ...prev,
      { id: uid(), text: text.trim(), done: false, priority, section, dueDate, scheduledDate, createdAt: new Date().toISOString() },
    ]);
  }, []);

  const toggleTask = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, done: !t.done, completedAt: !t.done ? new Date().toISOString() : undefined }
          : t
      )
    );
  }, []);

  const editTask = useCallback((id: string, text: string) => {
    if (!text.trim()) return;
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, text: text.trim() } : t)));
  }, []);

  const setPriority = useCallback((id: string, priority: Priority) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, priority } : t)));
  }, []);

  const deleteTask = useCallback((id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const moveToTomorrow = useCallback((id: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, dueDate: 'tomorrow' as DueDate } : t)));
  }, []);

  const scheduleTask = useCallback((id: string, date: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, scheduledDate: date } : t)));
  }, []);

  const moveToSection = useCallback((id: string, section: Section) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, section } : t)));
  }, []);

  // Move all undone tasks in given sections to dueDate 'tomorrow'
  const rolloverUnfinished = useCallback((sections: Section[] = ['top3', 'teas', 'jobs', 'clients', 'ads', 'stranded', 'creative', 'blockers', 'waiting']) => {
    setTasks((prev) =>
      prev.map((t) =>
        !t.done && sections.includes(t.section) ? { ...t, dueDate: 'tomorrow' as DueDate } : t
      )
    );
  }, []);

  // Move all done tasks to 'finished' section
  const archiveDone = useCallback(() => {
    setTasks((prev) =>
      prev.map((t) =>
        t.done && t.section !== 'finished'
          ? { ...t, section: 'finished' as Section, completedAt: t.completedAt ?? new Date().toISOString() }
          : t
      )
    );
  }, []);

  // Remove all tasks in 'finished'
  const clearFinished = useCallback(() => {
    setTasks((prev) => prev.filter((t) => t.section !== 'finished'));
  }, []);

  const getSection = useCallback(
    (section: Section) => tasks.filter((t) => t.section === section),
    [tasks]
  );

  const resetToDefault = useCallback(() => {
    setTasks(defaultTasks);
  }, []);

  const exportJSON = useCallback(() => {
    const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `war-room-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [tasks]);

  const importJSON = useCallback((json: string) => {
    try {
      const parsed = JSON.parse(json) as Task[];
      if (Array.isArray(parsed)) {
        setTasks(parsed);
        return true;
      }
    } catch {
      // invalid json
    }
    return false;
  }, []);

  return {
    tasks,
    loaded,
    getSection,
    addTask,
    toggleTask,
    editTask,
    setPriority,
    deleteTask,
    moveToTomorrow,
    moveToSection,
    scheduleTask,
    rolloverUnfinished,
    archiveDone,
    clearFinished,
    resetToDefault,
    exportJSON,
    importJSON,
  };
}
