'use client';

import { useState } from 'react';
import type { TEASLesson, TEASUnitId, LessonStatus, ConfidenceLevel, QuestionResult } from '@/lib/teasTypes';

const UNITS: { id: TEASUnitId; label: string }[] = [
  { id: 'reading', label: 'Reading' },
  { id: 'math', label: 'Mathematics' },
  { id: 'science', label: 'Science' },
  { id: 'english', label: 'English' },
];

const STATUS_OPTIONS: LessonStatus[] = ['not-started', 'studying', 'reviewed', 'mastered'];
const STATUS_LABEL: Record<LessonStatus, string> = {
  'not-started': 'Not Started', studying: 'Studying', reviewed: 'Reviewed', mastered: 'Mastered',
};
const STATUS_COLOR: Record<LessonStatus, string> = {
  'not-started': 'text-slate-500', studying: 'text-yellow-400', reviewed: 'text-cyan-400', mastered: 'text-green-400',
};
const STATUS_BADGE: Record<LessonStatus, string> = {
  'not-started': 'badge badge-stalled', studying: 'badge badge-waiting', reviewed: 'badge badge-active', mastered: 'badge bg-green-500/10 text-green-400 border border-green-500/20',
};
const CONF_COLOR: Record<ConfidenceLevel, string> = {
  low: 'text-red-400 border-red-900/40', medium: 'text-yellow-400 border-yellow-900/40', high: 'text-green-400 border-green-900/40',
};

interface Props {
  lessons: TEASLesson[];
  onStatus: (id: string, s: LessonStatus) => void;
  onConfidence: (id: string, c: ConfidenceLevel) => void;
  onToggleWeak: (id: string) => void;
  onNotes: (id: string, n: string) => void;
  onAnswer: (lessonId: string, qId: string, result: QuestionResult) => void;
  onResetQuestion: (lessonId: string, qId: string) => void;
}

function QuestionCard({ q, lessonId, onAnswer, onReset }: {
  q: TEASLesson['questions'][0];
  lessonId: string;
  onAnswer: (r: QuestionResult) => void;
  onReset: () => void;
}) {
  const [showAnswer, setShowAnswer] = useState(false);

  return (
    <div className={`rounded-xl border p-4 text-sm space-y-3 ${
      q.result === 'correct' ? 'border-green-800/40 bg-green-950/10' :
      q.result === 'missed' ? 'border-red-800/40 bg-red-950/10' :
      'border-slate-700/40 bg-[#0a1018]'
    }`}>
      <p className="text-slate-200 leading-relaxed">{q.question}</p>

      {!showAnswer && q.result === null && (
        <button onClick={() => setShowAnswer(true)}
          className="text-xs text-cyan-400 border border-cyan-800/40 rounded-lg px-3 py-1.5 hover:border-cyan-700 transition-all">
          Show Answer
        </button>
      )}

      {(showAnswer || q.result !== null) && (
        <div className="bg-[#060b12] border border-slate-800/40 rounded-lg px-4 py-3">
          <div className="text-[10px] font-mono text-slate-600 uppercase tracking-wider mb-1">Answer</div>
          <p className="text-slate-300 text-sm leading-relaxed">{q.answer}</p>
        </div>
      )}

      {showAnswer && q.result === null && (
        <div className="flex gap-2">
          <button onClick={() => onAnswer('correct')}
            className="flex-1 py-1.5 rounded-lg border border-green-800/40 text-green-400 text-xs hover:bg-green-950/20 transition-all">
            ✓ Correct
          </button>
          <button onClick={() => onAnswer('missed')}
            className="flex-1 py-1.5 rounded-lg border border-red-800/40 text-red-400 text-xs hover:bg-red-950/20 transition-all">
            ✗ Missed
          </button>
        </div>
      )}

      {q.result !== null && (
        <div className="flex items-center justify-between">
          <span className={`text-xs font-medium ${q.result === 'correct' ? 'text-green-400' : 'text-red-400'}`}>
            {q.result === 'correct' ? '✓ Correct' : '✗ Missed'} · {q.timesCorrect}✓ {q.timesMissed}✗
          </span>
          <button onClick={() => { onReset(); setShowAnswer(false); }}
            className="text-[10px] text-slate-600 hover:text-slate-400 border border-slate-700/30 rounded px-2 py-0.5 transition-all">
            Reset
          </button>
        </div>
      )}
    </div>
  );
}

