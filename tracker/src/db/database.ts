import Dexie, { type Table } from 'dexie';
import {
  DEFAULT_TYPE_LABELS,
  type DayRecord,
  type InboxItem,
  type SettingsRecord,
  type Task,
  type WeekRecord,
} from '../types/models';

export const DEFAULT_SETTINGS: SettingsRecord = {
  id: 'singleton',
  typeLabels: { ...DEFAULT_TYPE_LABELS },
  contactWindows: [
    { id: 'cw-1', start: '12:00', end: '12:30' },
    { id: 'cw-2', start: '17:00', end: '17:30' },
  ],
  lastExportAt: null,
  schemaVersion: 1,
};

export function isEgorInstance(): boolean {
  return false;
}

export function getDbName(): string {
  return 'WeeklyTrackerDB';
}

export function getSyncChannelName(): string {
  return 'weekly-tracker-sync';
}

export class TrackerDatabase extends Dexie {
  tasks!: Table<Task, string>;
  inbox!: Table<InboxItem, string>;
  days!: Table<DayRecord, string>;
  weeks!: Table<WeekRecord, string>;
  settings!: Table<SettingsRecord, string>;

  constructor(name = getDbName()) {
    super(name);
    this.version(1).stores({
      tasks: 'id, date, type, status, [date+isMain], createdAt',
      inbox: 'id, createdAt',
      days: 'date',
      weeks: 'weekStart',
      settings: 'id',
    });
  }
}

export const db = new TrackerDatabase();

let syncChannel: BroadcastChannel | null = null;

function getSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!syncChannel) {
    syncChannel = new BroadcastChannel(getSyncChannelName());
  }
  return syncChannel;
}

export function notifyCrossTabSync(): void {
  try {
    getSyncChannel()?.postMessage({ ts: Date.now() });
  } catch {
    // Ignore channel errors in restricted environments
  }
}

export function subscribeCrossTabSync(onChange: () => void): () => void {
  const ch = getSyncChannel();
  if (!ch) return () => undefined;
  const handler = () => onChange();
  ch.addEventListener('message', handler);
  return () => ch.removeEventListener('message', handler);
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      const already = await navigator.storage.persisted();
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore storage persistence errors
  }
  return false;
}
