'use client';

import { useState, useMemo } from 'react';
import type { Flashcard, TEASUnitId, FlashcardStatus, Difficulty } from '@/lib/teasTypes';
import Modal from '@/components/Modal';

const UNITS: { id: TEASUnitId | 'mixed'; label: string }[] = [
  { id: 'mixed', label: 'All' },
  { id: 'reading', label: 'Reading' },
  { id: 'math', label: 'Math' },
  { id: 'science', label: 'Science' },
  { id: 'english', label: 'English' },
];

const STATUS_FILTERS: { id: FlashcardStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'studying', label: 'Studying' },
  { id: 'mastered', label: 'Mastered' },
];

const DIFF_COLOR: Record<Difficulty, string> = {
  easy: 'text-green-400 border-green-900/40',
  medium: 'text-yellow-400 border-yellow-900/40',
  hard: 'text-red-400 border-red-900/40',
};

const STATUS_COLOR: Record<FlashcardStatus, string> = {
  new: 'text-slate-400',
  studying: 'text-yellow-400',
  mastered: 'text-green-400',
};

interface Props {
  flashcards: Flashcard[];
  onMark: (id: string, known: boolean) => void;
  onAdd: (fc: Omit<Flashcard, 'id' | 'timesMissed' | 'status'>) => void;
  onUpdate: (id: string, patch: Partial<Flashcard>) => void;
  onDelete: (id: string) => void;
  onResetProgress: () => void;
}

function FlipCard({ card }: { card: Flashcard }) {
  const [flipped, setFlipped] = useState(false);

  return (
    <div className="cursor-pointer" onClick={() => setFlipped(!flipped)}>
      <div className={`min-h-[200px] rounded-2xl border p-8 flex flex-col items-center justify-center text-center transition-all ${
        flipped
          ? 'bg-cyan-950/10 border-cyan-800/40'
          : 'bg-[#0d1320] border-slate-700/50'
      }`}>
        <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest mb-4">
          {flipped ? 'Definition' : 'Term — click to flip'}
        </div>
        <p className="text-lg font-semibold text-white leading-relaxed">
          {flipped ? card.definition : card.term}
        </p>
        <div className="flex items-center gap-3 mt-4">
          <span className={`text-[10px] border rounded px-1.5 py-0.5 capitalize ${DIFF_COLOR[card.difficulty]}`}>{card.difficulty}</span>
          <span className={`text-[10px] font-mono capitalize ${STATUS_COLOR[card.status]}`}>{card.status}</span>
          {card.timesMissed > 0 && <span className="text-[10px] text-red-400/60">{card.timesMissed}× missed</span>}
        </div>
      </div>
    </div>
  );
}

function CardForm({ initial, onSave, onCancel }: {
  initial?: Partial<Flashcard>;
  onSave: (fc: Omit<Flashcard, 'id' | 'timesMissed' | 'status'>) => void;
  onCancel: () => void;
}) {
  const [term, setTerm] = useState(initial?.term ?? '');
  const [definition, setDefinition] = useState(initial?.definition ?? '');
  const [unit, setUnit] = useState<TEASUnitId | 'mixed'>(initial?.unit ?? 'science');
  const [difficulty, setDifficulty] = useState<Difficulty>(initial?.difficulty ?? 'medium');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!term.trim() || !definition.trim()) return;
    onSave({ term: term.trim(), definition: definition.trim(), unit, difficulty });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="form-label">Term *</label>
        <input className="form-input w-full" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. Alveoli" required />
      </div>
      <div>
        <label className="form-label">Definition *</label>
        <textarea className="form-input w-full" rows={3} value={definition} onChange={(e) => setDefinition(e.target.value)} placeholder="e.g. Tiny air sacs in the lungs where gas exchange occurs." required />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="form-label">Unit</label>
          <select className="form-input w-full" value={unit} onChange={(e) => setUnit(e.target.value as TEASUnitId | 'mixed')}>
            {UNITS.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label">Difficulty</label>
          <div className="flex gap-2 mt-1">
            {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
              <button key={d} type="button" onClick={() => setDifficulty(d)}
                className={`flex-1 py-1.5 rounded-lg border text-xs font-medium capitalize transition-all ${
                  difficulty === d ? DIFF_COLOR[d] + ' bg-slate-900' : 'border-slate-700/40 text-slate-500 hover:border-slate-600'
                }`}>{d}</button>
            ))}
          </div>
        </div>
      </div>
      <div className="flex gap-3 pt-2 border-t border-slate-800">
        <button type="submit" className="btn-primary">{initial?.term ? 'Save Changes' : 'Add Flashcard'}</button>
        <button type="button" onClick={onCancel} className="btn-ghost">Cancel</button>
      </div>
    </form>
  );
}

