import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '../App';
import { TrackerDatabase, db } from '../db/database';
import {
  addInboxItem,
  computeWeekStats,
  createTask,
  deleteTask,
  ensureSettings,
  ensureWeek,
  exportBackup,
  importBackup,
  moveTask,
  parseAndValidateBackup,
  promoteInboxItemToTask,
  setDayOutput,
  toggleTaskStatus,
} from '../db/operations';
import { isInsideContactWindow } from '../utils/contactWindow';
import { getWeekDayKeys, getWeekStartKey } from '../utils/dates';

let testDb: TrackerDatabase;

beforeEach(async () => {
  testDb = new TrackerDatabase(`TestDB-${Date.now()}-${Math.random()}`);
  await testDb.open();
  await ensureSettings(testDb);
});

afterEach(async () => {
  await testDb.delete();
});

describe('Weekly Tracker domain logic', () => {
  it('allows adding any number of tasks to a day without day limit', async () => {
    const day = '2026-11-09';
    for (let i = 1; i <= 6; i++) {
      const task = await createTask({ title: `Задача ${i}`, type: 'work', date: day }, testDb);
      expect(task.title).toBe(`Задача ${i}`);
    }
    expect(await testDb.tasks.where('date').equals(day).count()).toBe(6);
  });

  it('keeps at most one main task per day', async () => {
    const day = '2026-11-09';
    const t1 = await createTask({ title: 'Главная 1', type: 'work', date: day, isMain: true }, testDb);
    const t2 = await createTask({ title: 'Главная 2', type: 'study', date: day, isMain: true }, testDb);

    const fetched1 = await testDb.tasks.get(t1.id);
    const fetched2 = await testDb.tasks.get(t2.id);
    expect(fetched1?.isMain).toBe(false);
    expect(fetched2?.isMain).toBe(true);
  });

  it('moves task in place, increments moveCount, and flags 2+ moves', async () => {
    const mon = '2026-11-09';
    const tue = '2026-11-10';
    const wed = '2026-11-11';

    const t = await createTask({ title: 'Сделать резюме', type: 'jobsearch', date: mon }, testDb);

    await moveTask(t.id, tue, {}, testDb);
    const afterFirstMove = await testDb.tasks.get(t.id);
    expect(afterFirstMove?.date).toBe(tue);
    expect(afterFirstMove?.moveCount).toBe(1);

    await moveTask(t.id, wed, {}, testDb);
    const afterSecondMove = await testDb.tasks.get(t.id);
    expect(afterSecondMove?.date).toBe(wed);
    expect(afterSecondMove?.moveCount).toBe(2);

    const weekTasks = await testDb.tasks.where('date').between('2026-11-09', '2026-11-15', true, true).toArray();
    const stats = computeWeekStats(
      weekTasks,
      [],
      await testDb.weeks.get('2026-11-09'),
      getWeekDayKeys('2026-11-09'),
      '2026-11-12'
    );
    expect(stats.repeatedMoveTasks.map((x) => x.id)).toContain(t.id);
  });

  it('promotes inbox items atomically', async () => {
    const mon = '2026-11-09';
    const item = await addInboxItem('Позвонить клиенту насчёт ТЗ', testDb);
    const promoted = await promoteInboxItemToTask(item.id, { date: mon, type: 'work' }, testDb);

    expect(promoted.title).toBe('Позвонить клиенту насчёт ТЗ');
    expect(await testDb.inbox.count()).toBe(0);
    expect(await testDb.tasks.count()).toBe(1);
  });

  it('computes done counts, outputs, and past days without output', async () => {
    const wStart = '2026-11-09';
    await ensureWeek(wStart, testDb);

    const t1 = await createTask({ title: 'Лендинг правки', type: 'gig', date: '2026-11-09' }, testDb);
    await createTask({ title: 'Ещё задача', type: 'work', date: '2026-11-10' }, testDb);
    await toggleTaskStatus(t1.id, testDb);

    await setDayOutput('2026-11-09', 'Закрыл правки', testDb);

    const weekDayKeys = getWeekDayKeys(wStart);
    const tasks = await testDb.tasks.where('date').between(weekDayKeys[0], weekDayKeys[6], true, true).toArray();
    const days = await testDb.days.where('date').between(weekDayKeys[0], weekDayKeys[6], true, true).toArray();
    const week = await testDb.weeks.get(wStart);

    const stats = computeWeekStats(tasks, days, week, weekDayKeys, '2026-11-11');
    expect(stats.byType.gig.done).toBe(1);
    expect(stats.byType.work.planned).toBe(1);
    expect(stats.outputDaysCount).toBe(1);
    expect(stats.pastDaysWithoutOutput).toEqual(['2026-11-10']);
  });

  it('detects active contact windows accurately', () => {
    const windows = [
      { id: '1', start: '12:00', end: '12:30' },
      { id: '2', start: '17:00', end: '17:30' },
    ];
    expect(isInsideContactWindow(windows, new Date(2026, 10, 12, 12, 15))?.id).toBe('1');
    expect(isInsideContactWindow(windows, new Date(2026, 10, 12, 12, 30))).toBeNull();
    expect(isInsideContactWindow(windows, new Date(2026, 10, 12, 17, 0))?.id).toBe('2');
  });

  it('exports and imports JSON backup cleanly and records lastExportAt', async () => {
    await createTask({ title: 'Задача бэкапа', type: 'study', date: '2026-11-09' }, testDb);
    await addInboxItem('Входящее для бэкапа', testDb);
    await setDayOutput('2026-11-09', 'Итог дня', testDb);

    const payload = await exportBackup(testDb);
    expect(payload.schemaVersion).toBe(1);
    expect(payload.settings.lastExportAt).toBeTruthy();

    const json = JSON.stringify(payload);
    const validated = parseAndValidateBackup(json);
    expect(validated.summary.tasksCount).toBe(1);
    expect(validated.summary.inboxCount).toBe(1);
    expect(validated.summary.daysCount).toBe(1);

    await deleteTask(payload.tasks[0].id, testDb);
    expect(await testDb.tasks.count()).toBe(0);

    await importBackup(validated.payload, testDb);
    expect(await testDb.tasks.count()).toBe(1);
    expect(await testDb.inbox.count()).toBe(1);
    expect(await testDb.days.count()).toBe(1);
  });

  it('handles 500-task database query and review calculation well under 300ms', async () => {
    const batch = [];
    for (let i = 0; i < 500; i++) {
      const weekOffset = Math.floor(i / 21);
      const dayInWeek = i % 7;
      const d = new Date(2026, 0, 5 + weekOffset * 7 + dayInWeek);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      batch.push({
        id: `task-${i}`,
        title: `Задача номер ${i}`,
        type: (['study', 'skills', 'work', 'jobsearch', 'gig'] as const)[i % 5],
        date: `${yyyy}-${mm}-${dd}`,
        status: (i % 2 === 0 ? 'done' : 'planned') as 'done' | 'planned',
        isMain: i % 3 === 0,
        estimateMin: 30,
        moveCount: i % 4 === 0 ? 2 : 0,
        note: '',
        createdAt: Date.now() + i,
        doneAt: i % 2 === 0 ? Date.now() : null,
      });
    }
    await testDb.tasks.bulkAdd(batch);

    const start = performance.now();
    const weekKeys = getWeekDayKeys('2026-01-05');
    const weekTasks = await testDb.tasks
      .where('date')
      .between(weekKeys[0], weekKeys[6], true, true)
      .toArray();
    const stats = computeWeekStats(weekTasks, [], undefined, weekKeys, '2026-01-10');
    const elapsed = performance.now() - start;

    expect(weekTasks.length).toBeGreaterThan(0);
    expect(stats.byType.work.total).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(300);
  });
});

