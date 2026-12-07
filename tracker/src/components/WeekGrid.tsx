import { useEffect, useRef, useState } from 'react';
import type { DayRecord, Task, TaskType } from '../types/models';
import { formatDayHeader, isTodayKey } from '../utils/dates';
import { IconPlus } from './Icons';
import { TaskCard } from './TaskCard';

interface DayOutputFieldProps {
  dateKey: string;
  initialValue: string;
  onSaveOutput: (dateKey: string, value: string) => void;
}

function DayOutputField({ dateKey, initialValue, onSaveOutput }: DayOutputFieldProps) {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    setValue(initialValue);
  }, [initialValue, dateKey]);

  return (
    <div className="day-output-box">
      <label className="day-output-label" htmlFor={`output-${dateKey}`}>
        Выхлоп дня
      </label>
      <input
        id={`output-${dateKey}`}
        type="text"
        maxLength={200}
        className="day-output-input"
        placeholder="Итог дня"
        value={value}
        onChange={(e) => {
          const next = e.target.value.slice(0, 200);
          setValue(next);
          onSaveOutput(dateKey, next);
        }}
      />
    </div>
  );
}

interface WeekGridProps {
  dayKeys: string[];
  focusTodayTick?: number;
  tasksByDay: Record<string, Task[]>;
  daysByKey: Record<string, DayRecord | undefined>;
  typeLabels: Record<TaskType, string>;
  onAddTask: (dateKey: string) => void;
  onDropTask: (taskId: string, targetDateKey: string) => void;
  onToggleDone: (task: Task) => void;
  onToggleMain: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onOpenMove: (task: Task) => void;
  onMakeMainNearest: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onSaveOutput: (dateKey: string, output: string) => void;
}

function sortDayTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.isMain !== b.isMain) return a.isMain ? -1 : 1;
    if (a.status !== b.status) return a.status === 'planned' ? -1 : 1;
    return a.createdAt - b.createdAt;
  });
}

export function WeekGrid({
  dayKeys,
  focusTodayTick = 0,
  tasksByDay,
  daysByKey,
  typeLabels,
  onAddTask,
  onDropTask,
  onToggleDone,
  onToggleMain,
  onEditTask,
  onOpenMove,
  onMakeMainNearest,
  onDeleteTask,
  onSaveOutput,
}: WeekGridProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const todayColRef = useRef<HTMLDivElement>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);

  // Focus today's column horizontally when opening week or pressing Сегодня
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    if (wrap.scrollWidth <= wrap.clientWidth) return;

    const todayCol = todayColRef.current;
    if (todayCol) {
      const colLeft = Math.max(0, todayCol.offsetLeft - wrap.offsetLeft);
      const targetLeft =
        wrap.clientWidth >= 769
          ? Math.max(0, colLeft - (wrap.clientWidth - todayCol.offsetWidth) / 2)
          : colLeft;
      if (typeof wrap.scrollTo === 'function') {
        wrap.scrollTo({
          left: targetLeft,
          behavior: focusTodayTick > 0 ? 'smooth' : 'auto',
        });
      } else {
        wrap.scrollLeft = targetLeft;
      }
    } else {
      wrap.scrollLeft = 0;
    }
  }, [dayKeys, focusTodayTick]);

  // Desktop mouse wheel inside week columns area scrolls horizontally
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const handleWheel = (e: WheelEvent) => {
      if (wrap.scrollWidth <= wrap.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
        const atLeft = wrap.scrollLeft <= 1;
        const atRight = wrap.scrollLeft + wrap.clientWidth >= wrap.scrollWidth - 1;
        if ((e.deltaY < 0 && !atLeft) || (e.deltaY > 0 && !atRight)) {
          e.preventDefault();
          wrap.scrollLeft += e.deltaY;
        }
      }
    };

    wrap.addEventListener('wheel', handleWheel, { passive: false });
    return () => wrap.removeEventListener('wheel', handleWheel);
  }, []);

  function handleWrapDragOver(e: React.DragEvent<HTMLDivElement>) {
    const wrap = wrapRef.current;
    if (!wrap || wrap.scrollWidth <= wrap.clientWidth) return;
    const rect = wrap.getBoundingClientRect();
    const edge = 64;
    if (e.clientX - rect.left < edge) {
      wrap.scrollLeft -= 14;
    } else if (rect.right - e.clientX < edge) {
      wrap.scrollLeft += 14;
    }
  }

  return (
    <div ref={wrapRef} className="week-grid-wrap" onDragOver={handleWrapDragOver}>
      <section className="week-grid" aria-label="Недельная сетка задач">
        {dayKeys.map((dateKey) => {
          const header = formatDayHeader(dateKey);
          const today = isTodayKey(dateKey);
          const dayTasks = sortDayTasks(tasksByDay[dateKey] ?? []);
          const dayOutput = daysByKey[dateKey]?.output ?? '';
          const isDropTarget = dragOverDate === dateKey && draggedTaskId !== null;

          return (
            <div
              key={dateKey}
              ref={today ? todayColRef : undefined}
              className={`day-column ${today ? 'day-column-today' : ''} ${
                isDropTarget ? 'day-column-drop-target' : ''
              }`}
              data-testid={`day-col-${dateKey}`}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverDate !== dateKey) {
                  setDragOverDate(dateKey);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDragOverDate((cur) => (cur === dateKey ? null : cur));
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                const droppedId = e.dataTransfer.getData('text/plain') || draggedTaskId;
                setDragOverDate(null);
                setDraggedTaskId(null);
                if (droppedId) {
                  onDropTask(droppedId, dateKey);
                }
              }}
            >
              <div className="day-header">
                <div className="day-title-group">
                  <span className="day-weekday">{header.weekday}</span>
                  <span className="day-date">{header.dateLabel}</span>
                </div>
                <span className="day-count-badge tabular">{dayTasks.length}</span>
              </div>

              <div className="day-body">
                {dayTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    typeLabel={typeLabels[task.type]}
                    isDragging={draggedTaskId === task.id}
                    onDragStart={(t, e) => {
                      setDraggedTaskId(t.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', t.id);
                    }}
                    onDragEnd={() => {
                      setDraggedTaskId(null);
                      setDragOverDate(null);
                    }}
                    onToggleDone={onToggleDone}
                    onToggleMain={onToggleMain}
                    onEdit={onEditTask}
                    onOpenMove={onOpenMove}
                    onMakeMainNearest={onMakeMainNearest}
                    onDelete={onDeleteTask}
                  />
                ))}

                <button
                  type="button"
                  className="btn day-add-btn"
                  onClick={() => onAddTask(dateKey)}
                >
                  <IconPlus size={15} />
                  <span>Добавить задачу</span>
                </button>
              </div>

              <DayOutputField
                dateKey={dateKey}
                initialValue={dayOutput}
                onSaveOutput={onSaveOutput}
              />
            </div>
          );
        })}
      </section>
    </div>
  );
}
