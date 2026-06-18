'use client';

import type { TEASLesson, Flashcard, TEASUnitId } from '@/lib/teasTypes';

const UNIT_LABEL: Record<TEASUnitId, string> = {
  reading: 'Reading', math: 'Math', science: 'Science', english: 'English',
};

interface Props {
  lessons: TEASLesson[];
  flashcards: Flashcard[];
  onRemoveLessonWeak: (id: string) => void;
  onMarkLessonReviewed: (id: string) => void;
}

export default function WeakAreas({ lessons, flashcards, onRemoveLessonWeak, onMarkLessonReviewed }: Props) {
  const weakLessons = lessons.filter((l) => l.isWeak);
  const missedQuestions = lessons.flatMap((l) =>
    l.questions.filter((q) => q.result === 'missed').map((q) => ({ ...q, lessonId: l.id, lessonTitle: l.title, unitId: l.unitId }))
  );
  const missedCards = flashcards.filter((f) => f.timesMissed > 0).sort((a, b) => b.timesMissed - a.timesMissed);

  const isEmpty = weakLessons.length === 0 && missedQuestions.length === 0 && missedCards.length === 0;

  if (isEmpty) {
    return (
      <div className="card text-center py-16">
        <div className="text-4xl mb-3">✓</div>
        <p className="text-green-400 font-medium mb-1">No weak areas detected.</p>
        <p className="text-slate-600 text-sm">Answer practice questions and mark lessons to populate this section.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Weak Lessons */}
      {weakLessons.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <h3 className="text-sm font-bold text-orange-400">Weak Lessons</h3>
            <span className="badge bg-orange-500/10 text-orange-400 border border-orange-800/40">{weakLessons.length}</span>
          </div>
          <div className="space-y-2">
            {weakLessons.map((lesson) => (
              <div key={lesson.id} className="bg-[#0d1320] border border-orange-800/30 rounded-xl p-4">
                <div className="flex items-start gap-3">
                  <span className="text-orange-400 text-lg flex-shrink-0">⚠</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-[10px] font-mono text-cyan-500/60">{lesson.id}</span>
                      <span className="text-xs font-medium text-slate-200">{lesson.title}</span>
                    </div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider">{UNIT_LABEL[lesson.unitId]} · {lesson.status.replace('-', ' ')}</p>
                    {lesson.questions.filter((q) => q.result === 'missed').length > 0 && (
                      <p className="text-xs text-red-400/70 mt-1">
                        {lesson.questions.filter((q) => q.result === 'missed').length} practice question{lesson.questions.filter((q) => q.result === 'missed').length !== 1 ? 's' : ''} missed
                      </p>
                    )}
                    <p className="text-xs text-slate-500 mt-1">Next: Review lesson notes and retry practice questions.</p>
                  </div>
                  <div className="flex flex-col gap-1.5 flex-shrink-0">
                    <button onClick={() => onMarkLessonReviewed(lesson.id)}
                      className="text-xs text-cyan-400 border border-cyan-800/40 rounded-lg px-2.5 py-1 hover:border-cyan-700 transition-all">
                      Mark Reviewed
                    </button>
                    <button onClick={() => onRemoveLessonWeak(lesson.id)}
                      className="text-xs text-slate-500 border border-slate-700/40 rounded-lg px-2.5 py-1 hover:text-slate-300 hover:border-slate-600 transition-all">
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Missed Practice Questions */}
      {missedQuestions.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <h3 className="text-sm font-bold text-red-400">Missed Questions</h3>
            <span className="badge bg-red-500/10 text-red-400 border border-red-800/40">{missedQuestions.length}</span>
          </div>
          <div className="space-y-2">
            {missedQuestions.map((q) => (
              <div key={q.id} className="bg-[#0d1320] border border-red-800/30 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[10px] font-mono text-cyan-500/60">{q.lessonId}</span>
                  <span className="text-xs text-slate-500">{q.lessonTitle}</span>
                  <span className="badge bg-red-500/10 text-red-400 border border-red-800/40 ml-auto">{UNIT_LABEL[q.unitId]}</span>
                </div>
                <p className="text-sm text-slate-300 mb-2">{q.question}</p>
                <div className="bg-[#060b12] border border-slate-800/40 rounded-lg px-3 py-2">
                  <p className="text-xs text-slate-400">{q.answer}</p>
                </div>
                <p className="text-[10px] text-red-400/60 mt-2">Missed {q.timesMissed}× — go to Lessons tab to retry.</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Missed Flashcards */}
      {missedCards.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <h3 className="text-sm font-bold text-yellow-400">Missed Flashcards</h3>
            <span className="badge badge-waiting">{missedCards.length}</span>
          </div>
          <div className="space-y-2">
            {missedCards.map((card) => (
              <div key={card.id} className="bg-[#0d1320] border border-yellow-800/30 rounded-xl p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-semibold text-white">{card.term}</span>
                      <span className="text-[10px] text-red-400/60">{card.timesMissed}× missed</span>
                    </div>
                    <p className="text-xs text-slate-400">{card.definition}</p>
                  </div>
                  <span className="badge badge-waiting flex-shrink-0">{card.unit === 'mixed' ? 'Mixed' : UNIT_LABEL[card.unit as TEASUnitId]}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
