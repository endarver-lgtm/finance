import { isEgorInstance } from '../db/database';
import { formatWeekRange } from '../utils/dates';
import { IconChevronLeft, IconChevronRight } from './Icons';

interface HeaderBarProps {
  weekStartKey: string;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onToday: () => void;
  onOpenReview: () => void;
  onOpenSettings: () => void;
}

export function HeaderBar({
  weekStartKey,
  onPrevWeek,
  onNextWeek,
  onToday,
  onOpenReview,
  onOpenSettings,
}: HeaderBarProps) {
  const isEgor = isEgorInstance();

  return (
    <header className="top-header">
      <div className="header-left">
        <h1 className="app-title">{isEgor ? 'Недельный трекер (Егор)' : 'Недельный трекер'}</h1>
        <nav className="week-nav" aria-label="Навигация по неделям">
          <button
            type="button"
            className="btn btn-icon"
            onClick={onPrevWeek}
            aria-label="Предыдущая неделя"
            title="Предыдущая неделя"
          >
            <IconChevronLeft size={16} />
          </button>
          <span className="week-range-label tabular">{formatWeekRange(weekStartKey)}</span>
          <button
            type="button"
            className="btn btn-icon"
            onClick={onNextWeek}
            aria-label="Следующая неделя"
            title="Следующая неделя"
          >
            <IconChevronRight size={16} />
          </button>
          <button type="button" className="btn" onClick={onToday}>
            Сегодня
          </button>
        </nav>
      </div>

      <div className="header-actions">
        <button type="button" className="btn btn-primary" onClick={onOpenReview}>
          Ревью недели
        </button>
        <button type="button" className="btn" onClick={onOpenSettings}>
          Настройки
        </button>
      </div>
    </header>
  );
}
