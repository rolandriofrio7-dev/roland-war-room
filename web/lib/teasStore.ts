'use client';

import { useState, useEffect, useCallback } from 'react';
import type {
  TEASData, TEASLesson, TEASUnit, Flashcard, StudyTask,
  LessonStatus, ConfidenceLevel, FlashcardStatus, QuestionResult,
} from './teasTypes';
import { DEFAULT_UNITS, DEFAULT_LESSONS, DEFAULT_FLASHCARDS } from './teasData';

const KEY = 'war-room-teas-v1';

const DEFAULT_DATA: TEASData = {
  units: DEFAULT_UNITS,
  lessons: DEFAULT_LESSONS,
  flashcards: DEFAULT_FLASHCARDS,
  studyTasks: [
    { id: 'st-1', text: 'Complete English module (E.1.1–E.3.2)', unitId: 'english', done: false, scheduledFor: 'today', createdAt: new Date().toISOString() },
    { id: 'st-2', text: 'Review Science weak areas (S.1.2, S.1.5)', unitId: 'science', done: false, scheduledFor: 'today', createdAt: new Date().toISOString() },
    { id: 'st-3', text: 'Study 10 flashcards from Mixed deck', done: false, scheduledFor: 'today', createdAt: new Date().toISOString() },
  ],
  studyStreak: 0,
};

