import React, { useEffect, useRef, useState } from 'react';
import type { Configuration, ValidationIssue } from '../../schema';
import { MAX_IMPORT_SIZE_BYTES, MAX_IMPORT_SIZE_LABEL } from '../../services/config-transfer';
import { parseSharedConfiguration, reviewSharedConfiguration } from '../../services/config-share';
import { Button } from '../Button';

export interface PasteConfigurationViewProps {
  /** Valid stored configurations, in evaluation order: for `On this tab` and the same-id note. */
  configurations: readonly Configuration[];
  /** Raw stored item count, invalid items included: `Add as #N` is this plus one. Null while it is read. */
  storedItemCount: number | null;
  /** URL of the current tab, or null. */
  url: string | null;
  /** Text to put in the text box on open (paste anywhere, `Add it instead`). */
  initialText?: string;
  /** Runs the review on open, for `initialText`. */
  reviewOnOpen?: boolean;
  /** `← Back` and Escape. Nothing is stored. */
  onBack: () => void;
  /**
   * Adds the configuration with the chosen `enabled`. A rejected promise keeps the
   * view open with the review and shows the error.
   */
  onAdd: (configuration: Configuration, enabled: boolean) => Promise<void> | void;
}

interface PasteError {
  message: string;
  details: string[];
}

/**
 * Paste Configuration View (specs/05-configuration/share-configuration/spec.md §1.2).
 * Pure: it parses and reviews the text, and gives the configuration to `onAdd`.
 */
