import React, { useEffect, useRef } from 'react';
import { Button } from '../Button';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title?: string;
  /** Text or rich content (for example with `<strong>` counts). */
  message?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  testId?: string;
  /** `data-testid` of the confirm button (default `btn-confirm-delete`). */
  confirmTestId?: string;
  /** `data-testid` of the cancel button (default `btn-cancel-delete`). */
  cancelTestId?: string;
  /** Moves focus to the cancel button when the dialog opens, so Enter does not confirm by accident. */
  focusCancelOnOpen?: boolean;
  danger?: boolean;
  /** An optional third button, placed between cancel and confirm. */
  extraAction?: { label: string; onClick: () => void; testId: string };
}

/**
 * ConfirmDialog component: Standard modal pop-up for confirming destructive actions (e.g., delete).
 * Adheres to the "Are you sure?" confirmation pattern required by the design system.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title = 'Delete Confirmation',
  message = 'Are you sure?',
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  testId = 'dialog-confirm-delete',
  confirmTestId = 'btn-confirm-delete',
  cancelTestId = 'btn-cancel-delete',
  focusCancelOnOpen = false,
  danger = true,
  extraAction,
}) => {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
        return;
      }
      // Modal: Tab and Shift+Tab cycle through the dialog buttons only.
      if (e.key !== 'Tab' || !cardRef.current) return;
      const buttons = Array.from(cardRef.current.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
      if (buttons.length === 0) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      const active = document.activeElement;
      const inside = cardRef.current.contains(active);
      if (e.shiftKey && (active === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

  // Focus moves into the dialog on open and back to the element that had it on close.
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (focusCancelOnOpen) cancelRef.current?.focus();
    return () => {
      if (previous?.isConnected) previous.focus();
    };
  }, [isOpen, focusCancelOnOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-overlay active"
      data-testid={testId}
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${testId}-title`}
      aria-describedby={`${testId}-message`}
    >
      <div
        className="modal-card"
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '380px',
          width: '90%',
          backgroundColor: 'var(--bg-panel)',
          border: '1px solid var(--border-card)',
          borderRadius: '10px',
          padding: '20px',
          boxShadow: '0 10px 25px rgba(0, 0, 0, 0.35)',
        }}
      >
        <div
          id={`${testId}-title`}
          className="modal-title"
          data-testid={`${testId}-title`}
          style={{
            fontSize: '15px',
            fontWeight: 700,
            color: 'var(--text-main)',
            marginBottom: '8px',
          }}
        >
          {title}
        </div>
        <div
          id={`${testId}-message`}
          className="modal-message"
          data-testid={`${testId}-message`}
          style={{
            fontSize: '13px',
            color: 'var(--text-muted)',
            marginBottom: '20px',
            lineHeight: 1.4,
          }}
        >
          {message}
        </div>
        <div
          className="modal-actions"
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '8px',
          }}
        >
          <Button variant="tool" ref={cancelRef} onClick={onCancel} testId={cancelTestId} text={cancelLabel} />
          {extraAction && (
            <Button variant="tool" onClick={extraAction.onClick} testId={extraAction.testId} text={extraAction.label} />
          )}
          <Button
            variant="orange"
            className={danger ? 'btn-confirm-delete' : undefined}
            style={{
              backgroundColor: danger ? 'var(--danger-color, #ef4444)' : undefined,
              borderColor: danger ? 'var(--danger-color, #ef4444)' : undefined,
            }}
            onClick={onConfirm}
            testId={confirmTestId}
            text={confirmLabel}
          />
        </div>
      </div>
    </div>
  );
};
