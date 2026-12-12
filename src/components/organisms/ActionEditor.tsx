import React, { useState } from 'react';
import { ACTION_DEFAULTS } from '../../schema/values';
import { ConditionWorkbench } from './ConditionWorkbench';
import type { TabContextHookResult } from '../../hooks/useTabContext';
import { DiagonalBannerPreview } from '../atoms/DiagonalBannerPreview';
import { ActionVariableTextField } from '../molecules/ActionVariableTextField';
import { fillPreviewText } from '../../engine/tab-context/preview-text';
import { DiagonalBannerOptions } from './DiagonalBannerOptions';
import {
  actionTypeMeta,
  BADGE_TEXT_REQUIRED,
  colorPickerPatch,
  colorTextPatch,
  type ActionDraft,
  type ActionDraftType,
  type BadgeCorner,
} from './action-draft';

export interface ActionEditorProps {
  draft: ActionDraft;
  /** Index of the action being edited, or null for a new action. */
  editingIndex: number | null;
  /** The message from the last failed Save Action (for example "Banner text is required"). */
  errorMessage?: string | null;
  /** The form-level message from the last failed Save Configuration. */
  formErrorMessage?: string | null;
  /** The predicate problem, when the predicate is not valid. */
  predicateError?: string;
  /** Variables the predicate may use, without `$`. */
  declaredVariables: readonly string[];
  /** Live Tab Context for evaluating conditions in real time. */
  tabContext?: TabContextHookResult;
  /** Called with the changed fields only. */
  onDraftChange: (patch: Partial<ActionDraft>) => void;
  onClearActionError: () => void;
  /** Clears the form-level message. With `onlyIf`, only when the message is that text. */
  onClearFormError: (onlyIf?: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

/**
 * The inline Stage 4 action editor (specs/06-user-interface/multiple-actions/spec.md).
 * Pure: it holds only the preview flash state and reports every edit through its callbacks.
 */
export const ActionEditor: React.FC<ActionEditorProps> = ({
  draft,
  editingIndex,
  errorMessage,
  formErrorMessage,
  declaredVariables,
  tabContext,
  onDraftChange,
  onClearActionError,
  onClearFormError,
  onSave,
  onCancel,
}) => {
  const [previewFlashing, setPreviewFlashing] = useState(false);
  // Previews show the Tab Context values; the stored text keeps its tokens (tab-context spec rule 10).
  // The placeholder shows only when nothing is typed: a variable with an empty value shows as empty.
  const previewOr = (text: string, placeholder: string) =>
    text ? fillPreviewText(text, tabContext?.state, tabContext?.variablesMap) : placeholder;
  // For required text: whitespace-only text cannot be saved (Save Action trims it and blocks), so it shows the prompt too.
  const previewOrPrompt = (text: string, prompt: string) => previewOr(text.trim() ? text : "", prompt);
  // Same rule as Banner Text: a blocked Save Configuration also marks empty Badge Text.
  const badgeTextInvalid =
    errorMessage === BADGE_TEXT_REQUIRED || Boolean(formErrorMessage && !draft.badgeText.trim());

  const pickColor = (field: Parameters<typeof colorPickerPatch>[0]) => (e: React.ChangeEvent<HTMLInputElement>) =>
    onDraftChange(colorPickerPatch(field, e.target.value));
  const typeColor = (field: Parameters<typeof colorTextPatch>[0]) => (e: React.ChangeEvent<HTMLInputElement>) =>
    onDraftChange(colorTextPatch(field, e.target.value));

  /** Restarts the preview flash animation. */
  const triggerFlash = () => {
    setPreviewFlashing(false);
    setTimeout(() => {
      setPreviewFlashing(true);
      setTimeout(() => setPreviewFlashing(false), 800);
    }, 20);
  };

  const typeMeta = actionTypeMeta(draft);

  return (
    <div
      className="pipeline-spec-box"
      data-testid="section-action-summary"
    >
      <div className="pipeline-spec-header">
        <span className="stage-title">
          {editingIndex !== null
            ? `Edit Action #${editingIndex + 1}`
            : "Configure New Action"}
        </span>
        <span className={`stage-badge ${typeMeta.badgeClass}`}>{typeMeta.label}</span>
      </div>

      {/* Action Type Dropdown */}
      <div className="form-field" style={{ marginTop: "8px" }}>
        <label htmlFor="select-action-type" className="form-label">
          Action Type
        </label>
        <select
          id="select-action-type"
          className="form-select"
          data-testid="select-action-type"
          value={draft.actionType}
          onChange={(e) => {
            const val = e.target.value as ActionDraftType;
            onDraftChange({ actionType: val });
            onClearActionError();
            onClearFormError();
          }}
        >
          <option value="page-border">Page Border</option>
          <option value="banner">Banner</option>
          <option value="browser-tab">Tab Title</option>
          <option value="corner-badge">Corner Badge</option>
          <option value="diagonal-banner">Diagonal Banner</option>
        </select>
      </div>

      {/* Outline Configuration Options */}
      {draft.actionType === "page-border" && (
        <div className="action-config-options" data-testid="outline-options">
          {/* Thickness */}
          <div className="form-field">
            <label htmlFor="input-outline-thickness" className="form-label">
              Thickness (px)
            </label>
            <div className="input-with-unit">
              <input
                id="input-outline-thickness"
                type="number"
                min="1"
                max="50"
                className="form-text-input"
                value={draft.outlineThickness}
                onChange={(e) => onDraftChange({ outlineThickness: e.target.value })}
                data-testid="input-outline-thickness"
                placeholder={String(ACTION_DEFAULTS['page-border'].width)}
              />
              <span className="unit-label">px</span>
            </div>
          </div>

          {/* Color */}
          <div className="form-field">
            <label htmlFor="input-outline-color" className="form-label">
              Outline Color (RGB)
            </label>
            <div className="color-picker-row">
              <input
                id="input-outline-color-picker"
                type="color"
                className="color-wheel-picker"
                value={draft.outlineColorPicker}
                onChange={pickColor('outlineColor')}
                data-testid="input-outline-color-picker"
                title="Select RGB color from wheel"
              />
              <input
                id="input-outline-color"
                type="text"
                className="form-text-input color-text-input"
                value={draft.outlineColor}
                onChange={typeColor('outlineColor')}
                data-testid="input-outline-color"
                placeholder="rgb(255, 0, 0)"
              />
            </div>
          </div>

          {/* Opacity */}
          <div className="form-field">
            <label htmlFor="input-outline-opacity" className="form-label">
              Opacity (%)
            </label>
            <div className="input-with-unit">
              <input
                id="input-outline-opacity"
                type="number"
                min="0"
                max="100"
                className="form-text-input"
                value={draft.outlineOpacity}
                onChange={(e) => onDraftChange({ outlineOpacity: e.target.value })}
                data-testid="input-outline-opacity"
                placeholder={String(Math.round(ACTION_DEFAULTS['page-border'].opacity * 100))}
              />
              <span className="unit-label">%</span>
            </div>
          </div>

          {/* Pulse Option */}
          <div className="form-field">
            <label className="checkbox-label" htmlFor="input-outline-pulse">
              <input
                id="input-outline-pulse"
                type="checkbox"
                checked={draft.outlinePulse}
                onChange={(e) => onDraftChange({ outlinePulse: e.target.checked })}
                data-testid="toggle-outline-pulse"
              />
              <span>Pulse outline</span>
            </label>
          </div>

          {draft.outlinePulse && (
            <div className="form-field" data-testid="outline-pulse-options">
              <label htmlFor="input-outline-pulse-duration" className="form-label">
                Pulse Duration (seconds)
              </label>
              <div className="input-with-unit">
                <input
                  id="input-outline-pulse-duration"
                  type="number"
                  min="0.5"
                  max="60"
                  step="0.5"
                  className="form-text-input"
                  value={draft.outlinePulseDuration}
                  onChange={(e) => onDraftChange({ outlinePulseDuration: e.target.value })}
                  data-testid="input-outline-pulse-duration"
                  placeholder={String(ACTION_DEFAULTS['page-border'].pulseDuration)}
                />
                <span className="unit-label">s</span>
              </div>
            </div>
          )}

          {/* Flash Option */}
          <div className="form-field">
            <label className="checkbox-label" htmlFor="input-outline-flash">
              <input
                id="input-outline-flash"
                type="checkbox"
                checked={draft.outlineFlash}
                onChange={(e) => {
                  onDraftChange({ outlineFlash: e.target.checked });
                  if (e.target.checked) triggerFlash();
                }}
                data-testid="toggle-outline-flash"
              />
              <span>Flash color change when tab becomes active</span>
            </label>
          </div>
        </div>
      )}

      {/* Banner Configuration Options */}
      {draft.actionType === "banner" && (
        <div className="action-config-options" data-testid="banner-options">
          {/* Banner Position */}
          <div className="form-field">
            <label htmlFor="select-banner-position" className="form-label">
              Banner Position
            </label>
            <select
              id="select-banner-position"
              className="form-select"
              data-testid="select-banner-position"
              value={draft.bannerPosition}
              onChange={(e) =>
                onDraftChange({ bannerPosition: e.target.value as "top" | "bottom" })
              }
            >
              <option value="top">Top of page</option>
              <option value="bottom">Bottom of page</option>
            </select>
          </div>

          {/* Banner Text (Required) */}
          <ActionVariableTextField
            id="input-banner-text"
            label="Banner Text"
            required
            value={draft.bannerText}
            placeholder="e.g. STAGING ENVIRONMENT"
            inputTestId="input-banner-text"
            error={
              errorMessage === "Banner text is required" ||
              (formErrorMessage && !draft.bannerText.trim())
                ? { message: "Banner text is required", testId: "error-banner-text" }
                : null
            }
            declaredVariables={declaredVariables}
            onChange={(nextValue) => {
              onDraftChange({ bannerText: nextValue });
              onClearActionError();
              onClearFormError();
            }}
          />

          {/* Banner Height */}
          <div className="form-field">
            <label htmlFor="input-banner-height" className="form-label">
              Height (px)
            </label>
            <div className="input-with-unit">
              <input
                id="input-banner-height"
                type="number"
                min="16"
                max="200"
                className="form-text-input"
                value={draft.bannerHeight}
                onChange={(e) => onDraftChange({ bannerHeight: e.target.value })}
                data-testid="input-banner-height"
                placeholder="36"
              />
              <span className="unit-label">px</span>
            </div>
          </div>

          {/* Banner Background Color */}
          <div className="form-field">
            <label htmlFor="input-banner-color" className="form-label">
              Background Color
            </label>
            <div className="color-picker-row">
              <input
                id="input-banner-color-picker"
                type="color"
                className="color-wheel-picker"
                value={draft.bannerColorPicker}
                onChange={pickColor('bannerColor')}
                data-testid="input-banner-color-picker"
                title="Pick background color"
              />
              <input
                id="input-banner-color"
                type="text"
                className="form-text-input color-text-input"
                value={draft.bannerColor}
                onChange={typeColor('bannerColor')}
                data-testid="input-banner-color"
                placeholder={ACTION_DEFAULTS.banner.color}
              />
            </div>
          </div>

          {/* Banner Opacity */}
          <div className="form-field">
            <label htmlFor="input-banner-opacity" className="form-label">
              Opacity (%)
            </label>
            <div className="input-with-unit">
              <input
                id="input-banner-opacity"
                type="number"
                min="0"
                max="100"
                className="form-text-input"
                value={draft.bannerOpacity}
                onChange={(e) => onDraftChange({ bannerOpacity: e.target.value })}
                data-testid="input-banner-opacity"
                placeholder={String(Math.round(ACTION_DEFAULTS.banner.opacity * 100))}
              />
              <span className="unit-label">%</span>
            </div>
          </div>

          {/* Banner Text Color */}
          <div className="form-field">
            <label htmlFor="input-banner-text-color" className="form-label">
              Text Color
            </label>
            <div className="color-picker-row">
              <input
                id="input-banner-text-color-picker"
                type="color"
                className="color-wheel-picker"
                value={draft.bannerTextColorPicker}
                onChange={pickColor('bannerTextColor')}
                data-testid="input-banner-text-color-picker"
                title="Pick text color"
              />
              <input
                id="input-banner-text-color"
                type="text"
                className="form-text-input color-text-input"
                value={draft.bannerTextColor}
                onChange={typeColor('bannerTextColor')}
                data-testid="input-banner-text-color"
                placeholder={ACTION_DEFAULTS.banner.textColor}
              />
            </div>
          </div>

          {/* Banner Font */}
          <div className="form-field">
            <label htmlFor="select-banner-font" className="form-label">
              Text Font
            </label>
            <select
              id="select-banner-font"
              className="form-select"
              data-testid="select-banner-font"
              value={draft.bannerFont}
              onChange={(e) => onDraftChange({ bannerFont: e.target.value })}
            >
              <option value="sans-serif">Sans-serif</option>
              <option value="serif">Serif</option>
              <option value="monospace">Monospace</option>
              <option value="system-ui">System UI</option>
            </select>
          </div>
        </div>
      )}

      {/* Tab Configuration Options */}
      {draft.actionType === "browser-tab" && (
        <div className="action-config-options" data-testid="tab-options">
          {/* Tab Text (Required) */}
          <ActionVariableTextField
            key={draft.actionType}
            id="input-tab-text"
            label="Tab Text / Name"
            required
            value={draft.tabText}
            placeholder="e.g. [PROD] Acme Console"
            inputTestId="input-tab-text"
            error={
              errorMessage === "Tab text is required" ||
              formErrorMessage === "Tab text is required"
                ? {
                    message: "Tab text is required",
                    testId: "error-tab-text",
                    className: "error-hint",
                  }
                : null
            }
            declaredVariables={declaredVariables}
            onChange={(nextValue) => {
              onDraftChange({ tabText: nextValue });
              onClearActionError();
              onClearFormError("Tab text is required");
            }}
          />

          {/* Tab Title Mode */}
          <div className="form-field">
            <label htmlFor="select-tab-mode" className="form-label">
              Title Modification Mode
            </label>
            <select
              id="select-tab-mode"
              className="form-select"
              data-testid="select-tab-mode"
              value={draft.tabMode}
              onChange={(e) =>
                onDraftChange({ tabMode: e.target.value as "prefix" | "suffix" | "replace" })
              }
            >
              <option value="replace">Replace Title</option>
              <option value="prefix">Prefix (Prepend to Title)</option>
              <option value="suffix">Suffix (Append to Title)</option>
            </select>
          </div>

          {/* Tab Color */}
          <div className="form-field">
            <label htmlFor="input-tab-color" className="form-label">
              Tab Color (Chrome Tab Group & Favicon)
            </label>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "8px" }}>
              {[
                { name: "Cyan", hex: "#06b6d4" },
                { name: "Blue", hex: "#3b82f6" },
                { name: "Red", hex: "#ef4444" },
                { name: "Green", hex: "#10b981" },
                { name: "Yellow", hex: "#eab308" },
                { name: "Orange", hex: "#f97316" },
                { name: "Purple", hex: "#a855f7" },
                { name: "Pink", hex: "#ec4899" },
                { name: "Grey", hex: "#6b7280" },
              ].map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  style={{
                    backgroundColor: preset.hex,
                    width: "22px",
                    height: "22px",
                    borderRadius: "50%",
                    border: (draft.tabColorPicker || "").toLowerCase() === preset.hex.toLowerCase()
                      ? "2px solid #ffffff"
                      : "1px solid rgba(0,0,0,0.2)",
                    boxShadow: (draft.tabColorPicker || "").toLowerCase() === preset.hex.toLowerCase()
                      ? "0 0 0 2px #0891b2"
                      : "none",
                    cursor: "pointer",
                    padding: 0,
                  }}
                  title={`Chrome ${preset.name}`}
                  onClick={() => onDraftChange({ tabColor: preset.hex, tabColorPicker: preset.hex })}
                />
              ))}
            </div>
            <div className="color-picker-row">
              <input
                id="input-tab-color-picker"
                type="color"
                className="color-wheel-picker"
                value={draft.tabColorPicker}
                onChange={pickColor('tabColor')}
                data-testid="input-tab-color-picker"
                title="Select tab color from wheel"
              />
              <input
                id="input-tab-color"
                type="text"
                className="form-text-input color-text-input"
                value={draft.tabColor}
                onChange={typeColor('tabColor')}
                data-testid="input-tab-color"
                placeholder="#06b6d4"
              />
            </div>
          </div>

          {/* Optional Chrome Tab Group Toggle */}
          <div
            className="form-field"
            style={{
              marginTop: "10px",
              padding: "8px 10px",
              background: "var(--bg-root, #f8fafc)",
              borderRadius: "6px",
              border: "1px solid var(--border-subtle, #e2e8f0)",
            }}
          >
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                cursor: "pointer",
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-main, #0f172a)",
              }}
            >
              <input
                type="checkbox"
                checked={draft.groupTab}
                onChange={(e) => onDraftChange({ groupTab: e.target.checked })}
                data-testid="checkbox-group-tab"
                style={{
                  width: "16px",
                  height: "16px",
                  cursor: "pointer",
                  accentColor: "#0891b2",
                }}
              />
              <span>Group tab in Chrome tab strip</span>
            </label>
            <small
              className="field-hint"
              style={{ display: "block", marginLeft: "24px", marginTop: "2px" }}
            >
              {draft.groupTab
                ? "Enabled: Creates a native colored Chrome Tab Group around matching tabs."
                : "Disabled: Only updates the page title and paints the tab icon; leaves the tab ungrouped."}
            </small>
          </div>
        </div>
      )}

      {/* Corner Badge Configuration Options */}
      {draft.actionType === "corner-badge" && (
        <div className="action-config-options" data-testid="corner-badge-options">
          {/* Corner Position */}
          <div className="form-field">
            <label htmlFor="select-badge-corner" className="form-label">
              Corner Position
            </label>
            <select
              id="select-badge-corner"
              className="form-select"
              data-testid="select-badge-corner"
              value={draft.badgeCorner}
              onChange={(e) =>
                onDraftChange({ badgeCorner: e.target.value as BadgeCorner })
              }
            >
              <option value="top-right">Top Right</option>
              <option value="top-left">Top Left</option>
              <option value="bottom-right">Bottom Right</option>
              <option value="bottom-left">Bottom Left</option>
            </select>
          </div>

          {/* Badge Text */}
          <ActionVariableTextField
            id="input-badge-text"
            label="Badge Text"
            required
            value={draft.badgeText}
            placeholder="e.g. LIVE DB"
            inputTestId="input-badge-text"
            error={
              badgeTextInvalid
                ? { message: BADGE_TEXT_REQUIRED, testId: "error-badge-text" }
                : null
            }
            declaredVariables={declaredVariables}
            onChange={(nextValue) => {
              onDraftChange({ badgeText: nextValue });
              onClearActionError();
              onClearFormError();
            }}
          />

          {/* Badge Color */}
          <div className="form-field">
            <label htmlFor="input-badge-color" className="form-label">
              Badge Background Color
            </label>
            <div className="color-picker-row">
              <input
                id="input-badge-color-picker"
                type="color"
                className="color-wheel-picker"
                value={draft.badgeColorPicker}
                // Unlike the other pickers, the badge field keeps the hex, not rgb().
                onChange={(e) =>
                  onDraftChange({ badgeColorPicker: e.target.value, badgeColor: e.target.value })
                }
                data-testid="input-badge-color-picker"
              />
              <input
                id="input-badge-color"
                type="text"
                className="form-text-input color-text-input"
                value={draft.badgeColor}
                onChange={typeColor('badgeColor')}
                data-testid="input-badge-color"
                placeholder={ACTION_DEFAULTS['corner-badge'].color}
              />
            </div>
          </div>
        </div>
      )}

      {/* Diagonal Banner Configuration Options */}
      {draft.actionType === "diagonal-banner" && (
        <DiagonalBannerOptions
          draft={draft}
          onDraftChange={onDraftChange}
          onClearActionError={onClearActionError}
          onClearFormError={() => onClearFormError()}
          errorMessage={errorMessage}
          formErrorMessage={formErrorMessage}
          declaredVariables={declaredVariables}
        />
      )}

      {/* Action Preview */}
      {draft.actionType === "browser-tab" ? (
        <div className="tab-preview-frame" data-testid="preview-tab">
          {draft.groupTab && (
            <div
              className="simulated-tab-group-pill"
              data-testid="preview-tab-group-pill"
              style={{
                backgroundColor: draft.tabColor || "#06b6d4",
                color: "#ffffff",
                fontSize: "11px",
                fontWeight: 700,
                padding: "2px 8px",
                borderRadius: "4px",
                marginRight: "6px",
                letterSpacing: "0.4px",
                textTransform: "uppercase",
              }}
            >
              {previewOr(draft.tabText, "Group")}
            </div>
          )}
          <div
            className="simulated-browser-tab"
            style={{ borderTopColor: draft.tabColor || "#06b6d4" }}
          >
            <span
              className="tab-color-dot"
              data-testid="preview-tab-color-dot"
              style={{ backgroundColor: draft.tabColor || "#06b6d4" }}
            />
            <span className="preview-tab-title" data-testid="preview-tab-title">
              {draft.tabMode === "prefix"
                ? `${previewOr(draft.tabText, "[ENV] ")}Acme Console`
                : draft.tabMode === "suffix"
                ? `Acme Console ${previewOr(draft.tabText, "[ENV]")}`
                : previewOr(draft.tabText, "(Enter tab name...)")}
            </span>
          </div>
        </div>
      ) : draft.actionType === "banner" ? (
        <div
          className="banner-preview-frame"
          data-testid="preview-banner"
          style={{
            backgroundColor: draft.bannerColor || ACTION_DEFAULTS.banner.color,
            color: draft.bannerTextColor || ACTION_DEFAULTS.banner.textColor,
            fontFamily: draft.bannerFont || ACTION_DEFAULTS.banner.textFont,
            opacity: (parseFloat(draft.bannerOpacity) || 100) / 100,
            minHeight: `${draft.bannerHeight || 36}px`,
            height: `${draft.bannerHeight || 36}px`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 700,
            letterSpacing: "0.5px",
            borderRadius: "4px",
            margin: "8px 0",
            padding: "0 12px",
            boxSizing: "border-box",
            boxShadow: "0 2px 6px rgba(0, 0, 0, 0.25)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          <span>{previewOr(draft.bannerText, "(Enter banner text...)")}</span>
        </div>
      ) : draft.actionType === "diagonal-banner" ? (
        <DiagonalBannerPreview
          corner={draft.diagonalCorner}
          angle={parseFloat(draft.diagonalAngle)}
          distance={parseFloat(draft.diagonalDistance)}
          height={parseFloat(draft.diagonalHeight)}
          color={draft.diagonalColor}
          textColor={draft.diagonalTextColor}
          opacity={
            draft.diagonalOpacity.trim() === ""
              ? ACTION_DEFAULTS['diagonal-banner'].opacity
              : parseFloat(draft.diagonalOpacity)
          }
          font={draft.diagonalFont}
          textSize={parseFloat(draft.diagonalTextSize)}
          // A prompt, not a sample value, so an empty banner never looks filled in (diagonal-banner spec §1.10).
          text={previewOrPrompt(draft.diagonalText, "(Enter banner text...)")}
        />
      ) : draft.actionType === "corner-badge" ? (
        <div
          className="corner-badge-preview-frame"
          data-testid="preview-corner-badge"
          style={{
            display: "inline-block",
            backgroundColor: draft.badgeColor || ACTION_DEFAULTS['corner-badge'].color,
            color: draft.badgeTextColor || ACTION_DEFAULTS['corner-badge'].textColor,
            padding: "4px 10px",
            borderRadius: "4px",
            fontWeight: 700,
            fontSize: `${draft.badgeTextSize ?? ACTION_DEFAULTS['corner-badge'].textSize}px`,
            margin: "8px 0",
          }}
        >
          {/* A prompt, not a sample value, so an empty badge never looks filled in (corner-badges spec §1.6). */}
          <span>{previewOrPrompt(draft.badgeText, "(Enter badge text...)")}</span>
        </div>
      ) : (
        <>
          <div
            className={`action-preview-frame ${draft.outlinePulse ? "is-pulsing" : ""} ${
              previewFlashing ? "is-flashing" : ""
            }`}
            data-testid="preview-border"
            onAnimationEnd={(e) => {
              if (e.animationName.includes("flash")) {
                setPreviewFlashing(false);
              }
            }}
            style={
              {
                borderColor: draft.outlineColor || ACTION_DEFAULTS['page-border'].color,
                borderWidth: `${draft.outlineThickness || ACTION_DEFAULTS['page-border'].width}px`,
                borderStyle: draft.outlineStyle || ACTION_DEFAULTS['page-border'].style,
                opacity: (parseFloat(draft.outlineOpacity) || 100) / 100,
                "--preview-pulse-duration": `${parseFloat(draft.outlinePulseDuration) || ACTION_DEFAULTS['page-border'].pulseDuration}s`,
              } as React.CSSProperties
            }
          >
            <span className="preview-label" style={{ color: draft.outlineColor || ACTION_DEFAULTS['page-border'].color }}>
              Page Outline ({draft.outlineColor || ACTION_DEFAULTS['page-border'].color}, {draft.outlineThickness || ACTION_DEFAULTS['page-border'].width}px,{" "}
              {draft.outlineOpacity || 100}%
              {draft.outlinePulse ? `, pulse ${draft.outlinePulseDuration || ACTION_DEFAULTS['page-border'].pulseDuration}s` : ""}
              {draft.outlineFlash ? ", flash active" : ""})
            </span>
          </div>

          {draft.outlineFlash && (
            <div style={{ marginTop: "6px" }}>
              <button
                type="button"
                className="btn-tool"
                data-testid="btn-test-flash"
                onClick={triggerFlash}
              >
                ⚡ Test Flash
              </button>
            </div>
          )}
        </>
      )}
      <p className="stage-desc">{typeMeta.description}</p>

      {/* Condition Workbench: decide when this action shows */}
      <ConditionWorkbench
        predicate={draft.actionPredicate}
        isActive={draft.enabled !== false}
        declaredVariables={declaredVariables}
        tabContext={tabContext}
        onChange={(value) => {
          onDraftChange({ actionPredicate: value });
          onClearActionError();
          onClearFormError();
        }}
        onConditionErrorChange={(conditionError) => {
          onDraftChange({ conditionError });
        }}
      />

      {/* Action Form Save and Cancel Controls */}
      <div className="action-editor-actions-row">
        <button
          type="button"
          className="btn-primary-orange"
          data-testid="btn-save-action"
          onClick={onSave}
        >
          {editingIndex !== null ? "Save Action" : "Add Action"}
        </button>
        <button
          type="button"
          className="btn-tool"
          data-testid="btn-cancel-action"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </div>
  );
};
