import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

export interface DialogProps {
  /** Id of the element that names the dialog. */
  labelledBy: string;
  className?: string;
  /** Called for Escape and for a click on the backdrop. */
  onClose: () => void;
  /** When this changes while open, focus moves to the first control inside (the content was swapped). */
  focusKey?: string;
  children: ReactNode;
}

const FOCUSABLE = 'input:not([disabled]), button:not([disabled]), select, textarea, a[href]';

/**
 * Modal dialog on the native <dialog> element: opening moves focus in, the page behind is inert,
 * Escape asks to close, and focus goes back to the opener when it unmounts.
 */
export function Dialog({ labelledBy, className, onClose, focusKey, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const firstFocusKey = useRef(focusKey);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  useEffect(() => {
    if (focusKey === firstFocusKey.current) return;
    firstFocusKey.current = focusKey;
    const dialog = ref.current;
    const target = dialog?.querySelector('.sheet-body')?.querySelector<HTMLElement>(FOCUSABLE);
    (target ?? dialog)?.focus();
  }, [focusKey]);

  return (
    <dialog
      ref={ref}
      className={`sheet-dialog ${className ?? ''}`.trim()}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {children}
    </dialog>
  );
}