function migrate(raw: Partial<TEASData>): TEASData {
  const base = DEFAULT_DATA;
  return {
    units: raw.units ?? base.units,
    lessons: raw.lessons ?? base.lessons,
    flashcards: raw.flashcards ?? base.flashcards,
    studyTasks: raw.studyTasks ?? base.studyTasks,
    lastStudied: raw.lastStudied,
    studyStreak: raw.studyStreak ?? 0,
  };
}

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function useTEAS() {
  const [data, setData] = useState<TEASData>(DEFAULT_DATA);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(KEY);
      setData(stored ? migrate(JSON.parse(stored)) : DEFAULT_DATA);
    } catch {
      setData(DEFAULT_DATA);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(KEY, JSON.stringify(data));
  }, [data, loaded]);

  // ─── Lesson actions ───────────────────────────────────────────────────────────
  const updateLesson = useCallback((id: string, patch: Partial<TEASLesson>) => {
    setData((d) => ({
      ...d,
      lastStudied: new Date().toISOString(),
      lessons: d.lessons.map((l) => l.id === id ? { ...l, ...patch, lastReviewed: new Date().toISOString() } : l),
    }));
  }, []);

  const setLessonStatus = useCallback((id: string, status: LessonStatus) => {
    updateLesson(id, { status });
  }, [updateLesson]);

  const setLessonConfidence = useCallback((id: string, confidence: ConfidenceLevel) => {
    updateLesson(id, { confidence });
  }, [updateLesson]);

  const toggleLessonWeak = useCallback((id: string) => {
    setData((d) => ({
      ...d,
      lessons: d.lessons.map((l) => l.id === id ? { ...l, isWeak: !l.isWeak } : l),
    }));
  }, []);

  const setLessonNotes = useCallback((id: string, notes: string) => {
    setData((d) => ({
      ...d,
      lessons: d.lessons.map((l) => l.id === id ? { ...l, notes } : l),
    }));
  }, []);

  // ─── Question actions ─────────────────────────────────────────────────────────
  const answerQuestion = useCallback((lessonId: string, questionId: string, result: QuestionResult) => {
    setData((d) => ({
      ...d,
      lessons: d.lessons.map((l) => {
        if (l.id !== lessonId) return l;
        const questions = l.questions.map((q) => {
          if (q.id !== questionId) return q;
          const correct = q.timesCorrect + (result === 'correct' ? 1 : 0);
          const missed = q.timesMissed + (result === 'missed' ? 1 : 0);
          return { ...q, result, timesCorrect: correct, timesMissed: missed, lastAnswered: new Date().toISOString() };
        });
        // Auto-mark lesson weak if any question missed
        const anyMissed = questions.some((q) => q.result === 'missed');
        return { ...l, questions, isWeak: l.isWeak || anyMissed };
      }),
    }));
  }, []);

  const resetQuestion = useCallback((lessonId: string, questionId: string) => {
    setData((d) => ({
      ...d,
      lessons: d.lessons.map((l) => l.id !== lessonId ? l : {
        ...l,
        questions: l.questions.map((q) => q.id !== questionId ? q : { ...q, result: null }),
      }),
    }));
  }, []);

  // ─── Unit actions ─────────────────────────────────────────────────────────────
  const updateUnit = useCallback((id: string, patch: Partial<TEASUnit>) => {
    setData((d) => ({ ...d, units: d.units.map((u) => u.id === id ? { ...u, ...patch } : u) }));
  }, []);

  // ─── Flashcard actions ────────────────────────────────────────────────────────
  const addFlashcard = useCallback((fc: Omit<Flashcard, 'id' | 'timesMissed' | 'status'>) => {
    const card: Flashcard = { ...fc, id: uid(), timesMissed: 0, status: 'new' };
    setData((d) => ({ ...d, flashcards: [card, ...d.flashcards] }));
  }, []);

  const updateFlashcard = useCallback((id: string, patch: Partial<Flashcard>) => {
    setData((d) => ({ ...d, flashcards: d.flashcards.map((f) => f.id === id ? { ...f, ...patch } : f) }));
  }, []);

  const deleteFlashcard = useCallback((id: string) => {
    setData((d) => ({ ...d, flashcards: d.flashcards.filter((f) => f.id !== id) }));
  }, []);

  const markFlashcard = useCallback((id: string, known: boolean) => {
    setData((d) => ({
      ...d,
      flashcards: d.flashcards.map((f) => {
        if (f.id !== id) return f;
        return {
          ...f,
          status: known ? 'mastered' : 'studying' as FlashcardStatus,
          timesMissed: known ? f.timesMissed : f.timesMissed + 1,
          lastReviewed: new Date().toISOString(),
        };
      }),
    }));
  }, []);

  const resetFlashcardProgress = useCallback(() => {
    setData((d) => ({
      ...d,
      flashcards: d.flashcards.map((f) => ({ ...f, status: 'new' as FlashcardStatus, timesMissed: 0, lastReviewed: undefined })),
    }));
  }, []);

  // ─── Study task actions ───────────────────────────────────────────────────────
  const addStudyTask = useCallback((text: string, unitId?: TEASData['units'][0]['id'], scheduledFor: StudyTask['scheduledFor'] = 'today') => {
    const task: StudyTask = { id: uid(), text, unitId, done: false, scheduledFor, createdAt: new Date().toISOString() };
    setData((d) => ({ ...d, studyTasks: [task, ...d.studyTasks] }));
  }, []);

  const toggleStudyTask = useCallback((id: string) => {
    setData((d) => ({ ...d, studyTasks: d.studyTasks.map((t) => t.id === id ? { ...t, done: !t.done } : t) }));
  }, []);

  const moveStudyTask = useCallback((id: string) => {
    setData((d) => ({
      ...d,
      studyTasks: d.studyTasks.map((t) => t.id === id ? { ...t, scheduledFor: t.scheduledFor === 'today' ? 'tomorrow' : 'today' } : t),
    }));
  }, []);

  const deleteStudyTask = useCallback((id: string) => {
    setData((d) => ({ ...d, studyTasks: d.studyTasks.filter((t) => t.id !== id) }));
  }, []);

  const reset = useCallback(() => setData(DEFAULT_DATA), []);

  // ─── Computed stats ───────────────────────────────────────────────────────────
  const stats = {
    totalLessons: data.lessons.length,
    masteredLessons: data.lessons.filter((l) => l.status === 'mastered').length,
    reviewedLessons: data.lessons.filter((l) => l.status === 'reviewed' || l.status === 'mastered').length,
    weakLessons: data.lessons.filter((l) => l.isWeak).length,
    totalQuestions: data.lessons.reduce((s, l) => s + l.questions.length, 0),
    correctAnswers: data.lessons.reduce((s, l) => s + l.questions.filter((q) => q.result === 'correct').length, 0),
    missedAnswers: data.lessons.reduce((s, l) => s + l.questions.filter((q) => q.result === 'missed').length, 0),
    totalFlashcards: data.flashcards.length,
    masteredFlashcards: data.flashcards.filter((f) => f.status === 'mastered').length,
    missedFlashcards: data.flashcards.filter((f) => f.timesMissed > 0).length,
    overallPct: data.lessons.length > 0
      ? Math.round((data.lessons.filter((l) => l.status === 'mastered' || l.status === 'reviewed').length / data.lessons.length) * 100)
      : 0,
  };

  const unitStats = (unitId: string) => {
    const ls = data.lessons.filter((l) => l.unitId === unitId);
    return {
      total: ls.length,
      reviewed: ls.filter((l) => l.status === 'reviewed' || l.status === 'mastered').length,
      mastered: ls.filter((l) => l.status === 'mastered').length,
      weak: ls.filter((l) => l.isWeak).length,
      pct: ls.length > 0 ? Math.round((ls.filter((l) => l.status !== 'not-started').length / ls.length) * 100) : 0,
    };
  };

  return {
    data, loaded, stats, unitStats,
    updateLesson, setLessonStatus, setLessonConfidence, toggleLessonWeak, setLessonNotes,
    answerQuestion, resetQuestion,
    updateUnit,
    addFlashcard, updateFlashcard, deleteFlashcard, markFlashcard, resetFlashcardProgress,
    addStudyTask, toggleStudyTask, moveStudyTask, deleteStudyTask,
    reset,
  };
}
