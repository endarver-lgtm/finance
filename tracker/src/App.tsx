import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ContactBanner } from './components/ContactBanner';
import { HeaderBar } from './components/HeaderBar';
import { InboxSection } from './components/InboxSection';
import { MoveModal } from './components/MoveModal';
import { ReviewModal } from './components/ReviewModal';
import { SettingsModal } from './components/SettingsModal';
import { TaskModal } from './components/TaskModal';
import { WeekGrid } from './components/WeekGrid';
import {
  DEFAULT_SETTINGS,
  db,
  requestPersistentStorage,
  subscribeCrossTabSync,
} from './db/database';
import {
  addInboxItem,
  computeWeekStats,
  createTask,
  deleteInboxItem,
  deleteTask,
  ensureSettings,
  ensureWeek,
  exportBackup,
  importBackup,
  moveTask,
  promoteInboxItemToTask,
  setDayOutput,
  toggleMainTask,
  toggleTaskStatus,
  updateSettings,
  updateTask,
  updateWeekMeta,
  type CreateTaskInput,
} from './db/operations';
import type { BackupPayload, DayRecord, InboxItem, Task, TaskType } from './types/models';
import { isInsideContactWindow } from './utils/contactWindow';
import {
  findNearestDayInWeekOrNext,
  getNextWeekStartKey,
  getPrevWeekStartKey,
  getTodayKey,
  getWeekDayKeys,
  getWeekStartKey,
} from './utils/dates';
import { isIosSafariWithoutStandalone } from './utils/iosPwa';

