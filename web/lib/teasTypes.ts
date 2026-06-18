export type TEASUnitId = 'reading' | 'math' | 'science' | 'english';
export type LessonStatus = 'not-started' | 'studying' | 'reviewed' | 'mastered';
export type ConfidenceLevel = 'low' | 'medium' | 'high';
export type QuizStatus = 'not-taken' | 'in-progress' | 'completed';
export type FlashcardStatus = 'new' | 'studying' | 'mastered';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type QuestionResult = 'correct' | 'missed' | null;

export interface PracticeQuestion {
  id: string;
  lessonId: string;
  question: string;
  answer: string;
  timesCorrect: number;
  timesMissed: number;
  lastAnswered?: string;
  result: QuestionResult;
}

export interface TEASLesson {
  id: string;
  unitId: TEASUnitId;
  title: string;
  status: LessonStatus;
  confidence: ConfidenceLevel;
  isWeak: boolean;
  notes: string;
  lastReviewed?: string;
  questions: PracticeQuestion[];
}

export interface TEASUnit {
  id: TEASUnitId;
  title: string;
  quizStatus: QuizStatus;
  quizScore?: number;
}

export interface Flashcard {
  id: string;
  term: string;
  definition: string;
  unit: TEASUnitId | 'mixed';
  difficulty: Difficulty;
  status: FlashcardStatus;
  timesMissed: number;
  lastReviewed?: string;
}

export interface StudyTask {
  id: string;
  text: string;
  unitId?: TEASUnitId;
  lessonId?: string;
  done: boolean;
  scheduledFor: 'today' | 'tomorrow';
  createdAt: string;
}

export interface TEASData {
  units: TEASUnit[];
  lessons: TEASLesson[];
  flashcards: Flashcard[];
  studyTasks: StudyTask[];
  lastStudied?: string;
  studyStreak: number;
}
