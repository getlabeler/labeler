import { useState, useEffect, useCallback } from "react";
import { Header } from "./components/Header";
import type { ExtractionData } from "./components/molecules/ExtractionRow";
import { ExtractionsList } from "./components/organisms/ExtractionsList";
import { TargetStage } from "./components/organisms/TargetStage";
import { editorSourceOf } from "./components/molecules/extraction-source-types";
import { mergeStoredExtraction } from "./components/molecules/extraction-merge";
import { ManagementView } from "./components/organisms/ManagementView";
import { ActionsList } from "./components/organisms/ActionsList";
import { TransformationsList } from "./components/organisms/TransformationsList";
import { ActionEditor } from "./components/organisms/ActionEditor";
import {
  buildActionFromDraft,
  createActionDraft,
  draftFromAction,
  type ActionDraft,
  type ActionDraftType,
  withActiveState,
} from "./components/organisms/action-draft";
import { bareName, validateSteps } from "./components/molecules/transformation-editing";
import { validatePredicate } from "./engine/predicates";
import { previewTransformations } from "./engine/pipeline/preview";
import { PreviewControls, type PreviewSource } from "./components/molecules/PreviewControls";
import { CurrentTabView } from "./components/organisms/CurrentTabView";
import { useCurrentTabUrl } from "./hooks/useCurrentTabUrl";
import { moveItem, movedIndex } from "./components/organisms/reorderable-list-machine";
import { compilePattern, parseSlashPattern } from "./engine/regex";
import { triggerPattern } from "./components/organisms/trigger-pattern";
import {
  getConfigurations,
  addConfiguration,
  updateConfiguration,
  cloneConfiguration,
  deleteConfiguration,
  reorderConfigurations,
  orderByIds,
  onStorageChange,
} from "./services/storage";
import type { Configuration, Action, Trigger, Extraction, DomainSourceVariable, Transformation } from "./schema";
import { normaliseDomainSourceVariable } from "./schema";
import "./App.css";

