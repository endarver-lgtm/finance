import { useState, type ChangeEvent, type FormEvent } from 'react';
import { parseAndValidateBackup } from '../db/operations';
import {
  TASK_TYPE_ORDER,
  type BackupPayload,
  type BackupSummary,
  type ContactWindow,
  type SettingsRecord,
  type TaskType,
} from '../types/models';
import { isValidHHMM } from '../utils/contactWindow';
import { IconClose } from './Icons';
import { ModalBackdrop } from './ModalBackdrop';

interface SettingsModalProps {
  settings: SettingsRecord;
  onSaveSettings: (patch: {
    typeLabels: Record<TaskType, string>;
    contactWindows: ContactWindow[];
  }) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (payload: BackupPayload) => Promise<void>;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onSaveSettings,
  onExportBackup,
  onImportBackup,
  onClose,
}: SettingsModalProps) {
  const [typeLabels, setTypeLabels] = useState<Record<TaskType, string>>({
    ...settings.typeLabels,
  });
  const [windows, setWindows] = useState<ContactWindow[]>(
    settings.contactWindows.length > 0
      ? settings.contactWindows.map((w) => ({ ...w }))
      : [{ id: 'cw-1', start: '12:00', end: '12:30' }]
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [pendingImport, setPendingImport] = useState<{
    payload: BackupPayload;
    summary: BackupSummary;
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importDone, setImportDone] = useState(false);

  function addSecondWindow() {
    if (windows.length >= 2) return;
    setWindows((prev) => [...prev, { id: 'cw-2', start: '17:00', end: '17:30' }]);
  }

  function removeWindow(idx: number) {
    setWindows((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    for (const w of windows) {
      if (!isValidHHMM(w.start) || !isValidHHMM(w.end)) {
        setError('Окно связи должно быть в формате ЧЧ:ММ (например, 12:00)');
        return;
      }
    }

    setError(null);
    setSaving(true);
    try {
      await onSaveSettings({
        typeLabels,
        contactWindows: windows,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  }

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    setImportError(null);
    setImportDone(false);
    setPendingImport(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const validated = parseAndValidateBackup(text);
      setPendingImport(validated);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Ошибка чтения файла');
    }
  }

  async function handleConfirmImport() {
    if (!pendingImport) return;
    await onImportBackup(pendingImport.payload);
    setPendingImport(null);
    setImportDone(true);
  }

  return (
    <ModalBackdrop label="Настройки" wide onClose={onClose}>
      <div className="modal-header">
        <h2 className="modal-title">Настройки системы</h2>
        <button type="button" className="btn-close-icon" onClick={onClose} aria-label="Закрыть">
          <IconClose />
        </button>
      </div>

      <form onSubmit={handleSave} className="form-field" style={{ gap: '12px' }}>
        {error && <div className="error-text">{error}</div>}

        <div className="review-block">
          <h3>Названия типов задач</h3>
          <div className="form-row-2">
            {TASK_TYPE_ORDER.map((t) => (
              <label key={t} className="form-field">
                <span className="field-label" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className={`type-dot dot-${t}`} />
                  {t}
                </span>
                <input
                  type="text"
                  maxLength={30}
                  className="input"
                  value={typeLabels[t]}
                  onChange={(e) =>
                    setTypeLabels((prev) => ({ ...prev, [t]: e.target.value }))
                  }
                />
              </label>
            ))}
          </div>
        </div>

        <div className="review-block">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <h3>Окна связи (1–2)</h3>
            {windows.length < 2 && (
              <button type="button" className="btn btn-sm" onClick={addSecondWindow}>
                Добавить окно
              </button>
            )}
          </div>
          {windows.length === 0 && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setWindows([{ id: 'cw-1', start: '12:00', end: '12:30' }])}
            >
              Добавить окно связи
            </button>
          )}
          {windows.map((w, idx) => (
            <div key={w.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="time"
                className="input"
                style={{ width: '132px' }}
                value={w.start}
                onChange={(e) =>
                  setWindows((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, start: e.target.value } : item))
                  )
                }
              />
              <span>—</span>
              <input
                type="time"
                className="input"
                style={{ width: '132px' }}
                value={w.end}
                onChange={(e) =>
                  setWindows((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, end: e.target.value } : item))
                  )
                }
              />
              {windows.length > 1 && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => removeWindow(idx)}
                >
                  Убрать
                </button>
              )}
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            Сохранить настройки
          </button>
        </div>
      </form>

      <div className="review-block">
        <h3>Резервная копия данных</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <button type="button" className="btn" onClick={onExportBackup}>
            Экспорт в JSON
          </button>
          <label className="btn" style={{ cursor: 'pointer' }}>
            Импорт из JSON
            <input
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={handleFileSelect}
            />
          </label>
          {settings.lastExportAt && (
            <span className="muted tabular">
              Последний экспорт: {new Date(settings.lastExportAt).toLocaleDateString('ru-RU')}
            </span>
          )}
        </div>

        {importError && <div className="error-text">{importError}</div>}
        {importDone && (
          <div className="banner banner-contact">Данные восстановлены из файла</div>
        )}

        {pendingImport && (
          <div className="banner banner-warning" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <div className="tabular">
              <strong>Найдено в файле:</strong> задач — {pendingImport.summary.tasksCount}, входящих —{' '}
              {pendingImport.summary.inboxCount}, дней с выхлопом — {pendingImport.summary.daysCount},
              недель — {pendingImport.summary.weeksCount}
            </div>
            <div className="muted">
              Импорт полностью заменит текущие данные на этом устройстве.
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-danger btn-sm" onClick={handleConfirmImport}>
                Подтвердить замену всех данных
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPendingImport(null)}
              >
                Отмена
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalBackdrop>
  );
}
