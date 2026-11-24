import React, { useRef, useState } from 'react';
import type { Transformation } from '../../schema/configuration';
import { rowsToMap, type LookupRow } from './transformation-editing';
import { IconButton } from '../atoms/IconButton';
import { PlusIcon, TrashIcon } from '../atoms/Icons';

export interface ParameterFormProps {
  step: Transformation;
  onChange: (updated: Transformation) => void;
  disabled?: boolean;
}

type StepOf<O extends Transformation['operation']> = Extract<Transformation, { operation: O }>;

/** Sets or removes one optional parameter. An empty value removes it, so the engine default applies. */
function withParam(step: Transformation, key: string, value: unknown): Transformation {
  const next: Record<string, unknown> = { ...step };
  if (value === undefined || value === '') delete next[key];
  else next[key] = value;
  return next as Transformation;
}

/** An integer input value, or undefined when it is empty. Non-integers are kept so validation can report them. */
const toNumber = (raw: string): number | undefined => (raw.trim() === '' ? undefined : Number(raw));

const Field: React.FC<{ id: string; label: string; children: React.ReactNode; hint?: string }> = ({
  id,
  label,
  children,
  hint,
}) => (
  <div className="form-group-block">
    <label className="form-label-title" htmlFor={id}>
      {label}
    </label>
    {children}
    {hint && <small className="form-help-text">{hint}</small>}
  </div>
);

export const SplitTakeForm: React.FC<ParameterFormProps> = ({ step, onChange, disabled }) => {
  const s = step as StepOf<'split-take'>;
  return (
    <>
      <Field id={`transformation-delimiter-${s.id}`} label="Delimiter" hint='Default "-".'>
        <input
          id={`transformation-delimiter-${s.id}`}
          className="form-text-input form-text-input-mono"
          value={s.delimiter ?? ''}
          placeholder="-"
          onChange={(e) => onChange(withParam(s, 'delimiter', e.target.value))}
          disabled={disabled}
          data-testid={`input-transformation-delimiter-${s.id}`}
        />
      </Field>
      <Field id={`transformation-side-${s.id}`} label="Take from">
        <select
          id={`transformation-side-${s.id}`}
          className="form-text-input"
          value={s.side ?? 'left'}
          onChange={(e) => onChange(withParam(s, 'side', e.target.value === 'left' ? undefined : e.target.value))}
          disabled={disabled}
          data-testid={`select-transformation-side-${s.id}`}
        >
          <option value="left">Left</option>
          <option value="right">Right</option>
        </select>
      </Field>
      <Field id={`transformation-count-${s.id}`} label="Segments to keep" hint="Default 1.">
        <input
          id={`transformation-count-${s.id}`}
          type="number"
          min={1}
          step={1}
          className="form-text-input"
          value={s.count ?? ''}
          placeholder="1"
          onChange={(e) => onChange(withParam(s, 'count', toNumber(e.target.value)))}
          disabled={disabled}
          data-testid={`input-transformation-count-${s.id}`}
        />
      </Field>
    </>
  );
};

export const SliceForm: React.FC<ParameterFormProps> = ({ step, onChange, disabled }) => {
  const s = step as StepOf<'slice'>;
  return (
    <>
      <Field id={`transformation-start-${s.id}`} label="Start" hint="Character index; negative counts from the end. Default 0.">
        <input
          id={`transformation-start-${s.id}`}
          type="number"
          step={1}
          className="form-text-input"
          value={s.start ?? ''}
          placeholder="0"
          onChange={(e) => onChange(withParam(s, 'start', toNumber(e.target.value)))}
          disabled={disabled}
          data-testid={`input-transformation-start-${s.id}`}
        />
      </Field>
      <Field id={`transformation-end-${s.id}`} label="End (optional)" hint="Not included. Empty: to the end.">
        <input
          id={`transformation-end-${s.id}`}
          type="number"
          step={1}
          className="form-text-input"
          value={s.end ?? ''}
          onChange={(e) => onChange(withParam(s, 'end', toNumber(e.target.value)))}
          disabled={disabled}
          data-testid={`input-transformation-end-${s.id}`}
        />
      </Field>
    </>
  );
};

