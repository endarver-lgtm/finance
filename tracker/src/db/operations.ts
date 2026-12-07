import {
  DEFAULT_TYPE_LABELS,
  TASK_TYPE_ORDER,
  type BackupPayload,
  type BackupSummary,
  type ContactWindow,
  type DayRecord,
  type InboxItem,
  type SettingsRecord,
  type Task,
  type TaskType,
  type WeekRecord,
} from '../types/models';
import { getWeekStartKey } from '../utils/dates';
import { DEFAULT_SETTINGS, db as defaultDb, notifyCrossTabSync, type TrackerDatabase } from './database';

function genId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function ensureSettings(database: TrackerDatabase = defaultDb): Promise<SettingsRecord> {
  const existing = await database.settings.get('singleton');
  if (existing) return existing;
  const initial: SettingsRecord = {
    ...DEFAULT_SETTINGS,
    typeLabels: { ...DEFAULT_SETTINGS.typeLabels },
    contactWindows: DEFAULT_SETTINGS.contactWindows.map((w) => ({ ...w })),
  };
  await database.settings.put(initial);
  return initial;
}

export async function ensureWeek(
  weekStartKey: string,
  database: TrackerDatabase = defaultDb
): Promise<WeekRecord> {
  const existing = await database.weeks.get(weekStartKey);
  if (existing) return existing;

  const created: WeekRecord = {
    weekStart: weekStartKey,
    nextWeekNote: '',
    reviewedAt: null,
  };

  await database.weeks.put(created);
  notifyCrossTabSync();
  return created;
}

export interface CreateTaskInput {
  title: string;
  type: TaskType;
  date: string;
  isMain?: boolean;
  estimateMin?: number | null;
  note?: string;
}

function sanitizeTitle(raw: string): string {
  const trimmed = raw.trim().slice(0, 100);
  if (!trimmed) {
    throw new Error('Название задачи обязательно');
  }
  return trimmed;
}

function sanitizeNote(raw?: string): string {
  if (!raw) return '';
  return raw.trim().slice(0, 500);
}

function sanitizeEstimate(val?: number | null): number | null {
  if (val === undefined || val === null || Number.isNaN(val) || val <= 0) {
    return null;
  }
  const rounded = Math.round(val / 15) * 15;
  return rounded > 0 ? rounded : 15;
}

export async function createTask(
  input: CreateTaskInput,
  database: TrackerDatabase = defaultDb
): Promise<Task> {
  const title = sanitizeTitle(input.title);
  const note = sanitizeNote(input.note);
  const estimateMin = sanitizeEstimate(input.estimateMin);
  const isMain = Boolean(input.isMain);

  const created = await database.transaction(
    'rw',
    database.tasks,
    database.settings,
    database.weeks,
    async () => {
      await ensureSettings(database);
      if (isMain) {
        const dayTasks = await database.tasks.where('date').equals(input.date).toArray();
        for (const existing of dayTasks) {
          if (existing.isMain) {
            await database.tasks.update(existing.id, { isMain: false });
          }
        }
      }

      const task: Task = {
        id: genId(),
        title,
        type: input.type,
        date: input.date,
        status: 'planned',
        isMain,
        estimateMin,
        moveCount: 0,
        note,
        createdAt: Date.now(),
        doneAt: null,
      };

      await database.tasks.add(task);
      return task;
    }
  );

  await ensureWeek(getWeekStartKey(input.date), database);
  notifyCrossTabSync();
  return created;
}

export interface UpdateTaskInput {
  title?: string;
  type?: TaskType;
  status?: 'planned' | 'done';
  isMain?: boolean;
  estimateMin?: number | null;
  note?: string;
}

