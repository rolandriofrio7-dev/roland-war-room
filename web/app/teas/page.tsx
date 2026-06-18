'use client';

import { useState } from 'react';
import { useTEAS } from '@/lib/teasStore';
import type { TEASUnitId, QuizStatus, LessonStatus } from '@/lib/teasTypes';
import LessonTracker from '@/components/teas/LessonTracker';
import FlashcardStudy from '@/components/teas/FlashcardStudy';
import WeakAreas from '@/components/teas/WeakAreas';
import ErrorBoundary from '@/components/ErrorBoundary';

type Tab = 'dashboard' | 'lessons' | 'flashcards' | 'weak';

const UNIT_IDS: TEASUnitId[] = ['reading', 'math', 'science', 'english'];
const UNIT_LABEL: Record<TEASUnitId, string> = {
  reading: 'Reading', math: 'Mathematics', science: 'Science', english: 'English and Language Usage',
};
const UNIT_COLOR: Record<TEASUnitId, string> = {
  reading: 'text-blue-400', math: 'text-purple-400', science: 'text-cyan-400', english: 'text-green-400',
};
const UNIT_BORDER: Record<TEASUnitId, string> = {
  reading: 'border-blue-900/30', math: 'border-purple-900/30', science: 'border-cyan-900/30', english: 'border-green-900/30',
};
const QUIZ_OPTIONS: QuizStatus[] = ['not-taken', 'in-progress', 'completed'];
const QUIZ_LABEL: Record<QuizStatus, string> = { 'not-taken': 'Not taken', 'in-progress': 'In progress', 'completed': 'Completed' };
const QUIZ_COLOR: Record<QuizStatus, string> = { 'not-taken': 'text-slate-500', 'in-progress': 'text-yellow-400', 'completed': 'text-green-400' };