export const TruncateForm: React.FC<ParameterFormProps> = ({ step, onChange, disabled }) => {
  const s = step as StepOf<'truncate'>;
  return (
    <>
      <Field id={`transformation-length-${s.id}`} label="Maximum characters" hint="The suffix is not counted. Default 20.">
        <input
          id={`transformation-length-${s.id}`}
          type="number"
          min={1}
          step={1}
          className="form-text-input"
          value={s.length ?? ''}
          placeholder="20"
          onChange={(e) => onChange(withParam(s, 'length', toNumber(e.target.value)))}
          disabled={disabled}
          data-testid={`input-transformation-length-${s.id}`}
        />
      </Field>
      <Field
        id={`transformation-suffix-${s.id}`}
        label="Suffix"
        hint='Added only when the text is cut. Default "...". Clear the field to add no suffix.'
      >
        <input
          id={`transformation-suffix-${s.id}`}
          className="form-text-input"
          value={s.suffix ?? '...'}
          // An empty suffix is a real value ("add nothing"), so keep "" instead of removing the key.
          onChange={(e) => onChange({ ...s, suffix: e.target.value })}
          disabled={disabled}
          data-testid={`input-transformation-suffix-${s.id}`}
        />
      </Field>
    </>
  );
};

export const ReplaceForm: React.FC<ParameterFormProps> = ({ step, onChange, disabled }) => {
  const s = step as StepOf<'replace'> | StepOf<'replace-all'>;
  return (
    <>
      <Field id={`transformation-search-${s.id}`} label="Find (literal text)">
        <input
          id={`transformation-search-${s.id}`}
          className="form-text-input form-text-input-mono"
          value={s.search ?? ''}
          onChange={(e) => onChange({ ...s, search: e.target.value })}
          disabled={disabled}
          data-testid={`input-transformation-search-${s.id}`}
        />
      </Field>
      <Field id={`transformation-replacement-${s.id}`} label="Replace with" hint="Inserted as written. Empty removes the text.">
        <input
          id={`transformation-replacement-${s.id}`}
          className="form-text-input form-text-input-mono"
          value={s.replacement ?? ''}
          onChange={(e) => onChange(withParam(s, 'replacement', e.target.value))}
          disabled={disabled}
          data-testid={`input-transformation-replacement-${s.id}`}
        />
      </Field>
    </>
  );
};

export const RegexReplaceForm: React.FC<ParameterFormProps> = ({ step, onChange, disabled }) => {
  const s = step as StepOf<'regex-replace'>;
  return (
    <>
      <Field
        id={`transformation-pattern-${s.id}`}
        label="Pattern (regular expression)"
        hint="Lookahead, lookbehind and \1 backreferences are not supported."
      >
        <input
          id={`transformation-pattern-${s.id}`}
          className="form-text-input form-text-input-mono"
          value={s.pattern ?? ''}
          spellCheck={false}
          onChange={(e) => onChange({ ...s, pattern: e.target.value })}
          disabled={disabled}
          data-testid={`input-transformation-pattern-${s.id}`}
        />
      </Field>
      <Field
        id={`transformation-replacement-${s.id}`}
        label="Replace with"
        hint="$1, $2, $<name> and $& insert the match. Empty removes it."
      >
        <input
          id={`transformation-replacement-${s.id}`}
          className="form-text-input form-text-input-mono"
          value={s.replacement ?? ''}
          spellCheck={false}
          onChange={(e) => onChange(withParam(s, 'replacement', e.target.value))}
          disabled={disabled}
          data-testid={`input-transformation-replacement-${s.id}`}
        />
      </Field>
      <Field
        id={`transformation-flags-${s.id}`}
        label="Flags"
        hint="g = all matches, i = ignore case, m, s, u. Empty = first match only."
      >
        <input
          id={`transformation-flags-${s.id}`}
          className="form-text-input form-text-input-mono"
          value={s.flags ?? 'g'}
          spellCheck={false}
          onChange={(e) => onChange({ ...s, flags: e.target.value })}
          disabled={disabled}
          data-testid={`input-transformation-flags-${s.id}`}
        />
      </Field>
    </>
  );
};

export const UrlDecodeForm: React.FC<ParameterFormProps> = ({ step, onChange, disabled }) => {
  const s = step as StepOf<'url-decode'>;
  return (
    <label className="form-checkbox-row">
      <input
        type="checkbox"
        checked={Boolean(s.plusAsSpace)}
        onChange={(e) => onChange(withParam(s, 'plusAsSpace', e.target.checked || undefined))}
        disabled={disabled}
        data-testid={`checkbox-transformation-plus-as-space-${s.id}`}
      />{' '}
      Treat + as a space (HTML form data)
    </label>
  );
};