export async function updateTask(
  id: string,
  patch: UpdateTaskInput,
  database: TrackerDatabase = defaultDb
): Promise<Task> {
  const updated = await database.transaction('rw', database.tasks, async () => {
    const existing = await database.tasks.get(id);
    if (!existing) {
      throw new Error('Задача не найдена');
    }

    const nextType = patch.type ?? existing.type;
    const nextTitle = patch.title !== undefined ? sanitizeTitle(patch.title) : existing.title;
    const nextNote = patch.note !== undefined ? sanitizeNote(patch.note) : (existing.note ?? '');
    const nextEstimate =
      patch.estimateMin !== undefined ? sanitizeEstimate(patch.estimateMin) : (existing.estimateMin ?? null);

    let nextStatus = existing.status;
    let nextDoneAt = existing.doneAt ?? null;
    if (patch.status !== undefined && patch.status !== existing.status) {
      nextStatus = patch.status;
      nextDoneAt = patch.status === 'done' ? Date.now() : null;
    }

    const nextIsMain = patch.isMain !== undefined ? patch.isMain : existing.isMain;
    if (nextIsMain && !existing.isMain) {
      const sameDayTasks = await database.tasks.where('date').equals(existing.date).toArray();
      for (const t of sameDayTasks) {
        if (t.id !== id && t.isMain) {
          await database.tasks.update(t.id, { isMain: false });
        }
      }
    }

    const nextTask: Task = {
      ...existing,
      title: nextTitle,
      type: nextType,
      status: nextStatus,
      doneAt: nextDoneAt,
      isMain: nextIsMain,
      estimateMin: nextEstimate,
      note: nextNote,
    };

    await database.tasks.put(nextTask);
    return nextTask;
  });

  notifyCrossTabSync();
  return updated;
}

export async function toggleTaskStatus(
  id: string,
  database: TrackerDatabase = defaultDb
): Promise<Task> {
  const existing = await database.tasks.get(id);
  if (!existing) throw new Error('Задача не найдена');
  return updateTask(
    id,
    { status: existing.status === 'done' ? 'planned' : 'done' },
    database
  );
}

export async function toggleMainTask(
  id: string,
  database: TrackerDatabase = defaultDb
): Promise<Task> {
  const existing = await database.tasks.get(id);
  if (!existing) throw new Error('Задача не найдена');
  return updateTask(id, { isMain: !existing.isMain }, database);
}

export async function moveTask(
  id: string,
  targetDate: string,
  options: { makeMain?: boolean } = {},
  database: TrackerDatabase = defaultDb
): Promise<Task> {
  const moved = await database.transaction('rw', database.tasks, async () => {
    const existing = await database.tasks.get(id);
    if (!existing) throw new Error('Задача не найдена');

    if (existing.date === targetDate) {
      if (options.makeMain && !existing.isMain) {
        const sameDayTasks = await database.tasks.where('date').equals(targetDate).toArray();
        for (const t of sameDayTasks) {
          if (t.id !== id && t.isMain) {
            await database.tasks.update(t.id, { isMain: false });
          }
        }
        const updatedSameDay = { ...existing, isMain: true };
        await database.tasks.put(updatedSameDay);
        return updatedSameDay;
      }
      return existing;
    }

    const targetTasks = await database.tasks.where('date').equals(targetDate).toArray();
    let nextIsMain = existing.isMain;
    const targetHasMain = targetTasks.some((t) => t.isMain);

    if (options.makeMain) {
      for (const t of targetTasks) {
        if (t.isMain) {
          await database.tasks.update(t.id, { isMain: false });
        }
      }
      nextIsMain = true;
    } else if (nextIsMain && targetHasMain) {
      nextIsMain = false;
    }

    const updated: Task = {
      ...existing,
      date: targetDate,
      isMain: nextIsMain,
      moveCount: existing.moveCount + 1,
    };
    await database.tasks.put(updated);
    return updated;
  });

  await ensureWeek(getWeekStartKey(targetDate), database);
  notifyCrossTabSync();
  return moved;
}

export async function deleteTask(
  id: string,
  database: TrackerDatabase = defaultDb
): Promise<void> {
  await database.tasks.delete(id);
  notifyCrossTabSync();
}

