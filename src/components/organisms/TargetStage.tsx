import React from 'react';
import { PipelineStage } from '../molecules/PipelineStage';

export type DomainMatchType = 'exact' | 'regex';

export interface TargetStageProps {
  domain: string;
  matchType: DomainMatchType;
  /** True when the user tried to save with an empty domain. */
  showRequiredError?: boolean;
  /** The message when the host target domain is invalid/empty after normalization. */
  targetError?: string;
  /** The message when the regular expression is not valid. */
  regexError?: string;
  onDomainChange: (domain: string) => void;
  onMatchTypeChange: (matchType: DomainMatchType) => void;
}

/**
 * Stage 1 of the Add/Edit Configuration form (specs/06-user-interface/spec.md).
 * Pure: it changes nothing itself and reports every edit through its callbacks.
 */
export const TargetStage: React.FC<TargetStageProps> = ({
  domain,
  matchType,
  showRequiredError = false,
  targetError,
  regexError,
  onDomainChange,
  onMatchTypeChange,
}) => {
  const isRegex = matchType === 'regex';
  const requiredError = (showRequiredError && !domain.trim()) || (!isRegex && Boolean(targetError));
  const invalid = requiredError || (!!regexError && !!domain.trim());

  return (
    <PipelineStage
      title="Stage 1: Target"
      badge={isRegex ? 'Domain (Regex)' : 'Domain (Exact)'}
      badgeTone="blue"
      testId="section-target-summary"
    >
      <div className="form-field">
        <label htmlFor="select-target-type" className="form-label">
          Target Type
        </label>
        <select id="select-target-type" className="form-select" data-testid="select-target-type" defaultValue="domain">
          <option value="domain">Domain</option>
        </select>
      </div>

      <div className="form-field">
        <label htmlFor="select-match-type" className="form-label">
          Match Type
        </label>
        <select
          id="select-match-type"
          className="form-select"
          data-testid="select-match-type"
          value={matchType}
          onChange={(e) => onMatchTypeChange(e.target.value as DomainMatchType)}
        >
          <option value="exact">Exact Match</option>
          <option value="regex">Regular Expression</option>
        </select>
      </div>

      <div className="form-field">
        <label htmlFor="config-domain-input" className="form-label">
          {isRegex ? 'Target Domain (Regular Expression)' : 'Target Domain (Exact Match)'}{' '}
          <span className="required-star">*</span>
        </label>
        <input
          id="config-domain-input"
          type="text"
          className={`form-text-input ${invalid ? 'input-invalid' : ''}`.trim()}
          placeholder={isRegex ? 'e.g. ^.*\\.labeler\\.test$ or .*\\.internal\\.net' : 'e.g. app.labeler.test'}
          value={domain}
          onChange={(e) => onDomainChange(e.target.value)}
          aria-invalid={invalid || undefined}
          data-testid="input-config-domain"
        />
        {requiredError && (
          <span className="form-field-error" data-testid="error-config-domain">
            {targetError || (isRegex ? 'Regular expression is required' : 'Target domain is required')}
          </span>
        )}
        {regexError && domain.trim() && (
          <span className="form-field-error" data-testid="error-config-domain-regex">
            {regexError}
          </span>
        )}
        <small className="field-hint">
          {isRegex
            ? 'Evaluates a regular expression against the page domain/hostname.'
            : 'Matches exact hostname. Protocols (http://, https://) and paths are stripped automatically.'}
        </small>
      </div>
    </PipelineStage>
  );
};