/** base64-decode has no parameters; the note explains what a decoded JWT can be used for. */
export const Base64DecodeNote: React.FC<ParameterFormProps> = ({ step }) => (
  <small className="form-help-text" data-testid={`note-transformation-base64-${step.id}`}>
    Accepts standard and URL-safe Base64, with or without padding. To read a JWT payload, first take
    the middle part with two split steps on ".". The JWT signature is not verified, so use the decoded
    payload for display only, never for security decisions.
  </small>
);

/**
 * Lookup editor: key/value rows, a default and case sensitivity. The rows are kept
 * locally while the user types, because a JSON object cannot hold two equal keys.
 * Render it with `key={step.id}` so it starts again for another step.
 */
/** A lookup row in the editor. `uid` is a stable React key; it is never saved. */
type EditorRow = LookupRow & { uid: number };

export const LookupForm: React.FC<ParameterFormProps> = ({ step, onChange, disabled }) => {
  const s = step as StepOf<'lookup'>;
  // Initial rows use their index as uid; the ref continues after them and is read only in handlers.
  const [rows, setRows] = useState<EditorRow[]>(() =>
    Object.entries(s.map ?? {}).map(([key, value], uid) => ({ key, value, uid }))
  );
  const nextUid = useRef(rows.length);
  const newRow = (key = '', value = ''): EditorRow => ({ key, value, uid: nextUid.current++ });
  const { duplicates } = rowsToMap(rows);

  const update = (next: EditorRow[]) => {
    setRows(next);
    onChange({ ...s, map: rowsToMap(next).map });
  };

  return (
    <>
      <div className="form-group-block" data-testid={`lookup-table-${s.id}`}>
        <span className="form-label-title">Map (key → value)</span>
        {rows.map((row, i) => (
          <div key={row.uid} className="lookup-row" data-testid={`lookup-row-${s.id}-${i}`}>
            <input
              className="form-text-input form-text-input-mono"
              aria-label={`Key ${i + 1}`}
              value={row.key}
              placeholder="key"
              onChange={(e) => update(rows.map((r, j) => (j === i ? { ...r, key: e.target.value } : r)))}
              disabled={disabled}
              data-testid={`input-lookup-key-${s.id}-${i}`}
            />
            <input
              className="form-text-input"
              aria-label={`Value ${i + 1}`}
              value={row.value}
              placeholder="value"
              onChange={(e) => update(rows.map((r, j) => (j === i ? { ...r, value: e.target.value } : r)))}
              disabled={disabled}
              data-testid={`input-lookup-value-${s.id}-${i}`}
            />
            <IconButton
              icon={<TrashIcon />}
              label={`Remove row ${i + 1}`}
              variant="danger"
              onClick={() => update(rows.filter((_, j) => j !== i))}
              disabled={disabled}
              testId={`btn-delete-lookup-row-${s.id}-${i}`}
            />
          </div>
        ))}
        <IconButton
          icon={<PlusIcon />}
          label="Add lookup row"
          variant="add"
          className="btn-icon-add-row"
          onClick={() => update([...rows, newRow()])}
          disabled={disabled}
          testId={`btn-add-lookup-row-${s.id}`}
        />
        {duplicates.length > 0 && (
          <span className="form-error-msg" role="alert" data-testid={`error-lookup-${s.id}`}>
            Duplicate key {duplicates.map((k) => `"${k}"`).join(', ')}: only the first row is saved.
          </span>
        )}
      </div>
      <Field
        id={`lookup-default-${s.id}`}
        label="Default (optional)"
        hint="Used when no key matches or the input is missing. Empty: keep the input."
      >
        <input
          id={`lookup-default-${s.id}`}
          className="form-text-input"
          value={s.default ?? ''}
          onChange={(e) => onChange(withParam(s, 'default', e.target.value))}
          disabled={disabled}
          data-testid={`input-lookup-default-${s.id}`}
        />
      </Field>
      <label className="form-checkbox-row">
        <input
          type="checkbox"
          checked={Boolean(s.caseSensitive)}
          onChange={(e) => onChange(withParam(s, 'caseSensitive', e.target.checked || undefined))}
          disabled={disabled}
          data-testid={`checkbox-lookup-case-sensitive-${s.id}`}
        />{' '}
        Case-sensitive keys
      </label>
    </>
  );
};
