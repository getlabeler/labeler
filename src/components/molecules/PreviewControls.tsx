import React from 'react';

export type PreviewSource = 'tab' | 'sample';

export interface PreviewInputValue {
  name: string;
  value: string | undefined;
  reason?: string;
}

export interface PreviewControlsProps {
  source: PreviewSource;
  activeUrl: string | null;
  sampleUrl: string;
  /** Extracted inputs of the preview, without `$`. */
  inputs: readonly PreviewInputValue[];
  /** Shown instead of the inputs when the preview cannot run. */
  error?: string;
  onSourceChange: (source: PreviewSource) => void;
  onSampleUrlChange: (url: string) => void;
}

const showValue = (v: PreviewInputValue) =>
  v.value === undefined ? `undefined${v.reason ? ` (${v.reason})` : ''}` : v.value === '' ? '[Empty String]' : `"${v.value}"`;

/**
 * Chooses the URL of the live transformation debugger: the active tab, or a sample URL.
 * Pure: props and callbacks only. Only URL-based extractions are previewed.
 */
export const PreviewControls: React.FC<PreviewControlsProps> = ({
  source,
  activeUrl,
  sampleUrl,
  inputs,
  error,
  onSourceChange,
  onSampleUrlChange,
}) => (
  <div className="preview-controls" data-testid="transformation-preview-controls">
    <div className="form-group-block">
      <label className="form-label-title" htmlFor="select-preview-source">
        Preview with
      </label>
      <select
        id="select-preview-source"
        className="form-text-input"
        value={source}
        onChange={(e) => onSourceChange(e.target.value as PreviewSource)}
        data-testid="select-preview-source"
      >
        <option value="tab">Active tab URL</option>
        <option value="sample">Sample URL</option>
      </select>
    </div>
    {source === 'tab' ? (
      <small className="form-help-text" data-testid="preview-active-url">
        {activeUrl ?? 'No active tab URL.'}
      </small>
    ) : (
      <input
        type="url"
        className="form-text-input form-text-input-mono"
        placeholder="https://qa.example.com/path?env=qa"
        aria-label="Sample URL"
        value={sampleUrl}
        spellCheck={false}
        onChange={(e) => onSampleUrlChange(e.target.value)}
        data-testid="input-preview-sample-url"
      />
    )}
    {error ? (
      <small className="form-error-msg" data-testid="preview-error">
        {error}
      </small>
    ) : (
      inputs.length > 0 && (
        <ul className="preview-inputs">
          {inputs.map((v) => (
            <li key={v.name} data-testid={`preview-input-${v.name}`}>
              <code>${v.name}</code> = {showValue(v)}
            </li>
          ))}
        </ul>
      )
    )}
    <small className="form-help-text">
      Cookie, storage and meta tag values are not read in the preview. The preview never changes the configuration.
    </small>
  </div>
);
