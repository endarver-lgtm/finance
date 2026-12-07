import { useState, type FormEvent } from 'react';
import type { Task } from '../types/models';
import { formatDayHeader, getNextWeekStartKey, getWeekDayKeys, getWeekStartKey } from '../utils/dates';
import { IconClose } from './Icons';
import { ModalBackdrop } from './ModalBackdrop';

interface MoveModalProps {
  task: Task;
  countByDate: Record<string, number>;
  initialMakeMain?: boolean;
  onConfirmMove: (task: Task, targetDate: string, makeMain: boolean) => Promise<void>;
  onClose: () => void;
}

export function MoveModal({
  task,
  countByDate,
  initialMakeMain = false,
  onConfirmMove,
  onClose,
}: MoveModalProps) {
  const currentWeek = getWeekStartKey(task.date);
  const nextWeek = getNextWeekStartKey(currentWeek);
  const quickDays = [...getWeekDayKeys(currentWeek), ...getWeekDayKeys(nextWeek)].filter(
    (d) => d !== task.date
  );

  const [targetDate, setTargetDate] = useState<string>(quickDays[0] ?? task.date);
  const [makeMain, setMakeMain] = useState<boolean>(initialMakeMain);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!targetDate) return;
    setError(null);
    setSaving(true);
    try {
      await onConfirmMove(task, targetDate, makeMain);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось перенести задачу');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalBackdrop label="Перенос задачи" onClose={onClose}>
      <div className="modal-header">
        <h2 className="modal-title">Перенести задачу</h2>
        <button type="button" className="btn-close-icon" onClick={onClose} aria-label="Закрыть">
          <IconClose />
        </button>
      </div>

      <div style={{ fontWeight: 500 }}>{task.title}</div>
      <div className="muted tabular">
        Текущий счётчик переносов: {task.moveCount} · после переноса: {task.moveCount + 1}
      </div>

      {error && <div className="error-text">{error}</div>}

      <form onSubmit={handleSubmit} className="form-field" style={{ gap: '12px' }}>
        <div className="form-field">
          <span className="field-label">Быстрый выбор дня</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {quickDays.map((d) => {
              const h = formatDayHeader(d);
              const count = countByDate[d] ?? 0;
              const selected = targetDate === d;
              return (
                <button
                  key={d}
                  type="button"
                  className={`btn btn-sm tabular ${selected ? 'btn-primary' : ''}`}
                  onClick={() => setTargetDate(d)}
                >
                  {h.weekday} {h.dateLabel} ({count})
                </button>
              );
            })}
          </div>
        </div>

        <label className="form-field">
          <span className="field-label">Или укажите дату</span>
          <input
            type="date"
            className="input"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
          />
        </label>

        <label className="check-row-label">
          <input
            type="checkbox"
            className="task-checkbox"
            checked={makeMain}
            onChange={(e) => setMakeMain(e.target.checked)}
          />
          <span>Сделать главной на выбранный день</span>
        </label>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            Перенести
          </button>
        </div>
      </form>
    </ModalBackdrop>
  );
}