export const PasteConfigurationView: React.FC<PasteConfigurationViewProps> = ({
  configurations,
  storedItemCount,
  url,
  initialText = '',
  reviewOnOpen = false,
  onBack,
  onAdd,
}) => {
  const [text, setText] = useState(initialText);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<PasteError | null>(null);
  const [warnings, setWarnings] = useState<ValidationIssue[]>([]);
  const [parsed, setParsed] = useState<Configuration | null>(null);
  const [enable, setEnable] = useState(true);
  const [busy, setBusy] = useState(false);
  // Each review gets a number; a result that arrives after a newer review or an edit is dropped.
  const reviewRun = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const runReview = async (input: string) => {
    const run = ++reviewRun.current;
    const result = await parseSharedConfiguration(input);
    if (!mounted.current || run !== reviewRun.current) return;
    if (!result.ok) {
      setParsed(null);
      setWarnings([]);
      setError({ message: result.error, details: result.details });
      return;
    }
    setError(null);
    setWarnings(result.warnings);
    setParsed(result.configuration);
    setEnable(reviewSharedConfiguration(result.configuration, configurations, url).enableByDefault);
  };

  // The review for the text given on open runs once.
  const reviewedOnOpen = useRef(false);
  useEffect(() => {
    if (!reviewOnOpen || reviewedOnOpen.current || initialText.trim() === '') return;
    reviewedOnOpen.current = true;
    void runReview(initialText);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) onBack();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBack]);

  const changeText = (next: string) => {
    reviewRun.current++;
    setText(next);
    setParsed(null);
    setWarnings([]);
    setError(null);
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_SIZE_BYTES) {
      // A review that is still running must not replace this error.
      reviewRun.current++;
      setParsed(null);
      setError({ message: `The file exceeds the maximum size limit of ${MAX_IMPORT_SIZE_LABEL}.`, details: [] });
      return;
    }
    try {
      const content = await file.text();
      if (!mounted.current) return;
      changeText(content);
      setFileName(file.name);
    } catch (err) {
      if (!mounted.current) return;
      reviewRun.current++;
      setParsed(null);
      const reason = err instanceof Error ? err.message : String(err);
      setError({ message: `The file could not be read: ${reason}`, details: [] });
    }
  };

  const handleAdd = async () => {
    if (!parsed || busy) return;
    setBusy(true);
    try {
      await onAdd(parsed, enable);
    } catch (err) {
      if (!mounted.current) return;
      const reason = err instanceof Error ? err.message : String(err);
      setError({ message: `The configuration could not be saved: ${reason}`, details: [] });
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const review = parsed ? reviewSharedConfiguration(parsed, configurations, url) : null;
  const nextPosition = (storedItemCount ?? configurations.length) + 1;

  return (
    <section className="view-add-wrap view-paste-config" data-testid="view-paste-config">
      <div className="view-heading-row">
        <Button variant="tool" text="← Back" onClick={onBack} testId="btn-back" ariaLabel="Back" />
        <h2 className="view-title">Paste shared configuration</h2>
      </div>
      <p className="view-subtitle">
        Paste a configuration that someone shared with you. It is added to your list. Your other configurations do
        not change.
      </p>

      <div className="io-section">
        <div className="form-field">
          <label className="form-label" htmlFor="input-paste-config">
            Share code or JSON
          </label>
          <textarea
            id="input-paste-config"
            className={`form-text-input io-json-input${error ? ' is-invalid' : ''}`}
            spellCheck={false}
            placeholder="labeler1:…  or  { … }"
            value={text}
            onChange={(e) => {
              changeText(e.target.value);
              setFileName('');
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'paste-error' : undefined}
            data-testid="input-paste-config"
          />
        </div>
        <div className="form-actions-row">
          <label className="btn-tool io-file-label">
            📂 Choose .json file
            <input
              type="file"
              accept=".json,application/json"
              className="io-file-input"
              onChange={(e) => void handleFile(e)}
              data-testid="input-paste-file"
            />
          </label>
          {fileName && (
            <span className="field-hint" data-testid="paste-file-name">
              {fileName}
            </span>
          )}
          <Button
            variant="tool"
            text="Review"
            onClick={() => void runReview(text)}
            disabled={text.trim() === ''}
            testId="btn-review-paste"
          />
        </div>
        {error && (
          <div id="paste-error" className="form-error-msg io-error" role="alert" data-testid="paste-error">
            {error.message}
            {error.details.length > 0 && (
              <ul className="io-error-details">
                {error.details.map((detail, index) => (
                  <li key={index}>{detail}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {review && parsed && (
        <div className="io-section paste-review" data-testid="section-paste-review" role="region" aria-label="Review" aria-live="polite">
          <div className="section-header-row">
            <span className="section-title">Review</span>
          </div>
          <dl className="paste-review-list">
            <dt>Name</dt>
            <dd data-testid="paste-review-name">{review.name}</dd>
            <dt>Runs on</dt>
            <dd data-testid="paste-review-triggers">
              {review.triggers.length > 0
                ? review.triggers.map((t, i) => (
                    <span key={i} className="pattern-pill">
                      {t}
                    </span>
                  ))
                : 'No triggers'}
            </dd>
            <dt>Reads</dt>
            <dd data-testid="paste-review-reads" className={review.readsPageData ? 'paste-review-warning' : undefined}>
              {review.readsPageData
                ? [
                    <span key="warn" className="paste-review-warning-label">
                      ⚠ Reads page data:
                    </span>,
                    ...review.reads.map((r, i) => (
                      <span key={i} className="paste-review-read">
                        {r}
                      </span>
                    )),
                  ]
                : 'Only the page address'}
            </dd>
            <dt>Shows</dt>
            <dd data-testid="paste-review-actions">
              {review.actions.length > 0
                ? review.actions.map((a, i) => (
                    <span key={i} className="action-chip-badge">
                      {a}
                    </span>
                  ))
                : 'No actions'}
            </dd>
            <dt>On this tab</dt>
            <dd data-testid="paste-review-tab">{review.tab}</dd>
          </dl>
          {review.sameId && (
            <p className="io-note" data-testid="paste-review-same-id">
              {review.sameId}
            </p>
          )}
          {warnings.length > 0 && (
            <div className="io-note" data-testid="paste-review-warnings">
              {warnings.map((w, i) => (
                <div key={i}>{w.message}</div>
              ))}
            </div>
          )}
          <label className="paste-enable-row">
            <input
              type="checkbox"
              checked={enable}
              onChange={(e) => setEnable(e.target.checked)}
              aria-describedby={review.readsPageData ? 'paste-enable-hint' : undefined}
              data-testid="toggle-paste-enable"
            />
            Enable it now
          </label>
          {review.readsPageData && (
            <p className="field-hint" id="paste-enable-hint" data-testid="paste-enable-hint">
              Off by default because it reads data from pages.
            </p>
          )}
          <div className="form-actions-row io-import-actions">
            <Button
              variant="orange"
              text={busy ? 'Adding…' : `Add as #${nextPosition}`}
              onClick={() => void handleAdd()}
              disabled={busy || storedItemCount === null}
              testId="btn-add-pasted"
            />
          </div>
        </div>
      )}
    </section>
  );
};
