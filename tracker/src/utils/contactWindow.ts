import type { ContactWindow } from '../types/models';

function parseHHMMToMinutes(hhmm: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function isInsideContactWindow(
  windows: ContactWindow[],
  now: Date = new Date()
): ContactWindow | null {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  for (const w of windows) {
    const start = parseHHMMToMinutes(w.start);
    const end = parseHHMMToMinutes(w.end);
    if (start === null || end === null || start === end) continue;

    if (start < end) {
      if (currentMinutes >= start && currentMinutes < end) {
        return w;
      }
    } else {
      // Cross-midnight window if configured
      if (currentMinutes >= start || currentMinutes < end) {
        return w;
      }
    }
  }

  return null;
}

export function isValidHHMM(value: string): boolean {
  return parseHHMMToMinutes(value) !== null;
}
