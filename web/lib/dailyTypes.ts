export type EnergyLevel = 'Low' | 'Medium' | 'High';
export type SleepQuality = 'Poor' | 'Okay' | 'Good';
export type DayFocus = 'TEAS-heavy' | 'Job-heavy' | 'Creative-heavy' | 'Balanced';

export interface MorningCheckIn {
  wakeTime: string;
  energyLevel: EnergyLevel;
  sleepQuality: SleepQuality;
  hardAppointments: string;
  mainConstraint: string;
  dayFocus: DayFocus;
}

export interface DailyBriefing {
  scoreboard: string;
  top3: string;
  timeBlockPlan: string;
  projectActions: string;
  doNotTouch: string;
  blockers: string;
  endOfDayTarget: string;
  generatedAt: string;
  editedAt?: string;
  aiGenerated?: boolean;
}

export interface EndOfDayReview {
  gotDone: string;
  gotBlocked: string;
  movedForward: string;
  gotIgnored: string;
  needsTomorrow: string;
  endEnergyLevel: EnergyLevel;
  tomorrowTopPriority: string;
  completedAt: string;
  aiSynthesis?: string;
}

export interface DailyLog {
  id: string;
  date: string;
  checkIn?: MorningCheckIn;
  briefing?: DailyBriefing;
  endOfDay?: EndOfDayReview;
  notes: string;
  isImportant: boolean;
  dayStarted: boolean;
  dayEnded: boolean;
  createdAt: string;
  updatedAt: string;
  // Calendar layer — added via Quick Add (backward-compatible)
  priorities?: string[];
  calendarNotes?: string[];
  blockerNotes?: string[];
}
