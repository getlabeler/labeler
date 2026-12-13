import React, { useEffect, useRef, useState } from 'react';
import type { Configuration } from '../../schema/configuration';
import { CONFIGURATION_FILE_NAME } from '../../schema/configuration-file';
import type { ValidationIssue } from '../../schema/validate';
import {
  countLabel,
  parseConfigurationImport,
  MAX_IMPORT_SIZE_BYTES,
  MAX_IMPORT_SIZE_LABEL,
} from '../../services/config-transfer';
import { Button } from '../Button';
import { ConfirmDialog } from '../molecules/ConfirmDialog';

export interface ImportExportViewProps {
  /** Number of valid stored configurations: what export writes. */
  exportableCount: number;
  /**
   * Number of raw stored items, invalid items included: what an import replaces.
   * `null` while it is still being read; Import is disabled until it is known, so the
   * confirmation can never be skipped by a stale 0.
   */
  storedItemCount: number | null;
  onBack: () => void;
  onExport: () => void;
  /**
   * Writes the validated configurations, replacing all stored items.
   * `expectedStoredCount` is the stored item count the user confirmed (0 when there was
   * no confirmation); the consumer must refuse the write when storage no longer has it.
   * A rejected promise keeps the view open and shows the error.
   */
  onImport: (configurations: Configuration[], expectedStoredCount: number) => Promise<void> | void;
  /**
   * `Add it instead` in the replace confirmation, for a file with exactly one configuration
   * (share-configuration spec rule 19): gets the import text. Without it, there is no such button.
   */
  onAddInstead?: (text: string) => void;
  /** Seeds the JSON text box. For stories and static tests only. */
  initialText?: string;
}

interface ImportError {
  message: string;
  details: string[];
}

/** A validated import waiting for confirmation, with the stored count the dialog showed. */
interface PendingImport {
  configurations: Configuration[];
  warnings: ValidationIssue[];
  storedItemCount: number;
  /** The import text, for `Add it instead`. */
  text: string;
}

export const STORAGE_CHANGED_MESSAGE =
  'The stored configurations changed while the confirmation was open. Nothing was imported. Check the counts and import again.';

/**
 * Import / Export View (specs/05-configuration/import-export/spec.md). A dedicated side panel
 * view. Pure: it never touches storage. It validates the text with
 * parseConfigurationImport, asks for confirmation when stored items would be
 * replaced, and hands the validated configurations to `onImport`.
 */
const warningsOf = (raw: string): ValidationIssue[] => {
  if (raw.trim() === '') return [];
  const parsed = parseConfigurationImport(raw);
  return parsed.ok ? parsed.warnings : [];
};

