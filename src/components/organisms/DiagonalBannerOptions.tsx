import React from 'react';
import { colorTextPatch, type ActionDraft, type BadgeCorner } from './action-draft';

type DiagonalFields = Pick<
  ActionDraft,
  | 'diagonalCorner'
  | 'diagonalText'
  | 'diagonalColor'
  | 'diagonalColorPicker'
  | 'diagonalTextColor'
  | 'diagonalTextColorPicker'
  | 'diagonalOpacity'
  | 'diagonalFont'
  | 'diagonalTextSize'
  | 'diagonalHeight'
  | 'diagonalAngle'
  | 'diagonalDistance'
>;

export interface DiagonalBannerOptionsProps {
  draft: DiagonalFields;
  /** Called with the changed fields only. */
  onDraftChange: (patch: Partial<ActionDraft>) => void;
  /** Called when the text changes, so a "Banner text is required" message goes away. */
  onClearActionError?: () => void;
  /** Clears the form-level message after the text changes. */
  onClearFormError?: () => void;
  /** The message from the last failed Save Action. */
  errorMessage?: string | null;
  /** The form-level message from the last failed Save Configuration. */
  formErrorMessage?: string | null;
}

const TEXT_REQUIRED = 'Banner text is required';

interface PxFieldProps {
  id: string;
  label: string;
  value: string;
  min: number;
  max?: number;
  step?: string;
  unit?: string;
  onChange: (value: string) => void;
}

const NumberField: React.FC<PxFieldProps> = ({ id, label, value, min, max, step, unit = 'px', onChange }) => (
  <div className="form-field">
    <label htmlFor={id} className="form-label">
      {label}
    </label>
    <div className="input-with-unit">
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        className="form-text-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={id}
      />
      <span className="unit-label">{unit}</span>
    </div>
  </div>
);

/**
 * The diagonal banner fields of the action editor (diagonal-banner spec §1.10).
 * Pure: it reports every edit through `onDraftChange`. The color fields keep hex values.
 */
export const DiagonalBannerOptions: React.FC<DiagonalBannerOptionsProps> = ({
  draft,
  onDraftChange,
  onClearActionError,
  onClearFormError,
  errorMessage,
  formErrorMessage,
}) => {
  const textInvalid = errorMessage === TEXT_REQUIRED || Boolean(formErrorMessage && !draft.diagonalText.trim());
  // Angle, height, distance and text size problems are shown under the field group.
  const fieldError = errorMessage && errorMessage !== TEXT_REQUIRED ? errorMessage : null;
  return (
    <div className="action-config-options" data-testid="diagonal-banner-options">
      <div className="form-field">
        <label htmlFor="select-diagonal-corner" className="form-label">
          Corner Position
        </label>
        <select
          id="select-diagonal-corner"
          className="form-select"
          data-testid="select-diagonal-corner"
          value={draft.diagonalCorner}
          onChange={(e) => onDraftChange({ diagonalCorner: e.target.value as BadgeCorner })}
        >
          <option value="top-right">Top Right</option>
          <option value="top-left">Top Left</option>
          <option value="bottom-right">Bottom Right</option>
          <option value="bottom-left">Bottom Left</option>
        </select>
      </div>

      <div className="form-field">
        <label htmlFor="input-diagonal-text" className="form-label">
          Banner Text <span className="required-star">*</span>
        </label>
        <input
          id="input-diagonal-text"
          type="text"
          className={`form-text-input ${textInvalid ? 'input-invalid' : ''}`}
          placeholder="e.g. PROD {{$ENV}}"
          value={draft.diagonalText}
          onChange={(e) => {
            onDraftChange({ diagonalText: e.target.value });
            onClearActionError?.();
            onClearFormError?.();
          }}
          data-testid="input-diagonal-text"
        />
        {textInvalid && (
          <span className="form-field-error" data-testid="error-diagonal-text">
            {TEXT_REQUIRED}
          </span>
        )}
      </div>

      {(
        [
          ['diagonalColor', 'diagonalColorPicker', 'input-diagonal-color', 'Background Color', '#dc2626'],
          ['diagonalTextColor', 'diagonalTextColorPicker', 'input-diagonal-text-color', 'Text Color', '#ffffff'],
        ] as const
      ).map(([field, pickerField, id, label, placeholder]) => (
        <div className="form-field" key={id}>
          <label htmlFor={id} className="form-label">
            {label}
          </label>
          <div className="color-picker-row">
            <input
              id={`${id}-picker`}
              type="color"
              className="color-wheel-picker"
              value={draft[pickerField]}
              onChange={(e) => onDraftChange({ [pickerField]: e.target.value, [field]: e.target.value })}
              data-testid={`${id}-picker`}
            />
            <input
              id={id}
              type="text"
              className="form-text-input color-text-input"
              value={draft[field]}
              onChange={(e) => onDraftChange(colorTextPatch(field, e.target.value))}
              data-testid={id}
              placeholder={placeholder}
            />
          </div>
        </div>
      ))}

      <NumberField
        id="input-diagonal-opacity"
        label="Opacity (0–1)"
        value={draft.diagonalOpacity}
        min={0}
        max={1}
        step="0.05"
        unit=""
        onChange={(v) => onDraftChange({ diagonalOpacity: v })}
      />

      <div className="form-field">
        <label htmlFor="input-diagonal-font" className="form-label">
          Text Font
        </label>
        <input
          id="input-diagonal-font"
          type="text"
          className="form-text-input"
          placeholder="sans-serif"
          value={draft.diagonalFont}
          onChange={(e) => onDraftChange({ diagonalFont: e.target.value })}
          data-testid="input-diagonal-font"
        />
      </div>

      <NumberField
        id="input-diagonal-text-size"
        label="Text Size"
        value={draft.diagonalTextSize}
        min={1}
        onChange={(v) => onDraftChange({ diagonalTextSize: v })}
      />
      <NumberField
        id="input-diagonal-height"
        label="Height"
        value={draft.diagonalHeight}
        min={1}
        onChange={(v) => onDraftChange({ diagonalHeight: v })}
      />
      <NumberField
        id="input-diagonal-angle"
        label="Angle (0–90)"
        value={draft.diagonalAngle}
        min={0}
        max={90}
        step="any"
        unit="°"
        onChange={(v) => onDraftChange({ diagonalAngle: v })}
      />
      <NumberField
        id="input-diagonal-distance"
        label="Distance from Corner"
        value={draft.diagonalDistance}
        min={0}
        onChange={(v) => onDraftChange({ diagonalDistance: v })}
      />
      {fieldError && (
        <span className="form-field-error" data-testid="error-diagonal-options">
          {fieldError}
        </span>
      )}
    </div>
  );
};