export default function FlashcardStudy({ flashcards, onMark, onAdd, onUpdate, onDelete, onResetProgress }: Props) {
  const [unitFilter, setUnitFilter] = useState<TEASUnitId | 'mixed'>('mixed');
  const [statusFilter, setStatusFilter] = useState<FlashcardStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [studyMode, setStudyMode] = useState(false);
  const [studyIndex, setStudyIndex] = useState(0);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Flashcard | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [shuffled, setShuffled] = useState(false);

  const filtered = useMemo(() => {
    let cards = flashcards;
    if (unitFilter !== 'mixed') cards = cards.filter((f) => f.unit === unitFilter);
    if (statusFilter !== 'all') cards = cards.filter((f) => f.status === statusFilter);
    if (search.trim()) cards = cards.filter((f) => f.term.toLowerCase().includes(search.toLowerCase()) || f.definition.toLowerCase().includes(search.toLowerCase()));
    if (shuffled) {
      cards = [...cards].sort(() => Math.random() - 0.5);
    }
    return cards;
  }, [flashcards, unitFilter, statusFilter, search, shuffled]);

  const studyCard = filtered[studyIndex] ?? null;

  const handleStudyMark = (known: boolean) => {
    if (!studyCard) return;
    onMark(studyCard.id, known);
    if (studyIndex < filtered.length - 1) setStudyIndex((i) => i + 1);
  };

  const mastered = flashcards.filter((f) => f.status === 'mastered').length;
  const missed = flashcards.filter((f) => f.timesMissed > 0).length;

  if (studyMode && studyCard) {
    return (
      <div className="space-y-4">
        {/* Study mode header */}
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 font-mono">{studyIndex + 1} / {filtered.length}</div>
            <div className="progress-track mt-1 w-48">
              <div className="progress-fill" style={{ width: `${((studyIndex + 1) / filtered.length) * 100}%` }} />
            </div>
          </div>
          <button onClick={() => { setStudyMode(false); setStudyIndex(0); }} className="btn-ghost btn-sm">Exit Study Mode</button>
        </div>

        <FlipCard card={studyCard} />

        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => handleStudyMark(false)}
            className="py-3 rounded-xl border border-red-800/40 text-red-400 text-sm font-medium hover:bg-red-950/20 transition-all">
            ✗ Missed — keep studying
          </button>
          <button onClick={() => handleStudyMark(true)}
            className="py-3 rounded-xl border border-green-800/40 text-green-400 text-sm font-medium hover:bg-green-950/20 transition-all">
            ✓ Known — mark mastered
          </button>
        </div>

        {studyIndex > 0 && (
          <button onClick={() => setStudyIndex((i) => i - 1)} className="text-xs text-slate-600 hover:text-slate-400">← Previous card</button>
        )}

        {studyIndex === filtered.length - 1 && (
          <div className="card text-center py-6">
            <p className="text-green-400 font-medium mb-2">Deck complete!</p>
            <button onClick={() => { setStudyMode(false); setStudyIndex(0); }} className="btn-primary btn-sm">Back to Deck</button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header stats */}
      <div className="grid grid-cols-4 gap-3">
        <div className="card-sm text-center">
          <div className="text-2xl font-bold text-cyan-400">{flashcards.length}</div>
          <div className="text-[10px] text-slate-500 uppercase tracking-wider mt-0.5">Total</div>
        </div>
        <div className="card-sm text-center">
          <div className="text-2xl font-bold text-green-400">{mastered}</div>
          <div className="text-[10px] text-slate-500 uppercase tracking-wider mt-0.5">Mastered</div>
        </div>
        <div className="card-sm text-center">
          <div className="text-2xl font-bold text-yellow-400">{flashcards.filter((f) => f.status === 'studying').length}</div>
          <div className="text-[10px] text-slate-500 uppercase tracking-wider mt-0.5">Studying</div>
        </div>
        <div className="card-sm text-center">
          <div className="text-2xl font-bold text-red-400">{missed}</div>
          <div className="text-[10px] text-slate-500 uppercase tracking-wider mt-0.5">Missed</div>
        </div>
      </div>

      {/* Action row */}
      <div className="flex items-center gap-3 flex-wrap">
        <button onClick={() => { setStudyMode(true); setStudyIndex(0); }}
          className="btn-primary" disabled={filtered.length === 0}>
          Study {filtered.length} Cards →
        </button>
        <button onClick={() => setShowAdd(true)} className="btn-ghost">+ Add Card</button>
        <button onClick={() => setShuffled(!shuffled)}
          className={`btn-ghost ${shuffled ? 'text-cyan-400' : ''}`}>
          {shuffled ? '⇄ Shuffle On' : '⇄ Shuffle'}
        </button>
        {!confirmReset ? (
          <button onClick={() => setConfirmReset(true)}
            className="text-xs text-slate-600 hover:text-orange-400 border border-transparent hover:border-orange-900/40 rounded-lg px-2.5 py-1.5 transition-all ml-auto">
            Reset Progress
          </button>
        ) : (
          <div className="flex items-center gap-2 ml-auto">
            <span className="text-xs text-orange-400">Reset all progress?</span>
            <button onClick={() => { onResetProgress(); setConfirmReset(false); }} className="btn-danger btn-sm">Yes</button>
            <button onClick={() => setConfirmReset(false)} className="btn-ghost btn-sm">No</button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="space-y-2">
        <div className="flex gap-1.5 flex-wrap">
          {UNITS.map((u) => (
            <button key={u.id} onClick={() => setUnitFilter(u.id)}
              className={`text-xs border rounded-lg px-2.5 py-1 transition-all ${unitFilter === u.id ? 'chip-on' : 'chip-off'}`}>
              {u.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">
            {STATUS_FILTERS.map((s) => (
              <button key={s.id} onClick={() => setStatusFilter(s.id)}
                className={`text-xs border rounded-lg px-2.5 py-1 transition-all ${statusFilter === s.id ? 'chip-on' : 'chip-off'}`}>
                {s.label}
              </button>
            ))}
          </div>
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search term or definition…"
            className="form-input flex-1 text-xs py-1.5" />
        </div>
      </div>

      {/* Cards list */}
      {filtered.length === 0 && (
        <div className="text-center py-10 text-slate-600 text-sm italic">No cards match this filter.</div>
      )}

      <div className="space-y-2">
        {filtered.map((card) => (
          <div key={card.id} className="bg-[#0d1320] border border-slate-800/50 rounded-xl p-4">
            <div className="flex items-start gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-sm font-semibold text-white">{card.term}</span>
                  <span className={`text-[10px] border rounded px-1.5 py-0.5 capitalize ${DIFF_COLOR[card.difficulty]}`}>{card.difficulty}</span>
                  <span className={`text-[10px] capitalize font-mono ${STATUS_COLOR[card.status]}`}>{card.status}</span>
                  {card.timesMissed > 0 && <span className="text-[10px] text-red-400/60">{card.timesMissed}× missed</span>}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{card.definition}</p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button onClick={() => setEditing(card)} className="text-[10px] text-slate-600 hover:text-cyan-400 border border-slate-700/30 hover:border-cyan-800/40 rounded px-2 py-1 transition-all">Edit</button>
                {confirmDelete === card.id ? (
                  <>
                    <button onClick={() => { onDelete(card.id); setConfirmDelete(null); }} className="text-[10px] text-red-400 border border-red-900/40 rounded px-2 py-1">Del</button>
                    <button onClick={() => setConfirmDelete(null)} className="text-[10px] text-slate-500">✕</button>
                  </>
                ) : (
                  <button onClick={() => setConfirmDelete(card.id)} className="text-[10px] text-slate-600 hover:text-red-400 border border-transparent hover:border-red-900/30 rounded px-2 py-1 transition-all">×</button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {showAdd && (
        <Modal title="Add Flashcard" onClose={() => setShowAdd(false)}>
          <CardForm onSave={(fc) => { onAdd(fc); setShowAdd(false); }} onCancel={() => setShowAdd(false)} />
        </Modal>
      )}

      {editing && (
        <Modal title="Edit Flashcard" onClose={() => setEditing(null)}>
          <CardForm initial={editing}
            onSave={(fc) => { onUpdate(editing.id, fc); setEditing(null); }}
            onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}
