import React, { useMemo, useReducer, useState } from "react";
import { currentStepInputs } from "../../engine/tab-context";
import type { Configuration, Transformation, Trigger } from "../../schema";
import type { ExtractionData } from "../molecules/ExtractionRow";
import { PreviewControls, type PreviewSource } from "../molecules/PreviewControls";
import { validateSteps } from "../molecules/transformation-editing";
import { validatePredicate } from "../../engine/predicates";
import { previewTransformations } from "../../engine/pipeline/preview";
import { useTabContext } from "../../hooks/useTabContext";
import { TargetStage } from "./TargetStage";
import { ExtractionsList } from "./ExtractionsList";
import { TransformationsList } from "./TransformationsList";
import { ActionsList } from "./ActionsList";
import { ActionEditor } from "./ActionEditor";
import { buildActionFromDraft, type BuildActionResult } from "./action-draft";
import {
  actionListEditorReducer,
  actionListStateFor,
  newActionListState,
  placeAction,
} from "./action-list-editor";
import {
  buildExtractions,
  buildFormTrigger,
  checkNameAndTarget,
  configurationUpdate,
  declaredVariableNames,
  extractionRowErrors,
  extractionVariableNames,
  formatValidationIssue,
  newConfiguration,
  newExtractionRow,
  rowsFromExtractions,
  storedPredicateProblem,
  targetFieldsOf,
  validateEditorConfiguration,
  type ConfigurationFormResult,
  type FormFieldError,
  type TargetMatchType,
} from "./configuration-form";

export interface ConfigurationFormViewProps {
  /** The configuration to edit, or null for a new configuration. Read once, when the form mounts. */
  configuration: Configuration | null;
  /** The target field of a new configuration (usually the current tab's host name). */
  initialDomain?: string;
  /** The URL of the current tab, for the transformation preview. */
  currentTabUrl: string | null;
  /** The preview source and sample URL. The parent keeps them, so they stay when the form closes. */
  previewSource: PreviewSource;
  previewSampleUrl: string;
  onPreviewSourceChange: (source: PreviewSource) => void;
  onPreviewSampleUrlChange: (url: string) => void;
  /** Called with the checked form when the user saves. */
  onSave: (result: ConfigurationFormResult) => void | Promise<void>;
  onCancel: () => void;
}

/**
 * The Add/Edit Configuration form (`view-add-config`): name, target, extractions,
 * transformations and actions. It keeps the unsaved form; the parent writes storage in `onSave`.
 */
