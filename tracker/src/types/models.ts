export type TaskType = 'study' | 'skills' | 'work' | 'jobsearch' | 'gig';

export const TASK_TYPE_ORDER: readonly TaskType[] = [
  'study',
  'skills',
  'work',
  'jobsearch',
  'gig',
] as const;

export const DEFAULT_TYPE_LABELS: Record<TaskType, string> = {
  study: 'Учёба',
  skills: 'Скиллы',
  work: 'Рабочие',
  jobsearch: 'Поиск работы',
  gig: 'Подработка',
};

export type TaskStatus = 'planned' | 'done';

export interface Task {
  id: string;
  title: string; // max 100 chars
  type: TaskType;
  date: string; // YYYY-MM-DD (local date)
  status: TaskStatus;
  isMain: boolean;
  estimateMin?: number | null; // optional, step 15
  moveCount: number;
  note?: string; // optional, max 500 chars
  createdAt: number;
  doneAt?: number | null;
}

export interface InboxItem {
  id: string;
  text: string;
  createdAt: number;
}

export interface DayRecord {
  date: string; // YYYY-MM-DD
  output: string; // max 200 chars
  updatedAt: number;
}

export interface WeekRecord {
  weekStart: string; // YYYY-MM-DD (Monday)
  nextWeekNote?: string; // max 300 chars
  reviewedAt?: number | null;
}

export interface ContactWindow {
  id: string;
  start: string; // HH:MM
  end: string; // HH:MM
}

export interface SettingsRecord {
  id: 'singleton';
  typeLabels: Record<TaskType, string>;
  contactWindows: ContactWindow[]; // 1-2 windows
  lastExportAt?: number | null;
  schemaVersion: number;
}

export interface BackupPayload {
  schemaVersion: number;
  exportedAt: number;
  tasks: Task[];
  inbox: InboxItem[];
  days: DayRecord[];
  weeks: WeekRecord[];
  settings: SettingsRecord;
}

export interface BackupSummary {
  schemaVersion: number;
  exportedAt: number;
  tasksCount: number;
  inboxCount: number;
  daysCount: number;
  weeksCount: number;
}
