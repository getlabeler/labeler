import React, { useEffect, useRef } from 'react';
import { Button } from '../Button';
import { SHARE_NOTICE } from '../../services/config-share';

export interface ShareDialogProps {
  /** The name of the shared configuration, for the title. */
  name: string;
  /** The share code (`labeler1:…`). */
  shareCode: string;
  /** The message when a clipboard write failed, or null. */
  error?: string | null;
  onCopyCode: () => void;
  onCopyJson: () => void;
  onDownload: () => void;
  onClose: () => void;
}

/**
 * The Share dialog (specs/05-configuration/share-configuration/spec.md rule 4).
 * Pure: the consumer writes the clipboard and starts the download. Focus goes to
 * `Copy share code` on open and stays inside the dialog; Escape and a click on the
 * backdrop close it.
 */
export const ShareDialog: React.FC<ShareDialogProps> = ({
  name,
  shareCode,
  error = null,
  onCopyCode,
  onCopyJson,
  onDownload,
  onClose,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  const jsonRef = useRef<HTMLButtonElement>(null);

  // Focus goes to Copy share code; when there is no code, to Copy as JSON.
  useEffect(() => {
    (shareCode ? copyRef : jsonRef).current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !cardRef.current) return;
      const focusable = Array.from(
        cardRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), textarea'),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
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
  }, [onClose]);

  return (
    <div
      className="modal-overlay active"
      data-testid="dialog-share"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-share-title"
      aria-describedby="share-notice"
    >
      <div className="modal-card share-dialog-card" ref={cardRef} onClick={(e) => e.stopPropagation()}>
        <div id="dialog-share-title" className="modal-title" data-testid="dialog-share-title">
          Share &quot;{name}&quot;
        </div>
        <label className="form-label" htmlFor="share-code">
          Share code
        </label>
        <textarea
          id="share-code"
          className="form-text-input form-text-input-mono share-code-box"
          readOnly
          rows={3}
          spellCheck={false}
          value={shareCode}
          onFocus={(e) => e.currentTarget.select()}
          data-testid="share-code"
        />
        <p className="field-hint share-notice" id="share-notice" data-testid="share-notice">
          {SHARE_NOTICE}
        </p>
        {error && (
          <div className="form-error-msg" role="alert" data-testid="share-error">
            {error}
          </div>
        )}
        <div className="share-dialog-actions">
          <Button
            variant="orange"
            ref={copyRef}
            text="Copy share code"
            onClick={onCopyCode}
            disabled={!shareCode}
            testId="btn-copy-share-code"
          />
          <Button variant="tool" ref={jsonRef} text="Copy as JSON" onClick={onCopyJson} testId="btn-copy-share-json" />
          <Button variant="tool" text="Download .json" onClick={onDownload} testId="btn-share-download" />
        </div>
        <div className="modal-actions share-dialog-close-row">
          <Button variant="tool" text="Close" onClick={onClose} testId="btn-share-close" />
        </div>
      </div>
    </div>
  );
};