export function App() {
  const [weekStartKey, setWeekStartKey] = useState<string>(() => getWeekStartKey(new Date()));
  const [focusTodayTick, setFocusTodayTick] = useState(0);
  const [now, setNow] = useState<Date>(() => new Date());
  const [syncTick, setSyncTick] = useState(0);
  const tipKey = 'tracker_ios_tip_dismissed';
  const [iosTipDismissed, setIosTipDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(tipKey) === '1';
    } catch {
      return false;
    }
  });

  const [taskModal, setTaskModal] = useState<
    | { mode: 'create'; date: string }
    | { mode: 'edit'; task: Task }
    | null
  >(null);
  const [moveModal, setMoveModal] = useState<{ task: Task; initialMakeMain?: boolean } | null>(null);
  const [showReview, setShowReview] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const inboxInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void ensureSettings();
    void requestPersistentStorage();
    const unsubscribe = subscribeCrossTabSync(() => setSyncTick((t) => t + 1));
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    void ensureWeek(weekStartKey);
  }, [weekStartKey]);

  const settings =
    useLiveQuery(() => db.settings.get('singleton'), [syncTick]) ?? DEFAULT_SETTINGS;

  const weekRecord = useLiveQuery(() => db.weeks.get(weekStartKey), [weekStartKey, syncTick]);

  const prevWeekStartKey = getPrevWeekStartKey(weekStartKey);
  const prevWeekRecord = useLiveQuery(
    () => db.weeks.get(prevWeekStartKey),
    [prevWeekStartKey, syncTick]
  );

  const weekDayKeys = useMemo(() => getWeekDayKeys(weekStartKey), [weekStartKey]);
  const nextWeekStartKey = getNextWeekStartKey(weekStartKey);
  const nextWeekDayKeys = useMemo(() => getWeekDayKeys(nextWeekStartKey), [nextWeekStartKey]);

  const rangeStart = weekDayKeys[0];
  const rangeEnd = nextWeekDayKeys[6];

  const twoWeekTasks =
    useLiveQuery(
      () => db.tasks.where('date').between(rangeStart, rangeEnd, true, true).toArray(),
      [rangeStart, rangeEnd, syncTick]
    ) ?? [];

  const weekDays =
    useLiveQuery(
      () => db.days.where('date').between(weekDayKeys[0], weekDayKeys[6], true, true).toArray(),
      [weekDayKeys, syncTick]
    ) ?? [];

  const inboxItems =
    useLiveQuery(() => db.inbox.orderBy('createdAt').reverse().toArray(), [syncTick]) ?? [];

  const todayKey = getTodayKey(now);

  const { weekTasks, tasksByDay, countByDate } = useMemo(() => {
    const byDay: Record<string, Task[]> = {};
    const counts: Record<string, number> = {};
    const currentWeekSet = new Set(weekDayKeys);
    const inWeek: Task[] = [];

    for (const t of twoWeekTasks) {
      if (!byDay[t.date]) byDay[t.date] = [];
      byDay[t.date].push(t);
      counts[t.date] = (counts[t.date] ?? 0) + 1;
      if (currentWeekSet.has(t.date)) {
        inWeek.push(t);
      }
    }
    return { weekTasks: inWeek, tasksByDay: byDay, countByDate: counts };
  }, [twoWeekTasks, weekDayKeys]);

  const daysByKey = useMemo(() => {
    const map: Record<string, DayRecord | undefined> = {};
    for (const d of weekDays) map[d.date] = d;
    return map;
  }, [weekDays]);

  const stats = useMemo(
    () => computeWeekStats(weekTasks, weekDays, weekRecord, weekDayKeys, todayKey),
    [weekTasks, weekDays, weekRecord, weekDayKeys, todayKey]
  );

  const activeContactWindow = useMemo(
    () => isInsideContactWindow(settings.contactWindows, now),
    [settings.contactWindows, now]
  );

  const showIosPrompt = !iosTipDismissed && isIosSafariWithoutStandalone();
  const prevNote = prevWeekRecord?.nextWeekNote?.trim() || '';

  async function handleSaveCreate(input: CreateTaskInput) {
    await createTask(input);
  }

  async function handleConfirmMove(task: Task, targetDate: string, makeMain: boolean) {
    await moveTask(task.id, targetDate, { makeMain });
  }

  async function handleDropTask(taskId: string, targetDateKey: string) {
    await moveTask(taskId, targetDateKey);
  }

  async function handlePromoteInbox(item: InboxItem, date: string, taskType: TaskType) {
    await promoteInboxItemToTask(item.id, { date, type: taskType });
  }

  async function handleMakeMainNearest(task: Task) {
    const candidates = findNearestDayInWeekOrNext(task.date, now);
    const target = candidates[0];
    if (target) {
      await moveTask(task.id, target, { makeMain: true });
      return;
    }
    setMoveModal({ task, initialMakeMain: true });
  }

  async function handleExportBackup() {
    const payload = await exportBackup();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weekly-tracker-backup-${getTodayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportBackup(payload: BackupPayload) {
    await importBackup(payload);
  }

  return (
    <div className="app-shell">
      <HeaderBar
        weekStartKey={weekStartKey}
        onPrevWeek={() => setWeekStartKey((w) => getPrevWeekStartKey(w))}
        onNextWeek={() => setWeekStartKey((w) => getNextWeekStartKey(w))}
        onToday={() => {
          setWeekStartKey(getWeekStartKey(new Date()));
          setFocusTodayTick((t) => t + 1);
        }}
        onOpenReview={() => setShowReview(true)}
        onOpenSettings={() => setShowSettings(true)}
      />

      {showIosPrompt && (
        <div className="banner banner-note">
          <span>
            iPhone/iPad: нажмите «Поделиться» → «На экран Домой», чтобы трекер работал как отдельное
            приложение офлайн.
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setIosTipDismissed(true);
              try {
                localStorage.setItem(tipKey, '1');
              } catch {
                // Ignore storage errors
              }
            }}
          >
            Понятно
          </button>
        </div>
      )}

      <ContactBanner
        activeWindow={activeContactWindow}
        inboxCount={inboxItems.length}
        onFocusInbox={() => inboxInputRef.current?.focus()}
      />

      {prevNote && (
        <div className="banner banner-note">
          <div>
            <span className="banner-label">Из ревью прошлой недели:</span>
            <span>{prevNote}</span>
          </div>
        </div>
      )}

      <WeekGrid
        dayKeys={weekDayKeys}
        focusTodayTick={focusTodayTick}
        tasksByDay={tasksByDay}
        daysByKey={daysByKey}
        typeLabels={settings.typeLabels}
        onAddTask={(dateKey) => setTaskModal({ mode: 'create', date: dateKey })}
        onDropTask={(taskId, targetDateKey) => void handleDropTask(taskId, targetDateKey)}
        onToggleDone={(t) => void toggleTaskStatus(t.id)}
        onToggleMain={(t) => void toggleMainTask(t.id)}
        onEditTask={(t) => setTaskModal({ mode: 'edit', task: t })}
        onOpenMove={(t) => setMoveModal({ task: t })}
        onMakeMainNearest={(t) => void handleMakeMainNearest(t)}
        onDeleteTask={(t) => void deleteTask(t.id)}
        onSaveOutput={(dateKey, output) => void setDayOutput(dateKey, output)}
      />

      <InboxSection
        items={inboxItems}
        weekDayKeys={weekDayKeys}
        todayKey={todayKey}
        typeLabels={settings.typeLabels}
        inputRef={inboxInputRef}
        onAddInbox={async (text) => {
          await addInboxItem(text);
        }}
        onPromoteInbox={handlePromoteInbox}
        onDeleteInbox={deleteInboxItem}
      />

      {taskModal && (
        <TaskModal
          mode={taskModal.mode}
          initialDate={taskModal.mode === 'create' ? taskModal.date : taskModal.task.date}
          task={taskModal.mode === 'edit' ? taskModal.task : undefined}
          typeLabels={settings.typeLabels}
          onSaveCreate={handleSaveCreate}
          onSaveEdit={async (taskId, patch) => {
            await updateTask(taskId, patch);
          }}
          onOpenMove={(t) => setMoveModal({ task: t })}
          onDelete={async (t) => {
            await deleteTask(t.id);
          }}
          onClose={() => setTaskModal(null)}
        />
      )}

      {moveModal && (
        <MoveModal
          task={moveModal.task}
          countByDate={countByDate}
          initialMakeMain={moveModal.initialMakeMain}
          onConfirmMove={handleConfirmMove}
          onClose={() => setMoveModal(null)}
        />
      )}

      {showReview && weekRecord && (
        <ReviewModal
          week={weekRecord}
          stats={stats}
          settings={settings}
          nextWeekCounts={countByDate}
          onSaveNextWeekNote={async (nextWeekNote) => {
            await updateWeekMeta(weekStartKey, { nextWeekNote });
          }}
          onExportBackup={handleExportBackup}
          onMoveTaskToDate={async (task, targetDate, makeMain = false) => {
            await moveTask(task.id, targetDate, { makeMain });
          }}
          onMakeMainNearest={handleMakeMainNearest}
          onDeleteTask={async (t) => {
            await deleteTask(t.id);
          }}
          onFinishReviewAndStartNextWeek={async () => {
            await updateWeekMeta(weekStartKey, { reviewedAt: Date.now() });
            await ensureWeek(nextWeekStartKey);
            setWeekStartKey(nextWeekStartKey);
          }}
          onClose={() => setShowReview(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onSaveSettings={async (patch) => {
            await updateSettings(patch);
          }}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
