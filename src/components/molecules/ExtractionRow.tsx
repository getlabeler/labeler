import React from 'react';
import { normaliseDomainSourceVariable, type Extraction } from '../../schema/configuration';
import { PATTERN_INVALID, SOURCE_TYPES, isKeyedValueSource, isStorageSource, ownsJsonPath } from './extraction-source-types';
import { IconButton } from '../atoms/IconButton';
import { TrashIcon } from '../atoms/Icons';

export type ExtractionSource =
  | 'domain'
  | 'path'
  | 'query'
  | 'hash'
  | 'localStorage'
  | 'sessionStorage'
  | 'cookie'
  | 'meta';

export interface ExtractionData {
  id?: string;
  type?: 'domain' | 'path' | 'query_parameter' | string;
  source: ExtractionSource;
  sourceVariable?: string;
  subdomainLevel?: string;
  subdomainIndex?: number;
  pathSegment?: number;
  queryKey?: string;
  hashKey?: string;
  /** Storage Key of a Local Storage or Session Storage row (required). */
  storageKey?: string;
  /** Cookie Name of a Cookie row (required). */
  cookieName?: string;
  /** Meta Name of a Meta Tag row (required; specs/02-extract/meta-tag/spec.md). */
  metaName?: string;
  /** The attribute a Meta Tag row matches its name on. Missing means "name". */
  metaAttribute?: 'name' | 'property';
  /** Optional JSON Path of a cookie or storage row (specs/02-extract/storage/json-path/spec.md). */
  jsonPath?: string;
  /**
   * Optional regex of a cookie or storage row, applied after the JSON Path
   * (specs/02-extract/cookies/spec.md §1 rule 6). Kept as typed: spaces can be part of a regex.
   */
  pattern?: string;
  targetVariable: string;
  defaultValue?: string;
  /**
   * A stored extraction that this editor cannot edit (URL regex capture, URL components other than hash).
   * The row is read-only and Save writes this object back unchanged.
   */
  preserved?: Extraction;
  /**
   * The stored extraction this editable row was opened from. Save starts from it and
   * overwrites only the fields the form owns, so other stored fields (id, pattern...) are kept.
   */
  stored?: Extraction;
}

export interface ExtractionRowProps {
  index: number;
  data: ExtractionData;
  onChange: (updated: ExtractionData) => void;
  onRemove: () => void;
  error?: string;
  disabled?: boolean;
  className?: string;
  testId?: string;
}