export const ImportExportView: React.FC<ImportExportViewProps> = ({
  exportableCount,
  storedItemCount,
  onBack,
  onExport,
  onImport,
  onAddInstead,
  initialText = '',
}) => {
  const [text, setText] = useState(initialText);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<ImportError | null>(null);
  const [warnings, setWarnings] = useState<ValidationIssue[]>(() => warningsOf(initialText));
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [busy, setBusy] = useState(false);
  // A successful import makes the consumer leave this view; no state is set after that.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const skippedCount = storedItemCount === null ? 0 : Math.max(0, storedItemCount - exportableCount);

  // Storage changed while the confirmation was open: the counts it showed are wrong.
  useEffect(() => {
    if (pending && storedItemCount !== pending.storedItemCount) {
      setPending(null);
      setError({ message: STORAGE_CHANGED_MESSAGE, details: [] });
    }
  }, [pending, storedItemCount]);

  const commit = async (configurations: Configuration[], expectedStoredCount: number) => {
    setPending(null);
    setBusy(true);
    try {
      await onImport(configurations, expectedStoredCount);
    } catch (err) {
      if (!mounted.current) return;
      const reason = err instanceof Error ? err.message : String(err);
      setError({ message: `The configurations could not be saved: ${reason}`, details: [] });
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const handleImport = () => {
    if (storedItemCount === null) return;
    const result = parseConfigurationImport(text);
    if (!result.ok) {
      setError({ message: result.error, details: result.details });
      setWarnings([]);
      return;
    }
    setError(null);
    setWarnings(result.warnings);
    if (storedItemCount > 0) {
      setPending({ configurations: result.configurations, warnings: result.warnings, storedItemCount, text });
    } else {
      void commit(result.configurations, 0);
    }
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Clear the input, so choosing the same file again fires a change.
    input.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_SIZE_BYTES) {
      setError({
        message: `The file exceeds the maximum size limit of ${MAX_IMPORT_SIZE_LABEL}.`,
        details: [],
      });
      setWarnings([]);
      return;
    }
    try {
      const content = await file.text();
      setText(content);
      setFileName(file.name);
      setError(null);
      setWarnings(warningsOf(content));
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      setError({ message: `The file could not be read: ${reason}`, details: [] });
      setWarnings([]);
    }
  };

  return (
    <section className="view-add-wrap view-import-export" data-testid="view-import-export">
      <div className="view-heading-row">
        <Button variant="tool" text="← Back" onClick={onBack} testId="btn-back" ariaLabel="Back to Manage" />
        <h2 className="view-title">Import / Export</h2>
      </div>
      <p className="view-subtitle">Back up your configurations, or move them to another browser.</p>

      <div className="io-section" data-testid="section-export">
        <div className="section-header-row">
          <span className="section-title">Export</span>
        </div>
        <p className="field-hint">
          Download all configurations as <code>{CONFIGURATION_FILE_NAME}</code>.
        </p>
        <div className="form-actions-row">
          <Button
            variant="tool"
            text="⬇ Export configurations"
            onClick={onExport}
            disabled={exportableCount === 0}
            testId="btn-export"
          />
          <span className="field-hint" data-testid="export-status">
            {exportableCount === 0 ? 'Nothing to export' : countLabel(exportableCount, 'configuration')}
          </span>
        </div>
        {skippedCount > 0 && (
          <p className="io-note" data-testid="export-skipped-note">
            {countLabel(skippedCount, 'invalid item')} will not be exported.
          </p>
        )}
      </div>

      <div className="io-section" data-testid="section-import">
        <div className="section-header-row">
          <span className="section-title">Import</span>
        </div>
        <p className="field-hint">
          Choose a <code>.json</code> file or paste JSON below. The import <strong>replaces</strong> all
          configurations.
        </p>
        <div className="form-actions-row">
          <label className="btn-tool io-file-label">
            📂 Choose .json file
            <input
              type="file"
              accept=".json,application/json"
              className="io-file-input"
              onChange={(e) => void handleFile(e)}
              data-testid="input-import-file"
            />
          </label>
          {fileName && (
            <span className="field-hint" data-testid="import-file-name">
              {fileName}
            </span>
          )}
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="input-import-json">
            Configuration JSON
          </label>
          <textarea
            id="input-import-json"
            className={`form-text-input io-json-input${error ? ' is-invalid' : ''}`}
            spellCheck={false}
            placeholder='{ "schemaVersion": 1, "configurations": [ … ] }'
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              // The text is no longer the chosen file's content.
              setFileName('');
              setError(null);
              setWarnings([]);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'import-error' : undefined}
            data-testid="input-import-json"
          />
        </div>
        {error && (
          <div id="import-error" className="form-error-msg io-error" role="alert" data-testid="import-error">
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
        {!error && !pending && warnings.length > 0 && (
          <div className="io-note" role="status" data-testid="import-warnings">
            {warnings.map((w, index) => (
              <div key={index}>{w.message}</div>
            ))}
          </div>
        )}
        <div className="form-actions-row io-import-actions">
          <Button
            variant="orange"
            text={busy ? 'Importing…' : 'Import'}
            onClick={handleImport}
            disabled={busy || storedItemCount === null || text.trim() === ''}
            testId="btn-import"
          />
        </div>
      </div>

      <ConfirmDialog
        isOpen={pending !== null}
        title="Replace all configurations?"
        message={
          <>
            You have <strong>{countLabel(pending?.storedItemCount ?? 0, 'configuration')}</strong>. This import
            deletes all of them and adds <strong>{countLabel(pending?.configurations.length ?? 0, 'configuration')}</strong>{' '}
            from the file. You cannot undo this. To keep a backup, export your configurations first.
            {pending && pending.warnings.length > 0 && (
              <div className="io-note" role="status" data-testid="import-warnings">
                {pending.warnings.map((w, index) => (
                  <div key={index}>{w.message}</div>
                ))}
              </div>
            )}
          </>
        }
        confirmLabel="Proceed"
        cancelLabel="Cancel"
        onConfirm={() => pending && void commit(pending.configurations, pending.storedItemCount)}
        onCancel={() => setPending(null)}
        testId="dialog-confirm-import"
        confirmTestId="btn-confirm-proceed"
        cancelTestId="btn-confirm-cancel"
        focusCancelOnOpen
        extraAction={
          onAddInstead && pending?.configurations.length === 1
            ? {
                label: 'Add it instead',
                testId: 'btn-confirm-add-instead',
                onClick: () => {
                  const { text: pendingText } = pending;
                  setPending(null);
                  onAddInstead(pendingText);
                },
              }
            : undefined
        }
      />
    </section>
  );
};
