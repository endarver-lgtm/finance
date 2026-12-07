import {
  addDays,
  addWeeks,
  format,
  isSameDay,
  parseISO,
  startOfWeek,
} from 'date-fns';
import { ru } from 'date-fns/locale';

export function toDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function fromDateKey(dateKey: string): Date {
  return parseISO(dateKey);
}

export function getTodayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

export function getWeekStartKey(dateOrKey: Date | string): string {
  const d = typeof dateOrKey === 'string' ? fromDateKey(dateOrKey) : dateOrKey;
  const monday = startOfWeek(d, { weekStartsOn: 1 });
  return toDateKey(monday);
}

export function getNextWeekStartKey(weekStartKey: string): string {
  return toDateKey(addWeeks(fromDateKey(weekStartKey), 1));
}

export function getPrevWeekStartKey(weekStartKey: string): string {
  return toDateKey(addWeeks(fromDateKey(weekStartKey), -1));
}

export function getWeekDayKeys(weekStartKey: string): string[] {
  const start = fromDateKey(weekStartKey);
  return Array.from({ length: 7 }, (_, i) => toDateKey(addDays(start, i)));
}

const SHORT_WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function formatDayHeader(dateKey: string): {
  weekday: string;
  dateLabel: string;
  fullLabel: string;
} {
  const date = fromDateKey(dateKey);
  const jsDay = date.getDay(); // 0=Sun..6=Sat
  const idx = jsDay === 0 ? 6 : jsDay - 1;
  return {
    weekday: SHORT_WEEKDAYS[idx],
    dateLabel: format(date, 'd MMM', { locale: ru }).replace('.', ''),
    fullLabel: format(date, 'EEEE, d MMMM', { locale: ru }),
  };
}

export function formatWeekRange(weekStartKey: string): string {
  const start = fromDateKey(weekStartKey);
  const end = addDays(start, 6);
  const sameMonth = start.getMonth() === end.getMonth();
  if (sameMonth) {
    return `${format(start, 'd')} – ${format(end, 'd MMM yyyy', { locale: ru }).replace('.', '')}`;
  }
  return `${format(start, 'd MMM', { locale: ru }).replace('.', '')} – ${format(end, 'd MMM yyyy', { locale: ru }).replace('.', '')}`;
}

export function isTodayKey(dateKey: string, now: Date = new Date()): boolean {
  return isSameDay(fromDateKey(dateKey), now);
}

export function isPastDayKey(dateKey: string, now: Date = new Date()): boolean {
  return dateKey < getTodayKey(now);
}

export function findNearestDayInWeekOrNext(
  fromDateKeyStr: string,
  now: Date = new Date()
): string[] {
  const todayKey = getTodayKey(now);
  const baseKey = fromDateKeyStr >= todayKey ? fromDateKeyStr : todayKey;
  const start = fromDateKey(baseKey);
  return Array.from({ length: 14 }, (_, i) => toDateKey(addDays(start, i + 1)));
}