/** A new configuration id. Outside the component, because ids are not render output. */
const newConfigurationId = () => `config-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

/** Builds the stored extractions from the editor rows. Shared by Save and the live preview. */
function buildExtractions(rows: ExtractionData[]): Extraction[] {
  return rows
    .filter((e) => Boolean(e.preserved) || Boolean(e.targetVariable && e.targetVariable.trim()))
    .map((e) => (e.preserved ? e.preserved : mergeStoredExtraction(e.stored, buildFormExtraction(e))));
}

/** The extraction that the form fields of one editable row describe (without stored-only fields). */
function buildFormExtraction(e: ExtractionData): Extraction {
  if (e.source === "domain" || e.type === "domain") {
    // Same normaliser and default as ExtractionRow, so the saved value matches the option the user sees.
    const srcVar: DomainSourceVariable =
      normaliseDomainSourceVariable(e.sourceVariable) ??
      normaliseDomainSourceVariable(e.subdomainLevel) ??
      "HOSTNAME";
    const res: {
      type: "domain";
      sourceVariable: DomainSourceVariable;
      targetVariable: string;
      defaultValue?: string;
      subdomainIndex?: number;
    } = {
      type: "domain",
      sourceVariable: srcVar,
      targetVariable: e.targetVariable.trim().replace(/^\$/, ""),
      defaultValue: e.defaultValue || undefined,
    };
    if (srcVar === "SUBDOMAIN_N") {
      res.subdomainIndex = e.subdomainIndex ?? 1;
    }
    return res;
  } else if (e.source === "path") {
    return {
      type: "path",
      targetVariable: e.targetVariable.trim().replace(/^\$/, ""),
      defaultValue: e.defaultValue || undefined,
    };
  } else if (e.source === "query") {
    return {
      type: "query_parameter",
      paramKey: e.queryKey || "param",
      targetVariable: e.targetVariable.trim().replace(/^\$/, ""),
      defaultValue: e.defaultValue || undefined,
    };
  } else {
    // Hash: the URL fragment, read as a URL component (specs/02-extract/url/spec.md).
    return {
      type: "url",
      key: "hash",
      targetVariable: e.targetVariable.trim().replace(/^\$/, ""),
      defaultValue: e.defaultValue || undefined,
    };
  }
}


/** How long a card stays highlighted after "Manage order". */
const HIGHLIGHT_MS = 2000;

export function App() {
  // The side panel always opens on the Current Tab View; the last view is not remembered.
  const [view, setView] = useState<"current-tab" | "manage" | "add">("current-tab");
  // The view that opened the Add/Edit form; Save and Cancel return to it.
  const [formReturnView, setFormReturnView] = useState<"current-tab" | "manage">("current-tab");
  const currentTabUrl = useCurrentTabUrl();
  const [configs, setConfigs] = useState<Configuration[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [domainInput, setDomainInput] = useState("");
  const [domainMatchType, setDomainMatchType] = useState<"exact" | "regex">("exact");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // A save-blocking problem that has no field of its own (steps, predicates of closed actions).
  const [formError, setFormError] = useState<string | null>(null);
  // Card to scroll to and highlight after "Manage order" on a shadowed item (cleared after a short time).
  // Each "Manage order" click is a new request object, so asking for the same card
  // again restarts the highlight timer even when the id is unchanged.
  const [highlight, setHighlight] = useState<{ id: string } | null>(null);

  // Stage 2 Extractions State
  const [extractionsList, setExtractionsList] = useState<ExtractionData[]>([]);

  // Stage 3 Transformations State
  const [transformationsList, setTransformationsList] = useState<Transformation[]>([]);
  const [previewSource, setPreviewSource] = useState<PreviewSource>("tab");
  const [previewSampleUrl, setPreviewSampleUrl] = useState<string>("");
  const extractionVariables = extractionsList
    .map((e) => bareName((e.targetVariable || "").trim()))
    .filter(Boolean);
  const transformationErrors = validateSteps(extractionVariables, transformationsList);
  // Variables a predicate may use: extraction targets and step outputs (predicates spec rule 7).
  const declaredVariableNames = [
    ...new Set([
      ...extractionVariables,
      ...transformationsList.map((s) => s.targetVariable || s.sourceVariable).filter(Boolean),
    ]),
  ];
  const declaredVariableSet = new Set(declaredVariableNames);
  // Live transformation debugger: the same step code as the pipeline, on a URL only.
  const preview = previewTransformations(
    buildExtractions(extractionsList),
    transformationsList,
    previewSource === "tab" ? currentTabUrl : previewSampleUrl
  );
  const previewTraces = preview.ok ? Object.fromEntries(preview.steps.map((t) => [t.id, t])) : {};

  // Stage 4 Actions Management State
  const [actionsList, setActionsList] = useState<Action[]>([]);
  const [editingActionIndex, setEditingActionIndex] = useState<number | null>(null);
  const [isActionEditorOpen, setIsActionEditorOpen] = useState<boolean>(false);
  const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(null);

  // Stage 4: the fields of the open action editor.
  const [actionDraft, setActionDraft] = useState<ActionDraft>(() => createActionDraft());
  const patchActionDraft = (patch: Partial<ActionDraft>) =>
    setActionDraft((prev) => ({ ...prev, ...patch }));

  const loadData = useCallback(async () => {
    const data = await getConfigurations();
    setConfigs(data);
  }, []);

  useEffect(() => {
    if (!highlight) return;
    const timer = setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlight]);

  useEffect(() => {
    void getConfigurations().then((data) => {
      setConfigs(data);
    });
    const unsubscribe = onStorageChange((updated) => {
      setConfigs(updated);
    });
    return () => unsubscribe();
  }, []);

  const resetActionEditor = (defaultType: ActionDraftType = "page_border") => {
    setActionDraft(createActionDraft(defaultType));
    setActionErrorMessage(null);
  };

  const populateActionEditor = (act: Action) => {
    setActionErrorMessage(null);
    setActionDraft(draftFromAction(act));
  };

  /** Builds the action in the open editor, with its predicate. Null when the form is invalid. */
  const buildActionFromForm = (): Action | null => {
    const problem = validatePredicate(actionDraft.actionPredicate, declaredVariableSet);
    if (problem) {
      setActionErrorMessage(problem.message);
      return null;
    }
    const result = buildActionFromDraft(actionDraft);
    if (!result.ok) {
      setActionErrorMessage(result.error);
      return null;
    }
    return result.action;
  };

  const handleAddActionClick = () => {
    setEditingActionIndex(null);
    resetActionEditor("page_border");
    setIsActionEditorOpen(true);
  };

  const handleEditAction = (index: number) => {
    setEditingActionIndex(index);
    if (actionsList[index]) {
      populateActionEditor(actionsList[index]);
    }
    setIsActionEditorOpen(true);
  };

  const handleDeleteAction = (index: number) => {
    setActionsList((prev) => prev.filter((_, i) => i !== index));
    if (editingActionIndex === index) {
      setIsActionEditorOpen(false);
      setEditingActionIndex(null);
    } else if (editingActionIndex !== null && editingActionIndex > index) {
      setEditingActionIndex(editingActionIndex - 1);
    }
  };

  // Clone and Disable/Enable change only the unsaved form; storage changes on Save Configuration.
  const handleCloneAction = (index: number) => {
    if (index < 0 || index >= actionsList.length) return;
    setActionsList((prev) =>
      prev[index] ? [...prev.slice(0, index + 1), { ...prev[index] }, ...prev.slice(index + 1)] : prev
    );
    // The copy goes in after the original, so an open editor below it moves down one place.
    if (editingActionIndex !== null && editingActionIndex > index) {
      setEditingActionIndex(editingActionIndex + 1);
    }
  };

  const handleToggleActionActive = (index: number) => {
    setActionsList((prev) =>
      prev.map((action, i) => (i === index ? withActiveState(action, action.isActive === false) : action))
    );
  };

  // A drop changes only the unsaved form; storage changes on Save Configuration.
  const handleReorderActions = (from: number, to: number) => {
    if (from === to) return;
    setActionsList((prev) => moveItem(prev, from, to));
    // Keep an open inline editor attached to the same action.
    setEditingActionIndex((prev) => (prev === null ? null : movedIndex(prev, from, to)));
  };

  const handleSaveAction = () => {
    const action = buildActionFromForm();
    if (!action) return;
    if (editingActionIndex !== null) {
      setActionsList((prev) => {
        const copy = [...prev];
        // The editor has no on/off field, so keep the action's current state.
        copy[editingActionIndex] = withActiveState(action, prev[editingActionIndex]?.isActive !== false);
        return copy;
      });
    } else {
      setActionsList((prev) => [...prev, action]);
    }
    setIsActionEditorOpen(false);
    setEditingActionIndex(null);
    setActionErrorMessage(null);
  };

  const handleCancelAction = () => {
    setIsActionEditorOpen(false);
    setEditingActionIndex(null);
    setActionErrorMessage(null);
  };

  const openForm = () => {
    if (view !== "add") setFormReturnView(view);
    setHighlight(null);
    setView("add");
  };

  const handleNewClick = () => {
    setEditingId(null);
    setNameInput("");
    setDomainInput("");
    setDomainMatchType("exact");
    if (typeof chrome !== "undefined" && chrome.tabs?.query) {
      chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
        if (tab?.url) {
          try {
            const u = new URL(tab.url);
            if (u.hostname && !u.protocol.startsWith("chrome")) {
              setDomainInput(u.hostname);
            }
          } catch {
            // Ignore
          }
        }
      });
    }
    setErrorMessage(null);
    setFormError(null);
    setActionsList([]);
    setExtractionsList([]);
    setTransformationsList([]);
    setEditingActionIndex(null);
    setIsActionEditorOpen(true);
    resetActionEditor("page_border");
    openForm();
  };

  const handleEdit = (id: string) => {
    const target = configs.find((c) => c.id === id);
    if (!target) return;
    setEditingId(id);
    setNameInput(target.name);
    const firstTrigger = target.triggers?.[0];
    setDomainInput(triggerPattern(firstTrigger));
    const mType =
      firstTrigger?.matchType === "regex" || firstTrigger?.type === "regex"
        ? "regex"
        : "exact";
    setDomainMatchType(mType);
    setErrorMessage(null);
    setFormError(null);
    const acts = target.actions || [];
    setActionsList([...acts]);
    if (acts.length === 1) {
      setEditingActionIndex(0);
      setIsActionEditorOpen(true);
      populateActionEditor(acts[0]);
    } else {
      setEditingActionIndex(null);
      setIsActionEditorOpen(false);
      resetActionEditor("page_border");
    }

    const loadedExtractions: ExtractionData[] = (target.extractions || []).map((e, i) => {
      // Keep extractions that this editor cannot edit unchanged (read-only rows).
      const source = editorSourceOf(e);
      if (!source) {
        return {
          id: e.id || `ext-${i}-${Date.now()}`,
          source: "domain",
          type: e.type,
          targetVariable: (e.targetVariable || e.variable || "").replace(/^\$/, ""),
          preserved: e,
        };
      }
      return {
        id: e.id || `ext-${i}-${Date.now()}`,
        source,
        type: e.type,
        sourceVariable: e.sourceVariable,
        subdomainLevel: e.sourceVariable || e.subdomainLevel,
        subdomainIndex: e.subdomainIndex,
        queryKey: source === "query" ? e.paramKey || e.key : undefined,
        targetVariable: e.targetVariable || e.variable || "",
        defaultValue: e.defaultValue,
        stored: e,
      };
    });
    setExtractionsList(loadedExtractions);
    setTransformationsList([...(target.transformations || [])]);

    openForm();
  };

  const handleAddExtraction = () => {
    const newExt: ExtractionData = {
      id: `ext-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      source: "domain",
      type: "domain",
      sourceVariable: "TLD",
      targetVariable: "SITE_TLD",
    };
    setExtractionsList((prev) => [...prev, newExt]);
  };

  const handleUpdateExtraction = (index: number, updated: ExtractionData) => {
    setExtractionsList((prev) => {
      const next = [...prev];
      next[index] = updated;
      return next;
    });
  };

  const handleRemoveExtraction = (index: number) => {
    setExtractionsList((prev) => prev.filter((_, i) => i !== index));
  };

  const handleClone = async (id: string) => {
    await cloneConfiguration(id);
    await loadData();
  };

  const handleToggleActive = async (id: string) => {
    const target = configs.find((c) => c.id === id);
    if (!target) return;
    const nextActive = target.isActive === false ? true : false;
    await updateConfiguration(id, { isActive: nextActive });
    await loadData();
  };

  // Delete removes at once; no confirmation dialog (configuration-management spec §1.4).
  const handleDelete = async (id: string) => {
    await deleteConfiguration(id);
    await loadData();
  };

  // A drop saves the new evaluation order at once, in one write to both keys (reordering spec §1.3).
  // The list shows the new order at once; chrome.storage.onChanged then confirms it.
  const handleReorderConfigurations = async (orderedIds: string[]) => {
    setConfigs((prev) => orderByIds(prev, orderedIds));
    try {
      await reorderConfigurations(orderedIds);
    } catch (err) {
      console.warn("[Labeler] Failed to save configuration order:", err);
      await loadData();
    }
  };

  const handleCancel = () => {
    setEditingId(null);
    setNameInput("");
    setDomainInput("");
    setDomainMatchType("exact");
    setErrorMessage(null);
    setFormError(null);
    setActionsList([]);
    setExtractionsList([]);
    setTransformationsList([]);
    setEditingActionIndex(null);
    setIsActionEditorOpen(false);
    resetActionEditor("page_border");
    setView(formReturnView);
  };


  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(null);

    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      setErrorMessage("Configuration name is required");
      return;
    }

    const trimmedDomain = domainInput.trim();
    if (!trimmedDomain) {
      setErrorMessage(
        domainMatchType === "regex"
          ? "Regular expression is required"
          : "Target domain is required"
      );
      return;
    }

    let cleanDomain = trimmedDomain;
    if (domainMatchType === "regex") {
      const slash = parseSlashPattern(cleanDomain);
      const compiled = slash
        ? compilePattern(slash.pattern, slash.flags)
        : compilePattern(cleanDomain);
      if (!compiled.ok) {
        setErrorMessage(`Invalid regular expression: ${compiled.reason}`);
        return;
      }
    } else {
      // Normalize domain: strip protocol, paths, and trailing slashes
      cleanDomain = trimmedDomain
        .toLowerCase()
        .replace(/^https?:\/\//i, "")
        .replace(/\/.*$/, "")
        .replace(/:\d+$/, "");
    }

    const stepErrors = validateSteps(extractionVariables, transformationsList);
    if (Object.keys(stepErrors).length > 0) {
      setFormError("Fix the transformation steps before you save.");
      return;
    }

    if (isActionEditorOpen) {
      const openProblem = validatePredicate(actionDraft.actionPredicate, declaredVariableSet);
      if (openProblem) {
        setFormError(`Action predicate: ${openProblem.message}`);
        return;
      }
    }
    for (let i = 0; i < actionsList.length; i++) {
      if (isActionEditorOpen && editingActionIndex === i) continue;
      const stored = actionsList[i].predicate;
      const problem = typeof stored === "string" ? validatePredicate(stored, declaredVariableSet) : null;
      if (problem) {
        setFormError(`Action #${i + 1} predicate: ${problem.message}`);
        return;
      }
    }

    const finalActions = [...actionsList];
    if (isActionEditorOpen) {
      const pendingAction = buildActionFromForm();
      if (pendingAction) {
        if (editingActionIndex !== null && editingActionIndex < finalActions.length) {
          finalActions[editingActionIndex] = withActiveState(
            pendingAction,
            finalActions[editingActionIndex].isActive !== false
          );
        } else {
          finalActions.push(pendingAction);
        }
      } else if (finalActions.length === 0) {
        return;
      }
    }

    const triggerItem: Trigger = {
      type: "domain",
      pattern: cleanDomain,
      matchType: domainMatchType,
    };

    const finalExtractions = buildExtractions(extractionsList);

    if (editingId) {
      const existing = configs.find((c) => c.id === editingId);
      if (existing) {
        await updateConfiguration(editingId, {
          name: trimmedName,
          triggers: [
            triggerItem,
            ...(existing.triggers?.slice(1) || []),
          ],
          extractions: finalExtractions,
          transformations: transformationsList,
          actions: finalActions,
        });
      }
    } else {
      const newConfig: Configuration = {
        id: newConfigurationId(),
        name: trimmedName,
        isActive: true,
        triggers: [triggerItem],
        extractions: finalExtractions,
        transformations: transformationsList,
        actions: finalActions,
      };
      await addConfiguration(newConfig);
    }

    setEditingId(null);
    setNameInput("");
    setDomainInput("");
    setDomainMatchType("exact");
    setErrorMessage(null);
    setFormError(null);
    setActionsList([]);
    setExtractionsList([]);
    setTransformationsList([]);
    setEditingActionIndex(null);
    setIsActionEditorOpen(false);
    resetActionEditor("page_border");
    await loadData();
    setView(formReturnView);
  };

  return (
    <div className="labeler-app-root">
      <Header
        activeView={view}
        onHomeClick={() => {
          setEditingId(null);
          setHighlight(null);
          setView("current-tab");
        }}
        onManageClick={() => {
          setEditingId(null);
          setHighlight(null);
          setView("manage");
        }}
        onAddClick={handleNewClick}
      />

      <main className="labeler-main-content">
        {view === "current-tab" && (
          <CurrentTabView
            configurations={configs}
            url={currentTabUrl}
            onOpenConfiguration={handleEdit}
            onManageOrder={(id) => {
              setEditingId(null);
              // The target card must be visible, so the Management View search is cleared.
              setSearchQuery("");
              setHighlight({ id });
              setView("manage");
            }}
            onAddConfiguration={handleNewClick}
          />
        )}

        {view === "manage" && (
          <ManagementView
            configurations={configs}
            url={currentTabUrl}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            highlightId={highlight?.id ?? null}
            onAddConfiguration={handleNewClick}
            onOpenConfiguration={handleEdit}
            onClone={handleClone}
            onDelete={handleDelete}
            onToggleActive={handleToggleActive}
            onReorder={handleReorderConfigurations}
          />
        )}

        {view === "add" && (
          <section className="view-add-wrap" data-testid="view-add-config">
            <h2 className="view-title">
              {editingId ? "Edit Configuration" : "Add New Configuration"}
            </h2>
            <p className="view-subtitle">
              {editingId
                ? "Change where this configuration applies and how it marks the page."
                : "Choose the sites to match, read values from the URL if needed, and pick how the page is marked."}
            </p>

            <form onSubmit={handleSave} className="config-form">
              {/* Field 1: Configuration Name */}
              <div className="form-field">
                <label htmlFor="config-name-input" className="form-label">
                  Configuration Name <span className="required-star">*</span>
                </label>
                <input
                  id="config-name-input"
                  type="text"
                  className={`form-text-input ${
                    errorMessage && !nameInput.trim() ? "input-invalid" : ""
                  }`}
                  placeholder="e.g. Production Console Guard"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  data-testid="input-config-name"
                />
                {errorMessage && !nameInput.trim() && (
                  <span
                    className="form-field-error"
                    data-testid="error-config-name"
                  >
                    Configuration name is required
                  </span>
                )}
              </div>

              {/* Pipeline Step 1: Target */}
              <TargetStage
                domain={domainInput}
                matchType={domainMatchType}
                showRequiredError={!!errorMessage}
                regexError={
                  errorMessage?.toLowerCase().includes("regular expression")
                    ? errorMessage
                    : undefined
                }
                onDomainChange={(value) => {
                  setDomainInput(value);
                  if (errorMessage) setErrorMessage(null);
                }}
                onMatchTypeChange={(value) => {
                  setDomainMatchType(value);
                  if (errorMessage) setErrorMessage(null);
                }}
              />

              {/* Pipeline Step 2: Extractions */}
              <ExtractionsList
                extractions={extractionsList}
                onAdd={handleAddExtraction}
                onChange={handleUpdateExtraction}
                onRemove={handleRemoveExtraction}
              />

              {/* Pipeline Step 3: Transformations */}
              <TransformationsList
                steps={transformationsList}
                extractionVariables={extractionVariables}
                errors={transformationErrors}
                previews={previewTraces}
                previewControls={
                  <PreviewControls
                    source={previewSource}
                    activeUrl={currentTabUrl}
                    sampleUrl={previewSampleUrl}
                    inputs={preview.ok ? preview.inputs : []}
                    error={preview.ok ? undefined : preview.error}
                    onSourceChange={setPreviewSource}
                    onSampleUrlChange={setPreviewSampleUrl}
                  />
                }
                onChange={setTransformationsList}
              />

              {/* Pipeline Step 4: Actions List */}
              <ActionsList
                actions={actionsList}
                editingIndex={isActionEditorOpen ? editingActionIndex : undefined}
                editorContent={
                  isActionEditorOpen ? (
                    <ActionEditor
                      draft={actionDraft}
                      editingIndex={editingActionIndex}
                      errorMessage={actionErrorMessage}
                      formErrorMessage={errorMessage}
                      predicateError={
                        validatePredicate(actionDraft.actionPredicate, declaredVariableSet)?.message
                      }
                      declaredVariables={declaredVariableNames}
                      onDraftChange={patchActionDraft}
                      onClearActionError={() => setActionErrorMessage(null)}
                      onClearFormError={(onlyIf) => {
                        if (onlyIf === undefined || errorMessage === onlyIf) setErrorMessage(null);
                      }}
                      onSave={handleSaveAction}
                      onCancel={handleCancelAction}
                    />
                  ) : undefined
                }
                onAddActionClick={handleAddActionClick}
                onEditAction={handleEditAction}
                onDeleteAction={handleDeleteAction}
                onCloneAction={handleCloneAction}
                onToggleActionActive={handleToggleActionActive}
                onReorderActions={handleReorderActions}
              />

              {formError && (
                <div className="form-error-msg" role="alert" data-testid="error-config-general">
                  {formError}
                </div>
              )}

              {/* Buttons */}
              <div className="form-actions-row">
                <button
                  type="submit"
                  className="btn-primary-orange"
                  data-testid="btn-save-config"
                >
                  {editingId ? "Update Configuration" : "Save Configuration"}
                </button>
                <button
                  type="button"
                  className="btn-tool"
                  onClick={handleCancel}
                  data-testid="btn-cancel"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

      </main>
    </div>
  );
}

export default App;
