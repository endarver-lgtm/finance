import { useState, type FormEvent, type RefObject } from 'react';
import { TASK_TYPE_ORDER, type InboxItem, type TaskType } from '../types/models';
import { formatDayHeader } from '../utils/dates';

interface InboxSectionProps {
  items: InboxItem[];
  weekDayKeys: string[];
  todayKey: string;
  typeLabels: Record<TaskType, string>;
  inputRef: RefObject<HTMLInputElement>;
  onAddInbox: (text: string) => Promise<void>;
  onPromoteInbox: (item: InboxItem, date: string, type: TaskType) => Promise<void>;
  onDeleteInbox: (id: string) => Promise<void>;
}

interface InboxItemRowProps {
  item: InboxItem;
  weekDayKeys: string[];
  defaultDate: string;
  typeLabels: Record<TaskType, string>;
  onPromote: (item: InboxItem, date: string, type: TaskType) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

function InboxItemRow({
  item,
  weekDayKeys,
  defaultDate,
  typeLabels,
  onPromote,
  onDelete,
}: InboxItemRowProps) {
  const [date, setDate] = useState(defaultDate);
  const [type, setType] = useState<TaskType>('work');

  return (
    <div className="inbox-row">
      <div className="inbox-text">{item.text}</div>
      <div className="inbox-controls">
        <select
          className="select"
          aria-label="День для задачи"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        >
          {weekDayKeys.map((d) => {
            const h = formatDayHeader(d);
            return (
              <option key={d} value={d}>
                {h.weekday}, {h.dateLabel}
              </option>
            );
          })}
        </select>

        <select
          className="select"
          aria-label="Тип задачи"
          value={type}
          onChange={(e) => setType(e.target.value as TaskType)}
        >
          {TASK_TYPE_ORDER.map((t) => (
            <option key={t} value={t}>
              {typeLabels[t]}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => onPromote(item, date, type)}
        >
          В день
        </button>

        <button
          type="button"
          className="btn btn-sm btn-danger"
          onClick={() => onDelete(item.id)}
        >
          Удалить
        </button>
      </div>
    </div>
  );
}

export function InboxSection({
  items,
  weekDayKeys,
  todayKey,
  typeLabels,
  inputRef,
  onAddInbox,
  onPromoteInbox,
  onDeleteInbox,
}: InboxSectionProps) {
  const [text, setText] = useState('');
  const defaultDate = weekDayKeys.includes(todayKey) ? todayKey : weekDayKeys[0];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await onAddInbox(text);
    setText('');
  }

  return (
    <section className="inbox-section" aria-label="Входящее">
      <div className="inbox-header">
        <h2 className="inbox-title tabular">Входящее ({items.length})</h2>
        <span className="muted">Разбор в окно связи</span>
      </div>

      <form className="inbox-form" onSubmit={handleSubmit}>
        <input
          ref={inputRef}
          type="text"
          maxLength={200}
          className="input"
          placeholder="Звонок, просьба или идея"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn btn-primary">
          Добавить
        </button>
      </form>

      {items.length > 0 && (
        <div className="inbox-list">
          {items.map((item) => (
            <InboxItemRow
              key={item.id}
              item={item}
              weekDayKeys={weekDayKeys}
              defaultDate={defaultDate}
              typeLabels={typeLabels}
              onPromote={onPromoteInbox}
              onDelete={onDeleteInbox}
            />
          ))}
        </div>
      )}
    </section>
  );
}