export const ExtractionRow: React.FC<ExtractionRowProps> = ({
  index,
  data,
  onChange,
  onRemove,
  error,
  disabled = false,
  className = '',
  testId = 'extraction-row',
}) => {
  const handleFieldChange = <K extends keyof ExtractionData>(key: K, val: ExtractionData[K]) => {
    onChange({
      ...data,
      [key]: val,
    });
  };

  // Legacy configurations store values such as 'domain' or 'subdomain1'. Show them as the matching spec option.
  const domainLevel =
    normaliseDomainSourceVariable(data.sourceVariable) ??
    normaliseDomainSourceVariable(data.subdomainLevel) ??
    'HOSTNAME';

  if (data.preserved) {
    const p = data.preserved as Extraction & { key?: string; paramKey?: string; pattern?: string };
    const type = String(p.type || (p as { source?: string }).source || 'unknown');
    const detail = p.key || p.paramKey || p.pattern || '';
    return (
      <div className={`repeater-subcard ${className}`.trim()} data-testid={`${testId}-${index}`}>
        <div className="repeater-subcard-header">
          <span>Extraction #{index + 1}</span>
          <IconButton
            icon={<TrashIcon />}
            label={`Remove extraction ${index + 1}`}
            variant="danger"
            onClick={onRemove}
            disabled={disabled}
            testId={`${testId}-remove-${index}`}
          />
        </div>
        <p className="form-help-text" data-testid={`${testId}-readonly-${index}`}>
          {type}
          {detail ? ` "${detail}"` : ''} → ${data.targetVariable}. This source cannot be edited here; it is kept
          unchanged on save.
        </p>
      </div>
    );
  }

  // The error belongs to the field it describes: the Pattern, the Storage Key or the Cookie Name
  // on cookie and storage rows, and the Assign Variable on the other rows.
  const storageRow = isStorageSource(data.source);
  const cookieRow = data.source === 'cookie';
  const metaRow = data.source === 'meta';
  const keyedRow = isKeyedValueSource(data.source);
  const patternError = keyedRow && error === PATTERN_INVALID;
  const keyError = keyedRow && Boolean(error) && !patternError;
  const errorMessage = error ? (
    <span className="form-error-msg" data-testid={`${testId}-error-${index}`}>
      {error}
    </span>
  ) : null;

  const handleSourceChange = (newSource: ExtractionSource) => {
    // The type must follow the source: the save step reads `type`, so a stale
    // "domain" type would save a domain extraction for a Query/Path/Hash row.
    // JSON Path and Pattern belong to the old source's value, so they are cleared
    // (specs/06-user-interface/spec.md, Stage 2): they must not change what the new
    // source extracts, and must not stay hidden on a row that has no such fields.
    onChange({
      ...data,
      source: newSource,
      type: SOURCE_TYPES[newSource],
      jsonPath: undefined,
      pattern: undefined,
    });
  };

  return (
    <div
      className={`repeater-subcard ${error ? 'has-error' : ''} ${className}`.trim()}
      data-testid={`${testId}-${index}`}
    >
      <div className="repeater-subcard-header">
        <span>Extraction #{index + 1}</span>
        <IconButton
          icon={<TrashIcon />}
          label={`Remove extraction ${index + 1}`}
          variant="danger"
          onClick={onRemove}
          disabled={disabled}
          testId={`${testId}-remove-${index}`}
        />
      </div>

      {/* Side panel is narrow: every field sits on its own line. */}
      <div className="form-stack">
        <div className="form-group-block">
          <label className="form-label-title" htmlFor={`ext-source-${index}`}>
            Source
          </label>
          <select
            id={`ext-source-${index}`}
            className="form-text-input"
            value={data.source}
            onChange={(e) => handleSourceChange(e.target.value as ExtractionSource)}
            disabled={disabled}
            data-testid={`${testId}-source-${index}`}
          >
            <option value="domain">Domain</option>
            <option value="path">Path</option>
            <option value="query">Query Parameter</option>
            <option value="hash">URL Hash</option>
            <option value="localStorage">Local Storage</option>
            <option value="sessionStorage">Session Storage</option>
            <option value="cookie">Cookie</option>
            <option value="meta">Meta Tag</option>
          </select>
        </div>

        {data.source === 'domain' && (
          <>
            <div className="form-group-block">
              <label className="form-label-title" htmlFor={`ext-subdomain-${index}`}>
                Domain Level
              </label>
              <select
                id={`ext-subdomain-${index}`}
                className="form-text-input"
                value={domainLevel}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange({
                    ...data,
                    sourceVariable: val,
                    subdomainLevel: val,
                  });
                }}
                disabled={disabled}
                data-testid={`${testId}-subdomain-${index}`}
              >
                <option value="HOSTNAME">HOSTNAME (Full Domain or IP)</option>
                <option value="TLD">TLD (Effective Public Suffix)</option>
                <option value="DOMAIN">DOMAIN (Primary Domain)</option>
                <option value="SUBDOMAIN_1">SUBDOMAIN_1</option>
                <option value="SUBDOMAIN_2">SUBDOMAIN_2</option>
                <option value="SUBDOMAIN_3">SUBDOMAIN_3</option>
                <option value="SUBDOMAIN_N">SUBDOMAIN_N</option>
              </select>
            </div>

            {domainLevel === 'SUBDOMAIN_N' && (
              <div className="form-group-block">
                <label className="form-label-title" htmlFor={`ext-subdomain-index-${index}`}>
                  Subdomain Index (N &ge; 1)
                </label>
                <input
                  id={`ext-subdomain-index-${index}`}
                  type="number"
                  min="1"
                  className="form-text-input form-text-input-mono"
                  placeholder="1"
                  value={data.subdomainIndex !== undefined ? data.subdomainIndex : 1}
                  onChange={(e) =>
                    handleFieldChange('subdomainIndex', Math.max(1, parseInt(e.target.value, 10) || 1))
                  }
                  disabled={disabled}
                  data-testid={`${testId}-subdomainIndex-${index}`}
                />
              </div>
            )}
          </>
        )}

        {data.source === 'path' && (
          <div className="form-group-block">
            <label className="form-label-title" htmlFor={`ext-path-${index}`}>
              Path Segment
            </label>
            <select
              id={`ext-path-${index}`}
              className="form-text-input"
              value={data.pathSegment !== undefined ? data.pathSegment : 0}
              onChange={(e) => handleFieldChange('pathSegment', parseInt(e.target.value, 10))}
              disabled={disabled}
              data-testid={`${testId}-path-${index}`}
            >
              <option value="0">0 (Full Path)</option>
              <option value="1">1 (Segment 1)</option>
              <option value="2">2 (Segment 2)</option>
              <option value="3">3 (Segment 3)</option>
            </select>
          </div>
        )}

        {data.source === 'query' && (
          <div className="form-group-block">
            <label className="form-label-title" htmlFor={`ext-query-${index}`}>
              Query Param Key
            </label>
            <input
              id={`ext-query-${index}`}
              type="text"
              className="form-text-input form-text-input-mono"
              placeholder="e.g. tenant"
              value={data.queryKey || ''}
              onChange={(e) => handleFieldChange('queryKey', e.target.value)}
              disabled={disabled}
              data-testid={`${testId}-queryKey-${index}`}
            />
          </div>
        )}

        {data.source === 'hash' && (
          <div className="form-group-block">
            <label className="form-label-title" htmlFor={`ext-hash-${index}`}>
              Hash Key / Fragment
            </label>
            <input
              id={`ext-hash-${index}`}
              type="text"
              className="form-text-input form-text-input-mono"
              placeholder="e.g. section"
              value={data.hashKey || ''}
              onChange={(e) => handleFieldChange('hashKey', e.target.value)}
              disabled={disabled}
              data-testid={`${testId}-hashKey-${index}`}
            />
          </div>
        )}

        {storageRow && (
          <>
            <div className="form-group-block">
              <label className="form-label-title" htmlFor={`ext-storage-key-${index}`}>
                Storage Key <span className="required-star">*</span>
              </label>
              <input
                id={`ext-storage-key-${index}`}
                type="text"
                className={`form-text-input form-text-input-mono ${keyError ? 'is-invalid' : ''}`.trim()}
                placeholder="e.g. active_workspace"
                value={data.storageKey || ''}
                onChange={(e) => handleFieldChange('storageKey', e.target.value)}
                disabled={disabled}
                aria-required="true"
                data-testid={`${testId}-storageKey-${index}`}
              />
              {keyError && errorMessage}
            </div>
          </>
        )}

        {cookieRow && (
          <div className="form-group-block">
            <label className="form-label-title" htmlFor={`ext-cookie-name-${index}`}>
              Cookie Name <span className="required-star">*</span>
            </label>
            <input
              id={`ext-cookie-name-${index}`}
              type="text"
              className={`form-text-input form-text-input-mono ${keyError ? 'is-invalid' : ''}`.trim()}
              placeholder="e.g. session_role"
              value={data.cookieName || ''}
              onChange={(e) => handleFieldChange('cookieName', e.target.value)}
              disabled={disabled}
              aria-required="true"
              aria-describedby={`ext-cookie-help-${index}`}
              data-testid={`${testId}-cookieName-${index}`}
            />
            <span
              id={`ext-cookie-help-${index}`}
              className="form-help-text"
              data-testid={`${testId}-cookie-help-${index}`}
            >
              Only cookies that the page can read. HttpOnly cookies cannot be read, so the fallback value is used.
            </span>
            {keyError && errorMessage}
          </div>
        )}

        {metaRow && (
          <>
            <div className="form-group-block">
              <label className="form-label-title" htmlFor={`ext-meta-name-${index}`}>
                Meta Name <span className="required-star">*</span>
              </label>
              <input
                id={`ext-meta-name-${index}`}
                type="text"
                className={`form-text-input form-text-input-mono ${keyError ? 'is-invalid' : ''}`.trim()}
                placeholder="e.g. user-login"
                value={data.metaName || ''}
                onChange={(e) => handleFieldChange('metaName', e.target.value)}
                disabled={disabled}
                aria-required="true"
                aria-describedby={`ext-meta-help-${index}`}
                data-testid={`${testId}-metaName-${index}`}
              />
              <span id={`ext-meta-help-${index}`} className="form-help-text" data-testid={`${testId}-meta-help-${index}`}>
                Reads the content of a &lt;meta&gt; element in the page head. Example: user-login on GitHub.
              </span>
              {keyError && errorMessage}
            </div>
            <div className="form-group-block">
              <label className="form-label-title" htmlFor={`ext-meta-attribute-${index}`}>
                Match On
              </label>
              <select
                id={`ext-meta-attribute-${index}`}
                className="form-text-input"
                value={data.metaAttribute ?? 'name'}
                onChange={(e) => handleFieldChange('metaAttribute', e.target.value as 'name' | 'property')}
                disabled={disabled}
                data-testid={`${testId}-metaAttribute-${index}`}
              >
                <option value="name">name</option>
                <option value="property">property</option>
              </select>
            </div>
          </>
        )}

        {keyedRow && (
          <>
            {ownsJsonPath(data.source) && (
              <div className="form-group-block">
                <label className="form-label-title" htmlFor={`ext-json-path-${index}`}>
                  JSON Path
                </label>
                <input
                  id={`ext-json-path-${index}`}
                  type="text"
                  className="form-text-input form-text-input-mono"
                  placeholder="e.g. user.organization.tier"
                  value={data.jsonPath || ''}
                  onChange={(e) => handleFieldChange('jsonPath', e.target.value)}
                  disabled={disabled}
                  data-testid={`${testId}-jsonPath-${index}`}
                />
              </div>
            )}
            <div className="form-group-block">
              <label className="form-label-title" htmlFor={`ext-pattern-${index}`}>
                Pattern
              </label>
              <input
                id={`ext-pattern-${index}`}
                type="text"
                className={`form-text-input form-text-input-mono ${patternError ? 'is-invalid' : ''}`.trim()}
                placeholder="e.g. ^env-(\w+)$"
                value={data.pattern || ''}
                onChange={(e) => handleFieldChange('pattern', e.target.value)}
                disabled={disabled}
                aria-describedby={`ext-pattern-help-${index}`}
                data-testid={`${testId}-pattern-${index}`}
              />
              <span
                id={`ext-pattern-help-${index}`}
                className="form-help-text"
                data-testid={`${testId}-pattern-help-${index}`}
              >
                Optional regex. Capture group 1 is used; with no groups, the whole match.
              </span>
              {patternError && errorMessage}
            </div>
          </>
        )}
      </div>

      <div className="form-stack">
        <div className="form-group-block">
          <label className="form-label-title" htmlFor={`ext-target-${index}`}>
            Assign Variable
          </label>
          <input
            id={`ext-target-${index}`}
            type="text"
            className={`form-text-input form-text-input-mono ${error && !keyedRow ? 'is-invalid' : ''}`.trim()}
            placeholder="$VAR"
            value={data.targetVariable}
            onChange={(e) => handleFieldChange('targetVariable', e.target.value)}
            disabled={disabled}
            data-testid={`${testId}-targetVariable-${index}`}
          />
          {!keyedRow && errorMessage}
        </div>

        <div className="form-group-block">
          <label className="form-label-title" htmlFor={`ext-default-${index}`}>
            Fallback Value
          </label>
          <input
            id={`ext-default-${index}`}
            type="text"
            className="form-text-input"
            placeholder="default"
            value={data.defaultValue || ''}
            onChange={(e) => handleFieldChange('defaultValue', e.target.value)}
            disabled={disabled}
            data-testid={`${testId}-defaultValue-${index}`}
          />
        </div>
      </div>
    </div>
  );
};
