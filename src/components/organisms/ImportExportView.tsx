import React, { useState } from 'react';
import type { Configuration } from '../../schema/configuration';
import { CONFIGURATION_FILE_NAME } from '../../schema/configuration-file';
import { countLabel, parseConfigurationImport } from '../../services/config-transfer';
import { Button } from '../Button';
import { ConfirmDialog } from '../molecules/ConfirmDialog';

export interface ImportExportViewProps {
  /** Number of valid stored configurations: what export writes. */
  exportableCount: number;
  /** Number of raw stored items, invalid items included: what an import replaces. */
  storedItemCount: number;
  onBack: () => void;
  onExport: () => void;
  /**
   * Writes the validated configurations, replacing all stored items.
   * A rejected promise keeps the view open and shows the error.
   */
  onImport: (configurations: Configuration[]) => Promise<void> | void;
  /** Seeds the JSON text box. For stories and static tests only. */
  initialText?: string;
}

interface ImportError {
  message: string;
  details: string[];
}

/**
 * Import / Export View (specs/05-configuration/import-export/spec.md). A dedicated side panel
 * view. Pure: it never touches storage. It validates the text with
 * parseConfigurationImport, asks for confirmation when stored items would be
 * replaced, and hands the validated configurations to `onImport`.
 */
export const ImportExportView: React.FC<ImportExportViewProps> = ({
  exportableCount,
  storedItemCount,
  onBack,
  onExport,
  onImport,
  initialText = '',
}) => {
  const [text, setText] = useState(initialText);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<ImportError | null>(null);
  const [pending, setPending] = useState<Configuration[] | null>(null);
  const [busy, setBusy] = useState(false);

  const skippedCount = Math.max(0, storedItemCount - exportableCount);

  const commit = async (configurations: Configuration[]) => {
    setPending(null);
    setBusy(true);
    try {
      await onImport(configurations);
      setText('');
      setFileName('');
      setError(null);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      setError({ message: `The configurations could not be saved: ${reason}`, details: [] });
    } finally {
      setBusy(false);
    }
  };

  const handleImport = () => {
    const result = parseConfigurationImport(text);
    if (!result.ok) {
      setError({ message: result.error, details: result.details });
      return;
    }
    setError(null);
    if (storedItemCount > 0) setPending(result.configurations);
    else void commit(result.configurations);
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Clear the input, so choosing the same file again fires a change.
    input.value = '';
    if (!file) return;
    try {
      setText(await file.text());
      setFileName(file.name);
      setError(null);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      setError({ message: `The file could not be read: ${reason}`, details: [] });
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
        {skippedCount > 0 && exportableCount > 0 && (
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
            placeholder='{ "configurations": [ … ] }'
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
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
        <div className="form-actions-row io-import-actions">
          <Button
            variant="orange"
            text={busy ? 'Importing…' : 'Import'}
            onClick={handleImport}
            disabled={busy || text.trim() === ''}
            testId="btn-import"
          />
        </div>
      </div>

      <ConfirmDialog
        isOpen={pending !== null}
        title="Replace all configurations?"
        message={
          <>
            You have <strong>{countLabel(storedItemCount, 'configuration')}</strong>. This import deletes all of
            them and adds <strong>{countLabel(pending?.length ?? 0, 'configuration')}</strong> from the file. You
            cannot undo this. To keep a backup, export your configurations first.
          </>
        }
        confirmLabel="Proceed"
        cancelLabel="Cancel"
        onConfirm={() => pending && void commit(pending)}
        onCancel={() => setPending(null)}
        testId="dialog-confirm-import"
        confirmTestId="btn-confirm-proceed"
        cancelTestId="btn-confirm-cancel"
        focusCancelOnOpen
      />
    </section>
  );
};
