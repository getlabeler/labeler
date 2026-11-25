import React from 'react';

export type ToastTone = 'success' | 'error';

export interface ToastProps {
  /** The message. Nothing renders when it is empty. */
  message: string;
  tone?: ToastTone;
  /** Called when the user closes the message. Without it, there is no close button. */
  onDismiss?: () => void;
  testId?: string;
  /** `data-testid` of the close button. */
  dismissTestId?: string;
}

/**
 * A short message that floats at the bottom of the side panel, for example
 * "Imported 2 configurations". Pure: the consumer decides when it shows and hides.
 * Screen readers announce it (`role="status"`, or `role="alert"` for errors).
 */
export const Toast: React.FC<ToastProps> = ({
  message,
  tone = 'success',
  onDismiss,
  testId = 'toast',
  dismissTestId = 'btn-toast-dismiss',
}) => {
  if (!message) return null;
  return (
    <div className={`toast toast--${tone}`} role={tone === 'error' ? 'alert' : 'status'} data-testid={testId}>
      <span className="toast-icon" aria-hidden="true">
        {tone === 'error' ? '⚠' : '✓'}
      </span>
      <span className="toast-message">{message}</span>
      {onDismiss && (
        <button
          type="button"
          className="toast-dismiss"
          onClick={onDismiss}
          aria-label="Dismiss message"
          data-testid={dismissTestId}
        >
          ×
        </button>
      )}
    </div>
  );
};