function LessonRow({ lesson, onStatus, onConfidence, onToggleWeak, onNotes, onAnswer, onResetQuestion }: {
  lesson: TEASLesson;
  onStatus: (s: LessonStatus) => void;
  onConfidence: (c: ConfidenceLevel) => void;
  onToggleWeak: () => void;
  onNotes: (n: string) => void;
  onAnswer: (qId: string, r: QuestionResult) => void;
  onResetQuestion: (qId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState(lesson.notes);

  const answered = lesson.questions.filter((q) => q.result !== null).length;
  const correct = lesson.questions.filter((q) => q.result === 'correct').length;

  return (
    <div className={`rounded-xl border transition-all ${
      lesson.isWeak ? 'border-orange-800/40 bg-orange-950/5' :
      lesson.status === 'mastered' ? 'border-green-900/30 bg-green-950/5' :
      'border-slate-800/50 bg-[#0d1320]'
    }`}>
      {/* Row header */}
      <div className="flex items-center gap-3 px-4 py-3">
        {/* Checkbox */}
        <button onClick={() => onStatus(lesson.status === 'mastered' ? 'reviewed' : 'mastered')}
          className={`w-5 h-5 rounded border-2 flex-shrink-0 flex items-center justify-center transition-all ${
            lesson.status === 'mastered' ? 'bg-green-500 border-green-500' : 'border-slate-600 hover:border-green-500'
          }`}>
          {lesson.status === 'mastered' && <span className="text-[10px] text-white font-bold">✓</span>}
        </button>

        {/* ID + Title */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono text-cyan-500/60 flex-shrink-0">{lesson.id}</span>
            <span className="text-sm text-slate-200 truncate">{lesson.title}</span>
            {lesson.isWeak && <span className="badge bg-orange-500/10 text-orange-400 border border-orange-800/40 flex-shrink-0">weak</span>}
          </div>
        </div>

        {/* Status select */}
        <select value={lesson.status}
          onChange={(e) => onStatus(e.target.value as LessonStatus)}
          className={`bg-transparent border border-slate-700/40 rounded text-xs px-2 py-1 outline-none cursor-pointer flex-shrink-0 ${STATUS_COLOR[lesson.status]}`}>
          {STATUS_OPTIONS.map((s) => <option key={s} value={s} className="bg-[#0d1320] text-slate-300">{STATUS_LABEL[s]}</option>)}
        </select>

        {/* Confidence */}
        <div className="flex gap-1 flex-shrink-0">
          {(['low', 'medium', 'high'] as ConfidenceLevel[]).map((c) => (
            <button key={c} onClick={() => onConfidence(c)}
              className={`text-[9px] px-1.5 py-0.5 rounded border capitalize transition-all ${
                lesson.confidence === c ? CONF_COLOR[c] : 'border-slate-700/30 text-slate-600 hover:text-slate-400'
              }`}>{c}</button>
          ))}
        </div>

        {/* Expand toggle */}
        <button onClick={() => setExpanded(!expanded)}
          className="text-slate-600 hover:text-slate-400 text-xs w-6 h-6 flex items-center justify-center flex-shrink-0">
          {expanded ? '▲' : '▼'}
        </button>
      </div>

      {/* Question progress line */}
      {answered > 0 && (
        <div className="px-4 pb-1 flex items-center gap-2">
          <div className="flex-1 h-0.5 bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-green-500 rounded-full" style={{ width: `${(correct / lesson.questions.length) * 100}%` }} />
          </div>
          <span className="text-[10px] font-mono text-slate-600">{correct}/{lesson.questions.length} correct</span>
        </div>
      )}

      {/* Expanded content */}
      {expanded && (
        <div className="px-4 pb-4 pt-1 space-y-4 border-t border-slate-800/50 mt-1">
          {/* Actions row */}
          <div className="flex items-center gap-3 flex-wrap">
            <button onClick={onToggleWeak}
              className={`text-xs border rounded-lg px-3 py-1.5 transition-all ${
                lesson.isWeak
                  ? 'border-orange-800/50 text-orange-400 hover:border-orange-700'
                  : 'border-slate-700/40 text-slate-500 hover:text-orange-400 hover:border-orange-800/40'
              }`}>
              {lesson.isWeak ? '⚠ In Weak Areas' : '+ Mark Weak'}
            </button>
            {lesson.lastReviewed && (
              <span className="text-[10px] font-mono text-slate-600">
                Last reviewed: {new Date(lesson.lastReviewed).toLocaleDateString()}
              </span>
            )}
          </div>

          {/* Notes */}
          <div>
            <div className="form-label">Notes</div>
            {editingNotes ? (
              <div className="space-y-2">
                <textarea
                  autoFocus value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  className="form-input w-full text-sm" rows={3}
                  placeholder="Personal notes, memory tricks, things to remember…"
                />
                <div className="flex gap-2">
                  <button onClick={() => { onNotes(notesDraft); setEditingNotes(false); }} className="btn-primary btn-sm">Save</button>
                  <button onClick={() => { setNotesDraft(lesson.notes); setEditingNotes(false); }} className="btn-ghost btn-sm">Cancel</button>
                </div>
              </div>
            ) : (
              <div onClick={() => { setNotesDraft(lesson.notes); setEditingNotes(true); }}
                className="text-sm text-slate-400 cursor-pointer hover:bg-white/[0.02] rounded px-2 -mx-2 py-1.5 transition-all min-h-[2rem] group">
                {lesson.notes || <span className="text-slate-600 italic">Click to add notes…</span>}
                <span className="text-[10px] text-slate-700 group-hover:text-slate-500 ml-2">✎</span>
              </div>
            )}
          </div>

          {/* Practice questions */}
          {lesson.questions.length > 0 && (
            <div>
              <div className="form-label">Practice Questions</div>
              <div className="space-y-3">
                {lesson.questions.map((q) => (
                  <QuestionCard key={q.id} q={q} lessonId={lesson.id}
                    onAnswer={(r) => onAnswer(q.id, r)}
                    onReset={() => onResetQuestion(q.id)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function LessonTracker({ lessons, onStatus, onConfidence, onToggleWeak, onNotes, onAnswer, onResetQuestion }: Props) {
  const [activeUnit, setActiveUnit] = useState<TEASUnitId>('reading');
  const [filterStatus, setFilterStatus] = useState<LessonStatus | 'all'>('all');
  const [showWeakOnly, setShowWeakOnly] = useState(false);

  const unitLessons = lessons.filter((l) => l.unitId === activeUnit);
  const filtered = unitLessons.filter((l) => {
    if (filterStatus !== 'all' && l.status !== filterStatus) return false;
    if (showWeakOnly && !l.isWeak) return false;
    return true;
  });

  const unitPct = (uid: TEASUnitId) => {
    const ls = lessons.filter((l) => l.unitId === uid);
    const done = ls.filter((l) => l.status !== 'not-started').length;
    return ls.length > 0 ? Math.round((done / ls.length) * 100) : 0;
  };

  return (
    <div className="space-y-4">
      {/* Unit tabs */}
      <div className="flex gap-1 bg-[#0a0e17] border border-slate-800/50 rounded-xl p-1">
        {UNITS.map(({ id, label }) => {
          const pct = unitPct(id);
          return (
            <button key={id} onClick={() => setActiveUnit(id)}
              className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-medium transition-all ${
                activeUnit === id ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-800/40' : 'text-slate-500 hover:text-slate-300'
              }`}>
              <div>{label}</div>
              <div className={`text-[10px] mt-0.5 font-mono ${pct === 100 ? 'text-green-400' : 'text-slate-600'}`}>{pct}%</div>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex gap-1.5">
          {(['all', ...STATUS_OPTIONS] as (LessonStatus | 'all')[]).map((s) => (
            <button key={s} onClick={() => setFilterStatus(s)}
              className={`text-xs border rounded-lg px-2.5 py-1 transition-all ${
                filterStatus === s ? 'chip-on' : 'chip-off'
              }`}>
              {s === 'all' ? 'All' : STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        <button onClick={() => setShowWeakOnly(!showWeakOnly)}
          className={`text-xs border rounded-lg px-2.5 py-1 transition-all ${
            showWeakOnly ? 'border-orange-800/50 text-orange-400 bg-orange-950/10' : 'border-slate-700/40 text-slate-500 hover:text-slate-300'
          }`}>
          {showWeakOnly ? '⚠ Weak Only' : 'Weak Only'}
        </button>
        <span className="text-xs text-slate-600 ml-auto">
          {filtered.length} of {unitLessons.length} lesson{unitLessons.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Progress bar */}
      <div>
        <div className="flex justify-between text-[10px] font-mono text-slate-600 mb-1">
          <span>{unitLessons.filter((l) => l.status !== 'not-started').length} started / {unitLessons.length} total</span>
          <span className="text-cyan-400">{unitPct(activeUnit)}% started</span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${unitPct(activeUnit)}%` }} />
        </div>
      </div>

      {/* Lesson list */}
      {filtered.length === 0 && (
        <div className="text-center py-10 text-slate-600 text-sm italic">No lessons match this filter.</div>
      )}
      <div className="space-y-2">
        {filtered.map((lesson) => (
          <LessonRow
            key={lesson.id}
            lesson={lesson}
            onStatus={(s) => onStatus(lesson.id, s)}
            onConfidence={(c) => onConfidence(lesson.id, c)}
            onToggleWeak={() => onToggleWeak(lesson.id)}
            onNotes={(n) => onNotes(lesson.id, n)}
            onAnswer={(qId, r) => onAnswer(lesson.id, qId, r)}
            onResetQuestion={(qId) => onResetQuestion(lesson.id, qId)}
          />
        ))}
      </div>
    </div>
  );
}