function StudyPlanner({ tasks, onAdd, onToggle, onMove, onDelete }: {
  tasks: ReturnType<typeof useTEAS>['data']['studyTasks'];
  onAdd: (text: string, unit?: TEASUnitId) => void;
  onToggle: (id: string) => void;
  onMove: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [newTask, setNewTask] = useState('');
  const today = tasks.filter((t) => t.scheduledFor === 'today');
  const tomorrow = tasks.filter((t) => t.scheduledFor === 'tomorrow');

  return (
    <div className="card space-y-4">
      <div className="card-label">Daily Study Planner</div>
      <div className="flex gap-2">
        <input value={newTask} onChange={(e) => setNewTask(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && newTask.trim()) { onAdd(newTask.trim()); setNewTask(''); } }}
          placeholder="Add study task… (Enter to save)"
          className="form-input flex-1 text-sm" />
        <button onClick={() => { if (newTask.trim()) { onAdd(newTask.trim()); setNewTask(''); } }}
          className="btn-primary px-4">Add</button>
      </div>

      {today.length === 0 && tomorrow.length === 0 && (
        <p className="text-slate-600 text-sm italic">No study tasks. Add one above.</p>
      )}

      {today.length > 0 && (
        <div>
          <div className="text-[10px] font-mono text-slate-600 uppercase tracking-wider mb-2">Today</div>
          <div className="space-y-2">
            {today.map((t) => (
              <div key={t.id} className="flex items-center gap-3">
                <button onClick={() => onToggle(t.id)}
                  className={`w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center transition-all ${
                    t.done ? 'bg-green-500 border-green-500' : 'border-slate-600 hover:border-green-500'
                  }`}>
                  {t.done && <span className="text-[8px] text-white font-bold">✓</span>}
                </button>
                <span className={`text-sm flex-1 ${t.done ? 'line-through text-slate-600' : 'text-slate-300'}`}>{t.text}</span>
                <button onClick={() => onMove(t.id)} className="text-[10px] text-slate-600 hover:text-slate-400 flex-shrink-0">→ Tomorrow</button>
                <button onClick={() => onDelete(t.id)} className="text-[10px] text-slate-700 hover:text-red-400 flex-shrink-0">×</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tomorrow.length > 0 && (
        <div>
          <div className="text-[10px] font-mono text-slate-600 uppercase tracking-wider mb-2">Tomorrow</div>
          <div className="space-y-2">
            {tomorrow.map((t) => (
              <div key={t.id} className="flex items-center gap-3 opacity-60">
                <div className="w-4 h-4 rounded border border-slate-700 flex-shrink-0" />
                <span className="text-sm text-slate-400 flex-1">{t.text}</span>
                <button onClick={() => onMove(t.id)} className="text-[10px] text-slate-600 hover:text-slate-400 flex-shrink-0">→ Today</button>
                <button onClick={() => onDelete(t.id)} className="text-[10px] text-slate-700 hover:text-red-400 flex-shrink-0">×</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function TEASPage() {
  const {
    data, loaded, stats, unitStats,
    setLessonStatus, setLessonConfidence, toggleLessonWeak, setLessonNotes,
    answerQuestion, resetQuestion,
    updateUnit,
    addFlashcard, updateFlashcard, deleteFlashcard, markFlashcard, resetFlashcardProgress,
    addStudyTask, toggleStudyTask, moveStudyTask, deleteStudyTask,
  } = useTEAS();

  const [tab, setTab] = useState<Tab>('dashboard');

  if (!loaded) return <div className="p-8 text-slate-600 text-sm font-mono">Loading...</div>;

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'lessons', label: 'Lessons', count: data.lessons.length },
    { key: 'flashcards', label: 'Flashcards', count: data.flashcards.length },
    { key: 'weak', label: 'Weak Areas', count: data.lessons.filter((l) => l.isWeak).length + data.lessons.reduce((s, l) => s + l.questions.filter((q) => q.result === 'missed').length, 0) },
  ];

  return (
    <ErrorBoundary section="ATI TEAS">
    <div className="p-8 space-y-6 max-w-5xl">
      {/* Header */}
      <div>
        <div className="card-label">Nursing Prep</div>
        <h1 className="text-3xl font-bold text-white tracking-tight">ATI TEAS Study Command Center</h1>
        <p className="text-slate-500 text-sm mt-1">
          Workflow: ATI tutorial → matching study guide → assessment · {data.lastStudied ? `Last studied: ${new Date(data.lastStudied).toLocaleDateString()}` : 'Not yet started'}
        </p>
      </div>

      {/* Overall progress stats */}
      <div className="grid grid-cols-5 gap-3">
        <div className="card-sm text-center">
          <div className="text-3xl font-bold text-cyan-400">{stats.overallPct}%</div>
          <div className="text-[10px] text-slate-500 mt-1 uppercase tracking-wider">Overall</div>
        </div>
        <div className="card-sm text-center">
          <div className="text-3xl font-bold text-green-400">{stats.masteredLessons}</div>
          <div className="text-[10px] text-slate-500 mt-1 uppercase tracking-wider">Mastered</div>
          <div className="text-[10px] text-slate-600">of {stats.totalLessons}</div>
        </div>
        <div className="card-sm text-center">
          <div className="text-3xl font-bold text-orange-400">{stats.weakLessons}</div>
          <div className="text-[10px] text-slate-500 mt-1 uppercase tracking-wider">Weak Areas</div>
        </div>
        <div className="card-sm text-center">
          <div className="text-3xl font-bold text-yellow-400">{stats.correctAnswers}</div>
          <div className="text-[10px] text-slate-500 mt-1 uppercase tracking-wider">Questions ✓</div>
          <div className="text-[10px] text-red-400/60">{stats.missedAnswers} missed</div>
        </div>
        <div className="card-sm text-center">
          <div className="text-3xl font-bold text-purple-400">{stats.masteredFlashcards}</div>
          <div className="text-[10px] text-slate-500 mt-1 uppercase tracking-wider">Cards</div>
          <div className="text-[10px] text-slate-600">of {stats.totalFlashcards}</div>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex border-b border-slate-800">
        {tabs.map(({ key, label, count }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`px-4 py-3 text-sm font-medium border-b-2 transition-all -mb-px flex items-center gap-2 ${
              tab === key ? 'border-cyan-500 text-cyan-400' : 'border-transparent text-slate-500 hover:text-slate-300'
            }`}>
            {label}
            {count !== undefined && count > 0 && (
              <span className={`text-[10px] rounded-full px-1.5 py-0.5 font-mono ${
                tab === key ? 'bg-cyan-500/20 text-cyan-400' : 'bg-slate-800 text-slate-500'
              }`}>{count}</span>
            )}
          </button>
        ))}
      </div>

      {/* DASHBOARD TAB */}
      {tab === 'dashboard' && (
        <div className="space-y-6">
          {/* Unit cards */}
          <div className="grid grid-cols-2 gap-4">
            {UNIT_IDS.map((uid) => {
              const us = unitStats(uid);
              const unit = data.units.find((u) => u.id === uid)!;
              return (
                <div key={uid} className={`bg-[#0d1320] border rounded-xl p-5 ${UNIT_BORDER[uid]}`}>
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className={`text-xs font-mono uppercase tracking-wider mb-1 ${UNIT_COLOR[uid]}`}>{uid}</div>
                      <h3 className="text-sm font-bold text-white">{UNIT_LABEL[uid]}</h3>
                    </div>
                    <div className="text-right">
                      <div className={`text-2xl font-bold ${us.pct === 100 ? 'text-green-400' : us.pct > 50 ? 'text-yellow-400' : UNIT_COLOR[uid]}`}>{us.pct}%</div>
                      <div className="text-[10px] text-slate-600">{us.reviewed}/{us.total} started</div>
                    </div>
                  </div>

                  <div className="progress-track mb-3">
                    <div className="progress-fill" style={{ width: `${us.pct}%` }} />
                  </div>

                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-3">
                      {us.mastered > 0 && <span className="text-[10px] text-green-400">{us.mastered} mastered</span>}
                      {us.weak > 0 && <span className="badge bg-orange-500/10 text-orange-400 border border-orange-800/40">{us.weak} weak</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-600">Quiz:</span>
                      <select value={unit.quizStatus}
                        onChange={(e) => updateUnit(uid, { quizStatus: e.target.value as QuizStatus })}
                        className={`bg-transparent border border-slate-700/40 rounded text-[10px] px-1.5 py-0.5 outline-none cursor-pointer ${QUIZ_COLOR[unit.quizStatus]}`}>
                        {QUIZ_OPTIONS.map((q) => <option key={q} value={q} className="bg-[#0d1320] text-slate-300">{QUIZ_LABEL[q]}</option>)}
                      </select>
                    </div>
                  </div>

                  <button onClick={() => setTab('lessons')}
                    className={`mt-3 w-full py-2 rounded-lg border text-xs font-medium transition-all ${UNIT_BORDER[uid]} ${UNIT_COLOR[uid]} hover:bg-white/[0.03]`}>
                    Study {UNIT_LABEL[uid]} →
                  </button>
                </div>
              );
            })}
          </div>

          {/* Target programs */}
          <div className="card">
            <div className="card-label">Target Programs</div>
            <div className="flex gap-3 flex-wrap">
              {['Target Nursing Program A', 'Target Nursing Program B'].map((p) => (
                <div key={p} className="flex items-center gap-2 bg-[#0a1018] border border-slate-800 rounded-lg px-4 py-2.5">
                  <div className="dot-waiting" />
                  <span className="text-sm text-slate-300">{p}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-orange-400/70 mt-3">NursingCAS deadlines — confirm this week.</p>
          </div>

          {/* Study planner */}
          <StudyPlanner
            tasks={data.studyTasks}
            onAdd={addStudyTask}
            onToggle={toggleStudyTask}
            onMove={moveStudyTask}
            onDelete={deleteStudyTask}
          />

          {/* Quick stats grid */}
          <div className="card">
            <div className="card-label">Progress Detail</div>
            <div className="grid grid-cols-2 gap-4 mt-1">
              {UNIT_IDS.map((uid) => {
                const us = unitStats(uid);
                return (
                  <div key={uid}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className={UNIT_COLOR[uid]}>{UNIT_LABEL[uid]}</span>
                      <span className="text-slate-500 font-mono">{us.reviewed}/{us.total}</span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${us.pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* LESSONS TAB */}
      {tab === 'lessons' && (
        <LessonTracker
          lessons={data.lessons}
          onStatus={setLessonStatus}
          onConfidence={setLessonConfidence}
          onToggleWeak={toggleLessonWeak}
          onNotes={setLessonNotes}
          onAnswer={answerQuestion}
          onResetQuestion={resetQuestion}
        />
      )}

      {/* FLASHCARDS TAB */}
      {tab === 'flashcards' && (
        <FlashcardStudy
          flashcards={data.flashcards}
          onMark={markFlashcard}
          onAdd={addFlashcard}
          onUpdate={updateFlashcard}
          onDelete={deleteFlashcard}
          onResetProgress={resetFlashcardProgress}
        />
      )}

      {/* WEAK AREAS TAB */}
      {tab === 'weak' && (
        <WeakAreas
          lessons={data.lessons}
          flashcards={data.flashcards}
          onRemoveLessonWeak={toggleLessonWeak}
          onMarkLessonReviewed={(id) => setLessonStatus(id, 'reviewed' as LessonStatus)}
        />
      )}
    </div>
    </ErrorBoundary>
  );
}
