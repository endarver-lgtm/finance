import { useState } from 'react';
import type { WeekStats } from '../db/operations';
import {
  TASK_TYPE_ORDER,
  type SettingsRecord,
  type Task,
  type TaskType,
  type WeekRecord,
} from '../types/models';
import { formatDayHeader, getNextWeekStartKey, getWeekDayKeys } from '../utils/dates';
import { IconClose } from './Icons';
import { ModalBackdrop } from './ModalBackdrop';

interface ReviewModalProps {
  week: WeekRecord;
  stats: WeekStats;
  settings: SettingsRecord;
  nextWeekCounts: Record<string, number>;
  onSaveNextWeekNote: (note: string) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onMoveTaskToDate: (task: Task, targetDate: string, makeMain?: boolean) => Promise<void>;
  onMakeMainNearest: (task: Task) => Promise<void>;
  onDeleteTask: (task: Task) => Promise<void>;
  onFinishReviewAndStartNextWeek: () => Promise<void>;
  onClose: () => void;
}

export function ReviewModal({
  week,
  stats,
  settings,
  nextWeekCounts,
  onSaveNextWeekNote,
  onExportBackup,
  onMoveTaskToDate,
  onMakeMainNearest,
  onDeleteTask,
  onFinishReviewAndStartNextWeek,
  onClose,
}: ReviewModalProps) {
  const [note, setNote] = useState(week.nextWeekNote ?? '');
  const [noteSaved, setNoteSaved] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const nextWeekKey = getNextWeekStartKey(week.weekStart);
  const nextWeekDays = getWeekDayKeys(nextWeekKey);
  const [moveTargets, setMoveTargets] = useState<Record<string, string>>({});

  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const needsBackup =
    !settings.lastExportAt || Date.now() - settings.lastExportAt > sevenDaysMs;

  async function handleSaveNote() {
    await onSaveNextWeekNote(note);
    setNoteSaved(true);
    setTimeout(() => setNoteSaved(false), 1800);
  }

  async function handleMoveUnfinished(task: Task) {
    setActionError(null);
    const chosenDate = moveTargets[task.id] ?? nextWeekDays[0];
    try {
      await onMoveTaskToDate(task, chosenDate, false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Не удалось перенести задачу');
    }
  }

  return (
    <ModalBackdrop label="Ревью недели" wide onClose={onClose}>
      <div className="modal-header">
        <h2 className="modal-title">Ревью недели</h2>
        <button type="button" className="btn-close-icon" onClick={onClose} aria-label="Закрыть">
          <IconClose />
        </button>
      </div>

      {needsBackup && (
        <div className="banner banner-warning">
          <span>
            Резервная копия не делалась больше 7 дней — данные хранятся только на этом устройстве
          </span>
          <button type="button" className="btn btn-sm" onClick={onExportBackup}>
            Скачать бэкап
          </button>
        </div>
      )}

      <div className="review-block">
        <h3>Выполнение по типам</h3>
        <table className="review-table tabular">
          <thead>
            <tr>
              <th>Тип</th>
              <th>Сделано</th>
              <th>Осталось</th>
            </tr>
          </thead>
          <tbody>
            {TASK_TYPE_ORDER.map((t: TaskType) => {
              const b = stats.byType[t];
              return (
                <tr key={t}>
                  <td>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span className={`type-dot dot-${t}`} />
                      {settings.typeLabels[t]}
                    </span>
                  </td>
                  <td>{b.done}</td>
                  <td>{b.planned}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="review-block">
        <h3>Выхлопы дней</h3>
        <div className="tabular">
          Заполнено: <strong>{stats.outputDaysCount} / 7</strong>
        </div>
        {stats.pastDaysWithoutOutput.length > 0 ? (
          <div className="muted">
            Без выхлопа:{' '}
            {stats.pastDaysWithoutOutput
              .map((d) => {
                const h = formatDayHeader(d);
                return `${h.weekday} (${h.dateLabel})`;
              })
              .join(', ')}
          </div>
        ) : (
          <div className="muted">Все прошедшие дни с выхлопом</div>
        )}
      </div>

      {stats.repeatedMoveTasks.length > 0 && (
        <div className="review-block">
          <h3>Переносились 2+ раза ({stats.repeatedMoveTasks.length})</h3>
          {stats.repeatedMoveTasks.map((task) => (
            <div key={task.id} className="inbox-row">
              <div className="inbox-text">
                <div style={{ fontWeight: 500 }}>{task.title}</div>
                <div className="muted tabular">
                  {settings.typeLabels[task.type]} · переносов: {task.moveCount}
                </div>
              </div>
              <div className="inbox-controls">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onMakeMainNearest(task)}
                >
                  Главной на ближайший день
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => onDeleteTask(task)}
                >
                  Удалить
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="review-block">
        <h3>Что меняю на следующей неделе</h3>
        <textarea
          rows={2}
          maxLength={300}
          className="textarea"
          placeholder="Например: меньше встреч до обеда, минимум 1 отклик с утра"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button type="button" className="btn btn-sm" onClick={handleSaveNote}>
            Сохранить заметку
          </button>
          {noteSaved && <span className="muted">Сохранено</span>}
        </div>
      </div>

      <div className="review-block">
        <h3>Невыполненные задачи ({stats.unfinishedTasks.length})</h3>
        {actionError && <div className="error-text">{actionError}</div>}
        {stats.unfinishedTasks.length === 0 ? (
          <div className="muted">Незакрытых задач нет</div>
        ) : (
          <div className="inbox-list">
            {stats.unfinishedTasks.map((task) => {
              const selectedDay = moveTargets[task.id] ?? nextWeekDays[0];
              return (
                <div key={task.id} className="inbox-row">
                  <div className="inbox-text">
                    <div style={{ fontWeight: 500 }}>{task.title}</div>
                    <div className="muted">{settings.typeLabels[task.type]}</div>
                  </div>
                  <div className="inbox-controls">
                    <select
                      className="select"
                      value={selectedDay}
                      onChange={(e) =>
                        setMoveTargets((prev) => ({ ...prev, [task.id]: e.target.value }))
                      }
                    >
                      {nextWeekDays.map((d) => {
                        const h = formatDayHeader(d);
                        const cnt = nextWeekCounts[d] ?? 0;
                        return (
                          <option key={d} value={d}>
                            {h.weekday}, {h.dateLabel} ({cnt})
                          </option>
                        );
                      })}
                    </select>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleMoveUnfinished(task)}
                    >
                      Перенести
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => onDeleteTask(task)}
                    >
                      Удалить
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="modal-footer">
        <button type="button" className="btn" onClick={onClose}>
          Закрыть
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={async () => {
            await onSaveNextWeekNote(note);
            await onFinishReviewAndStartNextWeek();
            onClose();
          }}
        >
          Начать следующую неделю
        </button>
      </div>
    </ModalBackdrop>
  );
}