describe('Weekly Tracker E2E UI workflow', () => {
  beforeEach(async () => {
    await db.tasks.clear();
    await db.inbox.clear();
    await db.days.clear();
    await db.weeks.clear();
    await db.settings.clear();
  });

  it('adds tasks, closes modal on backdrop click, supports drag-and-drop between days, and removes quotas/money UI', async () => {
    render(createElement(App));

    expect(await screen.findByText('Недельный трекер')).toBeTruthy();
    expect(screen.queryByText(/Квоты/i)).toBeNull();
    expect(screen.queryByText(/Подработка:/i)).toBeNull();

    const addButtons = screen.getAllByRole('button', { name: /Добавить задачу/i });
    expect(addButtons.length).toBe(7);

    // Clicking backdrop closes modal
    fireEvent.click(addButtons[0]);
    const dialog = await screen.findByRole('dialog');
    fireEvent.mouseDown(dialog);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    // Reopen and create task in Monday
    fireEvent.click(addButtons[0]);
    const titleInput = await screen.findByPlaceholderText(/Откликнуться на 3 вакансии/i);
    fireEvent.change(titleInput, { target: { value: 'Отправить 5 откликов' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    await waitFor(() => {
      expect(screen.getByText('Отправить 5 откликов')).toBeTruthy();
    });

    // Drag and drop task from Monday to Tuesday
    const weekDays = getWeekDayKeys(getWeekStartKey(new Date()));
    const tueCol = screen.getByTestId(`day-col-${weekDays[1]}`);
    const card = screen.getByText('Отправить 5 откликов').closest('article')!;
    const createdTask = (await db.tasks.toArray())[0];

    const dataStore: Record<string, string> = {};
    const dt = {
      setData: (k: string, v: string) => {
        dataStore[k] = v;
      },
      getData: (k: string) => dataStore[k] ?? '',
      effectAllowed: 'move',
      dropEffect: 'move',
    };

    fireEvent.dragStart(card, { dataTransfer: dt });
    fireEvent.dragOver(tueCol, { dataTransfer: dt });
    fireEvent.drop(tueCol, { dataTransfer: dt });

    await waitFor(async () => {
      const moved = await db.tasks.get(createdTask.id);
      expect(moved?.date).toBe(weekDays[1]);
      expect(moved?.moveCount).toBe(1);
    });
  });
});