export async function addInboxItem(
  text: string,
  database: TrackerDatabase = defaultDb
): Promise<InboxItem> {
  const clean = text.trim();
  if (!clean) {
    throw new Error('Текст входящего не может быть пустым');
  }
  const item: InboxItem = {
    id: genId(),
    text: clean.slice(0, 200),
    createdAt: Date.now(),
  };
  await database.inbox.add(item);
  notifyCrossTabSync();
  return item;
}

export async function deleteInboxItem(
  id: string,
  database: TrackerDatabase = defaultDb
): Promise<void> {
  await database.inbox.delete(id);
  notifyCrossTabSync();
}

export async function promoteInboxItemToTask(
  inboxId: string,
  target: { date: string; type: TaskType; title?: string },
  database: TrackerDatabase = defaultDb
): Promise<Task> {
  const created = await database.transaction('rw', database.tasks, database.inbox, async () => {
    const item = await database.inbox.get(inboxId);
    if (!item) throw new Error('Запись во входящем не найдена');

    const title = sanitizeTitle(target.title ?? item.text);
    const task: Task = {
      id: genId(),
      title,
      type: target.type,
      date: target.date,
      status: 'planned',
      isMain: false,
      estimateMin: null,
      moveCount: 0,
      note: '',
      createdAt: Date.now(),
      doneAt: null,
    };

    await database.tasks.add(task);
    await database.inbox.delete(inboxId);
    return task;
  });

  await ensureWeek(getWeekStartKey(target.date), database);
  notifyCrossTabSync();
  return created;
}

export async function setDayOutput(
  date: string,
  output: string,
  database: TrackerDatabase = defaultDb
): Promise<DayRecord> {
  const clean = output.slice(0, 200);
  const record: DayRecord = {
    date,
    output: clean,
    updatedAt: Date.now(),
  };
  await database.days.put(record);
  notifyCrossTabSync();
  return record;
}

export async function updateWeekMeta(
  weekStart: string,
  patch: Partial<Pick<WeekRecord, 'nextWeekNote' | 'reviewedAt'>>,
  database: TrackerDatabase = defaultDb
): Promise<WeekRecord> {
  const current = await ensureWeek(weekStart, database);
  const updated: WeekRecord = {
    ...current,
    nextWeekNote:
      patch.nextWeekNote !== undefined
        ? patch.nextWeekNote.slice(0, 300)
        : (current.nextWeekNote ?? ''),
    reviewedAt: patch.reviewedAt !== undefined ? patch.reviewedAt : (current.reviewedAt ?? null),
  };
  await database.weeks.put(updated);
  notifyCrossTabSync();
  return updated;
}

export async function updateSettings(
  patch: Partial<Pick<SettingsRecord, 'typeLabels' | 'contactWindows'>>,
  database: TrackerDatabase = defaultDb
): Promise<SettingsRecord> {
  const current = await ensureSettings(database);

  const typeLabels = patch.typeLabels
    ? TASK_TYPE_ORDER.reduce((acc, key) => {
        const val = patch.typeLabels?.[key]?.trim();
        acc[key] = val ? val.slice(0, 30) : DEFAULT_TYPE_LABELS[key];
        return acc;
      }, {} as Record<TaskType, string>)
    : current.typeLabels;

  const contactWindows: ContactWindow[] = patch.contactWindows
    ? patch.contactWindows.slice(0, 2)
    : current.contactWindows;

  const next: SettingsRecord = {
    ...current,
    typeLabels,
    contactWindows,
  };
  await database.settings.put(next);
  notifyCrossTabSync();
  return next;
}

export interface WeekStats {
  byType: Record<
    TaskType,
    {
      done: number;
      planned: number;
      total: number;
    }
  >;
  outputDaysCount: number;
  pastDaysWithoutOutput: string[];
  repeatedMoveTasks: Task[];
  unfinishedTasks: Task[];
}

