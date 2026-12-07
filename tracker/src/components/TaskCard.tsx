import type { Task } from '../types/models';
import { IconStar } from './Icons';

interface TaskCardProps {
  task: Task;
  typeLabel: string;
  isDragging?: boolean;
  onDragStart?: (task: Task, e: React.DragEvent<HTMLElement>) => void;
  onDragEnd?: () => void;
  onToggleDone: (task: Task) => void;
  onToggleMain: (task: Task) => void;
  onEdit: (task: Task) => void;
  onOpenMove: (task: Task) => void;
  onMakeMainNearest: (task: Task) => void;
  onDelete: (task: Task) => void;
}

export function TaskCard({
  task,
  typeLabel,
  isDragging = false,
  onDragStart,
  onDragEnd,
  onToggleDone,
  onToggleMain,
  onEdit,
  onOpenMove,
  onMakeMainNearest,
  onDelete,
}: TaskCardProps) {
  const showRepeatWarning = task.moveCount >= 2 && task.status === 'planned';

  return (
    <article
      draggable
      onDragStart={(e) => onDragStart?.(task, e)}
      onDragEnd={() => onDragEnd?.()}
      className={`task-card task-card-${task.type} ${task.status === 'done' ? 'task-card-done' : ''} ${
        isDragging ? 'task-card-dragging' : ''
      }`}
      data-testid={`task-card-${task.id}`}
    >
      <div className="task-card-top">
        <span className={`task-type-pill pill-${task.type}`}>
          <span className={`type-dot dot-${task.type}`} aria-hidden="true" />
          <span>{typeLabel}</span>
        </span>

        <button
          type="button"
          className={`star-btn ${task.isMain ? 'star-btn-active' : ''}`}
          onClick={() => onToggleMain(task)}
          title={task.isMain ? 'Убрать метку главной задачи' : 'Сделать главной задачей дня'}
          aria-label={task.isMain ? 'Главная задача' : 'Сделать главной'}
          aria-pressed={task.isMain}
        >
          <IconStar size={16} filled={task.isMain} />
        </button>
      </div>

      <div className="task-main-row">
        <label className="task-check-wrap" aria-label={`Выполнить задачу «${task.title}»`}>
          <input
            type="checkbox"
            className="task-checkbox"
            checked={task.status === 'done'}
            onChange={() => onToggleDone(task)}
          />
        </label>
        <button
          type="button"
          className="task-title-btn"
          onClick={() => onEdit(task)}
          title="Открыть задачу"
        >
          {task.title}
        </button>
      </div>

      {(task.isMain ||
        task.moveCount > 0 ||
        (typeof task.estimateMin === 'number' && task.estimateMin > 0)) && (
        <div className="task-badges tabular">
          {task.isMain && <span className="badge">Главная</span>}
          {task.moveCount > 0 && (
            <span className={`badge ${task.moveCount >= 2 ? 'badge-warn' : ''}`}>
              {task.moveCount > 1 ? `Перенесена ${task.moveCount}` : 'Перенесена'}
            </span>
          )}
          {typeof task.estimateMin === 'number' && task.estimateMin > 0 && (
            <span className="badge">{task.estimateMin} мин</span>
          )}
        </div>
      )}

      {showRepeatWarning && (
        <div className="task-warn-box">
          <span>Перенесена {task.moveCount} раза</span>
          <div className="task-warn-actions">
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
              onClick={() => onDelete(task)}
            >
              Удалить
            </button>
          </div>
        </div>
      )}

      <div className="task-card-footer">
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => onOpenMove(task)}
        >
          Перенести
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => onEdit(task)}
        >
          Открыть
        </button>
      </div>
    </article>
  );
}