export const ConfigurationFormView: React.FC<ConfigurationFormViewProps> = ({
  configuration,
  initialDomain = "",
  currentTabUrl,
  previewSource,
  previewSampleUrl,
  onPreviewSourceChange,
  onPreviewSampleUrlChange,
  onSave,
  onCancel,
}) => {
  const isEdit = configuration !== null;
  const initialTarget = configuration ? targetFieldsOf(configuration) : { domain: initialDomain, matchType: "exact" as const };

  const [name, setName] = useState(configuration?.name ?? "");
  const [domain, setDomain] = useState(initialTarget.domain);
  const [matchType, setMatchType] = useState<TargetMatchType>(initialTarget.matchType);
  const [fieldError, setFieldError] = useState<FormFieldError | null>(null);
  // A save-blocking problem that has no field of its own (steps, predicates of closed actions).
  const [formError, setFormError] = useState<string | null>(null);
  const [extractions, setExtractions] = useState<ExtractionData[]>(() =>
    rowsFromExtractions(configuration?.extractions || [])
  );
  const [transformations, setTransformations] = useState<Transformation[]>(() => [
    ...(configuration?.transformations || []),
  ]);
  const [actionEditor, dispatch] = useReducer(
    actionListEditorReducer,
    configuration,
    (c) => (c ? actionListStateFor(c.actions || []) : newActionListState())
  );

  // Row errors show after the first Save attempt, then follow the fields as the user types.
  const [showExtractionErrors, setShowExtractionErrors] = useState(false);
  const rowErrors = extractionRowErrors(extractions);
  const extractionVariables = extractionVariableNames(extractions);
  const transformationErrors = validateSteps(extractionVariables, transformations);
  const declaredNames = declaredVariableNames(extractionVariables, transformations);
  const declaredSet = new Set(declaredNames);
  const draftPredicateProblem = validatePredicate(actionEditor.draft.actionPredicate, declaredSet);

  // Live transformation debugger: the same step code as the pipeline, on a URL only.
  const previewUrl = previewSource === "tab" ? currentTabUrl : previewSampleUrl;
  const builtExtractions = useMemo(() => buildExtractions(extractions), [extractions]);

  const draftTriggers = useMemo<Trigger[]>(() => {
    const trimmed = domain.trim();
    if (trimmed) {
      return [buildFormTrigger(trimmed, matchType, configuration?.triggers[0])];
    }
    return configuration?.triggers ?? [];
  }, [domain, matchType, configuration]);

  // Surface non-blocking Layer 2 warnings cleanly without blocking Save.
  const nonBlockingWarnings = useMemo(() => {
    if (draftTriggers.length === 0) return [];
    const candidate: Configuration = {
      id: configuration?.id ?? "draft",
      name: name.trim() || "draft",
      triggers: [draftTriggers[0], ...(configuration?.triggers.slice(1) ?? [])],
      extractions: builtExtractions,
      transformations,
      actions: actionEditor.actions,
    };
    return validateEditorConfiguration(candidate).warnings;
  }, [configuration, name, draftTriggers, builtExtractions, transformations, actionEditor.actions]);

  const tabContext = useTabContext({
    triggers: draftTriggers,
    extractions: builtExtractions,
    transformations,
  });

  // Step inputs on the active tab that still apply to the draft, for "Add current value"
  // (tab-context spec rule 11). Index-aligned with the steps.
  const currentInputs = useMemo(
    () =>
      currentStepInputs(
        { triggers: draftTriggers, extractions: builtExtractions, transformations },
        tabContext.snapshot,
        tabContext.tabUrl
      ),
    [draftTriggers, builtExtractions, transformations, tabContext.snapshot, tabContext.tabUrl]
  );

  const preview = useMemo(
    () => previewTransformations(builtExtractions, transformations, previewUrl),
    [builtExtractions, transformations, previewUrl]
  );
  const previewTraces = preview.ok ? Object.fromEntries(preview.steps.map((t) => [t.id, t])) : {};

  const clearFieldError = () => {
    if (fieldError) setFieldError(null);
  };

  /** Builds the action in the open editor. When the draft is invalid, the editor shows the error. */
  const buildEditorAction = (): BuildActionResult => {
    if (actionEditor.draft.conditionError) {
      dispatch({ type: "set-error", error: actionEditor.draft.conditionError });
      return { ok: false, error: actionEditor.draft.conditionError };
    }
    const result: BuildActionResult = draftPredicateProblem
      ? { ok: false, error: draftPredicateProblem.message }
      : buildActionFromDraft(actionEditor.draft);
    if (!result.ok) dispatch({ type: "set-error", error: result.error });
    return result;
  };

  const handleSaveAction = () => {
    const result = buildEditorAction();
    if (result.ok) dispatch({ type: "commit", action: result.action });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const checked = checkNameAndTarget(name, domain, matchType, configuration?.triggers[0]);
    if (!checked.ok) {
      setFieldError(checked.error);
      return;
    }

    if (Object.keys(rowErrors).length > 0) {
      setShowExtractionErrors(true);
      return;
    }

    if (Object.keys(transformationErrors).length > 0) {
      setFormError("Fix the transformation steps before you save.");
      return;
    }

    const { actions, editingIndex, isEditorOpen } = actionEditor;
    if (isEditorOpen && (draftPredicateProblem || actionEditor.draft.conditionError)) {
      setFormError(`Action predicate: ${draftPredicateProblem?.message ?? actionEditor.draft.conditionError}`);
      return;
    }
    const storedProblem = storedPredicateProblem(actions, declaredSet, isEditorOpen ? editingIndex : null);
    if (storedProblem) {
      setFormError(storedProblem);
      return;
    }

    let finalActions = actions;
    if (isEditorOpen) {
      // An invalid action in the open editor blocks Save; it is never dropped (multiple-actions spec §3).
      const pending = buildEditorAction();
      if (!pending.ok) {
        setFormError(`Fix the open action before you save: ${pending.error}`);
        return;
      }
      finalActions = placeAction(actions, editingIndex, pending.action);
    }

    const trigger = buildFormTrigger(checked.value.pattern, matchType, configuration?.triggers[0]);
    const finalExtractions = buildExtractions(extractions);
    const formResult: ConfigurationFormResult = {
      name: checked.value.name,
      trigger,
      extractions: finalExtractions,
      transformations,
      actions: finalActions,
    };

    // Layer 2 semantic validation (blocks on errors AND predicate warnings; allows other warnings).
    const candidate: Configuration = configuration
      ? { ...configuration, ...configurationUpdate(configuration, formResult) }
      : newConfiguration(formResult, "draft");
    const validation = validateEditorConfiguration(candidate);
    if (!validation.ok) {
      setFormError(formatValidationIssue(validation.blocking[0]));
      return;
    }

    try {
      await onSave(formResult);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      setFormError(`Could not save configuration: ${reason}`);
    }
  };

  const nameInvalid = fieldError !== null && !name.trim();

  return (
    <section className="view-add-wrap" data-testid="view-add-config">
      <h2 className="view-title">{isEdit ? "Edit Configuration" : "Add New Configuration"}</h2>
      <p className="view-subtitle">
        {isEdit
          ? "Change where this configuration applies and how it marks the page."
          : "Choose the sites to match, read values from the URL if needed, and pick how the page is marked."}
      </p>

      <form onSubmit={handleSubmit} className="config-form">
        <div className="form-field">
          <label htmlFor="config-name-input" className="form-label">
            Configuration Name <span className="required-star">*</span>
          </label>
          <input
            id="config-name-input"
            type="text"
            className={`form-text-input ${nameInvalid ? "input-invalid" : ""}`}
            placeholder="e.g. Production Console Guard"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clearFieldError();
            }}
            data-testid="input-config-name"
          />
          {nameInvalid && (
            <span className="form-field-error" data-testid="error-config-name">
              Configuration name is required
            </span>
          )}
        </div>

        {/* Pipeline Step 1: Target */}
        <TargetStage
          domain={domain}
          matchType={matchType}
          showRequiredError={fieldError !== null}
          targetError={fieldError?.field === "target" ? fieldError.message : undefined}
          regexError={fieldError?.field === "regex" ? fieldError.message : undefined}
          onDomainChange={(value) => {
            setDomain(value);
            clearFieldError();
          }}
          onMatchTypeChange={(value) => {
            setMatchType(value);
            clearFieldError();
          }}
        />

        {/* Pipeline Step 2: Extractions */}
        <ExtractionsList
          extractions={extractions}
          onAdd={() => setExtractions((prev) => [...prev, newExtractionRow()])}
          onChange={(index, updated) =>
            setExtractions((prev) => prev.map((row, i) => (i === index ? updated : row)))
          }
          onRemove={(index) => setExtractions((prev) => prev.filter((_, i) => i !== index))}
          errors={showExtractionErrors ? rowErrors : undefined}
        />

        {/* Pipeline Step 3: Transformations */}
        <TransformationsList
          steps={transformations}
          extractionVariables={extractionVariables}
          errors={transformationErrors}
          previews={previewTraces}
          currentInputs={currentInputs}
          previewControls={
            <PreviewControls
              source={previewSource}
              activeUrl={currentTabUrl}
              sampleUrl={previewSampleUrl}
              inputs={preview.ok ? preview.inputs : []}
              error={preview.ok ? undefined : preview.error}
              onSourceChange={onPreviewSourceChange}
              onSampleUrlChange={onPreviewSampleUrlChange}
            />
          }
          onChange={setTransformations}
        />

        {/* Pipeline Step 4: Actions */}
        <ActionsList
          actions={actionEditor.actions}
          editingIndex={actionEditor.isEditorOpen ? actionEditor.editingIndex : undefined}
          declaredVariables={declaredSet}
          tabContext={tabContext}
          config={{ extractions: builtExtractions, transformations, name }}
          editorContent={
            actionEditor.isEditorOpen ? (
              <ActionEditor
                draft={actionEditor.draft}
                editingIndex={actionEditor.editingIndex}
                errorMessage={actionEditor.error}
                formErrorMessage={fieldError?.message ?? null}
                predicateError={draftPredicateProblem?.message}
                declaredVariables={declaredNames}
                tabContext={tabContext}
                onDraftChange={(patch) => dispatch({ type: "patch-draft", patch })}
                onClearActionError={() => dispatch({ type: "set-error", error: null })}
                onClearFormError={(onlyIf) => {
                  if (onlyIf === undefined || fieldError?.message === onlyIf) setFieldError(null);
                }}
                onSave={handleSaveAction}
                onCancel={() => dispatch({ type: "cancel" })}
              />
            ) : undefined
          }
          onAddActionClick={() => dispatch({ type: "add" })}
          onEditAction={(index) => dispatch({ type: "edit", index })}
          onDeleteAction={(index) => dispatch({ type: "delete", index })}
          onCloneAction={(index) => dispatch({ type: "clone", index })}
          onToggleActionActive={(index) => dispatch({ type: "toggle-active", index })}
          onReorderActions={(from, to) => dispatch({ type: "reorder", from, to })}
        />

        {nonBlockingWarnings.length > 0 && (
          <div className="io-note" role="status" data-testid="warning-config-general">
            {nonBlockingWarnings.map((w, idx) => (
              <div key={idx}>{formatValidationIssue(w)}</div>
            ))}
          </div>
        )}

        {formError && (
          <div className="form-error-msg" role="alert" data-testid="error-config-general">
            {formError}
          </div>
        )}

        <div className="form-actions-row">
          <button type="submit" className="btn-primary-orange" data-testid="btn-save-config">
            {isEdit ? "Update Configuration" : "Save Configuration"}
          </button>
          <button type="button" className="btn-tool" onClick={onCancel} data-testid="btn-cancel">
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
};