export function computeWeekStats(
  weekTasks: Task[],
  dayRecords: DayRecord[],
  _week: WeekRecord | undefined,
  weekDayKeys: string[],
  todayKey: string
): WeekStats {
  const byType = TASK_TYPE_ORDER.reduce((acc, t) => {
    acc[t] = { done: 0, planned: 0, total: 0 };
    return acc;
  }, {} as WeekStats['byType']);

  for (const task of weekTasks) {
    const bucket = byType[task.type];
    if (bucket) {
      bucket.total += 1;
      if (task.status === 'done') bucket.done += 1;
      else bucket.planned += 1;
    }
  }

  const dayMap = new Map(dayRecords.map((d) => [d.date, d]));
  let outputDaysCount = 0;
  const pastDaysWithoutOutput: string[] = [];

  for (const key of weekDayKeys) {
    const rec = dayMap.get(key);
    const hasOutput = Boolean(rec?.output && rec.output.trim().length > 0);
    if (hasOutput) {
      outputDaysCount += 1;
    } else if (key < todayKey) {
      pastDaysWithoutOutput.push(key);
    }
  }

  return {
    byType,
    outputDaysCount,
    pastDaysWithoutOutput,
    repeatedMoveTasks: weekTasks.filter((t) => t.moveCount >= 2),
    unfinishedTasks: weekTasks.filter((t) => t.status === 'planned'),
  };
}

export async function exportBackup(
  database: TrackerDatabase = defaultDb
): Promise<BackupPayload> {
  const exportedAt = Date.now();
  const settings = await ensureSettings(database);
  const updatedSettings: SettingsRecord = {
    ...settings,
    lastExportAt: exportedAt,
  };
  await database.settings.put(updatedSettings);

  const [tasks, inbox, days, weeks] = await Promise.all([
    database.tasks.toArray(),
    database.inbox.toArray(),
    database.days.toArray(),
    database.weeks.toArray(),
  ]);

  notifyCrossTabSync();

  return {
    schemaVersion: 1,
    exportedAt,
    tasks,
    inbox,
    days,
    weeks,
    settings: updatedSettings,
  };
}

export function parseAndValidateBackup(rawJson: string): {
  payload: BackupPayload;
  summary: BackupSummary;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Файл не является корректным JSON');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Некорректная структура файла бэкапа');
  }

  const obj = parsed as Partial<BackupPayload>;
  if (obj.schemaVersion !== 1) {
    throw new Error(`Неподдерживаемая версия схемы: ${String(obj.schemaVersion)}`);
  }
  if (
    !Array.isArray(obj.tasks) ||
    !Array.isArray(obj.inbox) ||
    !Array.isArray(obj.days) ||
    !Array.isArray(obj.weeks) ||
    !obj.settings ||
    typeof obj.settings !== 'object'
  ) {
    throw new Error('В файле отсутствуют обязательные разделы данных');
  }

  const payload = obj as BackupPayload;
  return {
    payload,
    summary: {
      schemaVersion: payload.schemaVersion,
      exportedAt: payload.exportedAt ?? Date.now(),
      tasksCount: payload.tasks.length,
      inboxCount: payload.inbox.length,
      daysCount: payload.days.length,
      weeksCount: payload.weeks.length,
    },
  };
}

export async function importBackup(
  payload: BackupPayload,
  database: TrackerDatabase = defaultDb
): Promise<void> {
  await database.transaction(
    'rw',
    [database.tasks, database.inbox, database.days, database.weeks, database.settings],
    async () => {
      await Promise.all([
        database.tasks.clear(),
        database.inbox.clear(),
        database.days.clear(),
        database.weeks.clear(),
        database.settings.clear(),
      ]);

      if (payload.tasks.length > 0) await database.tasks.bulkPut(payload.tasks);
      if (payload.inbox.length > 0) await database.inbox.bulkPut(payload.inbox);
      if (payload.days.length > 0) await database.days.bulkPut(payload.days);
      if (payload.weeks.length > 0) await database.weeks.bulkPut(payload.weeks);

      await database.settings.put({
        ...DEFAULT_SETTINGS,
        ...payload.settings,
        id: 'singleton',
      });
    }
  );

  notifyCrossTabSync();
}
