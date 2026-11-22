import React, { useEffect } from 'react';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title?: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  testId?: string;
  danger?: boolean;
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
  danger = true,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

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
          <button
            type="button"
            className="btn-tool"
            onClick={onCancel}
            data-testid="btn-cancel-delete"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="btn-primary-orange btn-confirm-delete"
            style={{
              backgroundColor: danger ? 'var(--danger-color, #ef4444)' : undefined,
              borderColor: danger ? 'var(--danger-color, #ef4444)' : undefined,
            }}
            onClick={onConfirm}
            data-testid="btn-confirm-delete"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
