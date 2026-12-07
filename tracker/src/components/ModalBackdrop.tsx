import { useEffect, type ReactNode } from 'react';

interface ModalBackdropProps {
  label: string;
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function ModalBackdrop({ label, wide = false, onClose, children }: ModalBackdropProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className={`modal-panel ${wide ? 'modal-panel-wide' : ''}`}>{children}</div>
    </div>
  );
}
