import { useEffect, useRef, type ReactNode } from 'react';

type Props = {
  title: string;
  description: ReactNode;
  error: string;
  pending: boolean;
  confirmDisabled?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  onReload: () => void;
};

export function ConfirmDialog({
  title,
  description,
  error,
  pending,
  confirmDisabled,
  onCancel,
  onConfirm,
  onReload,
}: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const state = useRef({ pending, onCancel });
  state.current = { pending, onCancel };

  useEffect(() => {
    cancelRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !state.current.pending) {
        event.preventDefault();
        state.current.onCancel();
      }
      if (event.key !== 'Tab') return;
      const buttons =
        dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
      if (!buttons?.length) {
        event.preventDefault();
        return;
      }
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="punts-dialog-backdrop">
      <div
        ref={dialogRef}
        className="punts-confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
      >
        <h3 id="confirm-dialog-title">{title}</h3>
        <p id="confirm-dialog-description">{description}</p>
        {error ? (
          <p className="admin-message" role="alert">
            {error}
          </p>
        ) : null}
        <div className="punt-form-actions">
          <button ref={cancelRef} type="button" disabled={pending} onClick={onCancel}>
            Cancel·la
          </button>
          {error ? (
            <button type="button" disabled={pending} onClick={onReload}>
              Actualitza la cua
            </button>
          ) : (
            <button type="button" disabled={pending || confirmDisabled} onClick={onConfirm}>
              {pending ? 'Desant…' : 'Confirma'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
