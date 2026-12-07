import type { ContactWindow } from '../types/models';

interface ContactBannerProps {
  activeWindow: ContactWindow | null;
  inboxCount: number;
  onFocusInbox: () => void;
}

export function ContactBanner({ activeWindow, inboxCount, onFocusInbox }: ContactBannerProps) {
  if (!activeWindow) return null;

  return (
    <div className="banner banner-contact" role="status">
      <div>
        Сейчас окно связи ({activeWindow.start}–{activeWindow.end}): разбери входящее
        {inboxCount > 0 ? ` (${inboxCount})` : ''}
      </div>
      <button type="button" className="btn btn-sm" onClick={onFocusInbox}>
        К входящему
      </button>
    </div>
  );
}
