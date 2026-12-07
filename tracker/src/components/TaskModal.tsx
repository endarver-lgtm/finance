import { useState, type FormEvent } from 'react';
import {
  TASK_TYPE_ORDER,
  type Task,
  type TaskType,
} from '../types/models';
import { formatDayHeader } from '../utils/dates';
import { IconClose } from './Icons';
import { ModalBackdrop } from './ModalBackdrop';

interface TaskModalProps {
  mode: 'create' | 'edit';
  initialDate: string;
  task?: Task;
  typeLabels: Record<TaskType, string>;
  onSaveCreate: (input: {
    title: string;
    type: TaskType;
    date: string;
    isMain: boolean;
    estimateMin: number | null;
    note: string;
  }) => Promise<void>;
  onSaveEdit: (
    taskId: string,
    patch: {
      title: string;
      type: TaskType;
      isMain: boolean;
      estimateMin: number | null;
      note: string;
    }
  ) => Promise<void>;
  onOpenMove?: (task: Task) => void;
  onDelete?: (task: Task) => Promise<void>;
  onClose: () => void;
}

const ESTIMATE_OPTIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240];

export function TaskModal({
  mode,
  initialDate,
  task,
  typeLabels,
  onSaveCreate,
  onSaveEdit,
  onOpenMove,
  onDelete,
  onClose,
}: TaskModalProps) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [type, setType] = useState<TaskType>(task?.type ?? 'work');
  const [date, setDate] = useState(task?.date ?? initialDate);
  const [isMain, setIsMain] = useState(task?.isMain ?? false);
  const [estimateMin, setEstimateMin] = useState<string>(
    typeof task?.estimateMin === 'number' && task.estimateMin > 0 ? String(task.estimateMin) : ''
  );
  const [note, setNote] = useState(task?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dayHeader = formatDayHeader(date);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Напишите название как конкретный результат');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const parsedEstimate = estimateMin ? Number(estimateMin) : null;

      if (mode === 'create') {
        await onSaveCreate({
          title: trimmed,
          type,
          date,
          isMain,
          estimateMin: parsedEstimate,
          note,
        });
      } else if (task) {
        await onSaveEdit(task.id, {
          title: trimmed,
          type,
          isMain,
          estimateMin: parsedEstimate,
          note,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить задачу');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalBackdrop label="Задача" onClose={onClose}>
      <div className="modal-header">
        <h2 className="modal-title">
          {mode === 'create'
            ? `Новая задача (${dayHeader.weekday}, ${dayHeader.dateLabel})`
            : 'Редактировать задачу'}
        </h2>
        <button type="button" className="btn-close-icon" onClick={onClose} aria-label="Закрыть">
          <IconClose />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="form-field" style={{ gap: '12px' }}>
        {error && <div className="error-text">{error}</div>}

        <label className="form-field">
          <span className="field-label">Результат (до 100 символов)</span>
          <input
            type="text"
            maxLength={100}
            required
            autoFocus
            className="input"
            placeholder="Например: Откликнуться на 3 вакансии"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>

        <div className="form-row-2">
          <label className="form-field">
            <span className="field-label">Тип</span>
            <select
              className="select"
              value={type}
              onChange={(e) => setType(e.target.value as TaskType)}
            >
              {TASK_TYPE_ORDER.map((t) => (
                <option key={t} value={t}>
                  {typeLabels[t]}
                </option>
              ))}
            </select>
          </label>

          {mode === 'create' ? (
            <label className="form-field">
              <span className="field-label">День</span>
              <input
                type="date"
                className="input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          ) : (
            <div className="form-field">
              <span className="field-label">День</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span>
                  {dayHeader.weekday}, {dayHeader.dateLabel}
                </span>
                {task && onOpenMove && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      onClose();
                      onOpenMove(task);
                    }}
                  >
                    Перенести
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <label className="form-field">
          <span className="field-label">Оценка времени</span>
          <select
            className="select"
            value={estimateMin}
            onChange={(e) => setEstimateMin(e.target.value)}
          >
            <option value="">Без оценки</option>
            {ESTIMATE_OPTIONS.map((m) => (
              <option key={m} value={String(m)}>
                {m} мин
              </option>
            ))}
          </select>
        </label>

        <label className="check-row-label">
          <input
            type="checkbox"
            className="task-checkbox"
            checked={isMain}
            onChange={(e) => setIsMain(e.target.checked)}
          />
          <span>Главная задача дня (не больше одной на день)</span>
        </label>

        <label className="form-field">
          <span className="field-label">Заметка (до 500 символов)</span>
          <textarea
            rows={3}
            maxLength={500}
            className="textarea"
            placeholder="Ссылки, критерии приёмки, контакты"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        <div className="modal-footer">
          {mode === 'edit' && task && onDelete && (
            <button
              type="button"
              className="btn btn-danger"
              style={{ marginRight: 'auto' }}
              onClick={async () => {
                await onDelete(task);
                onClose();
              }}
            >
              Удалить
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            Сохранить
          </button>
        </div>
      </form>
    </ModalBackdrop>
  );
}
