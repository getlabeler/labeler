import { useState, useEffect, useCallback } from "react";
import { Header } from "./components/Header";
import { ExtractionRow, type ExtractionData, type ExtractionSource } from "./components/molecules/ExtractionRow";
import { mergeStoredExtraction } from "./components/molecules/extraction-merge";
import { ManagementView } from "./components/organisms/ManagementView";
import { ActionsList } from "./components/organisms/ActionsList";
import { TransformationsList } from "./components/organisms/TransformationsList";
import { bareName, validateSteps } from "./components/molecules/transformation-editing";
import { PredicateInput } from "./components/molecules/PredicateInput";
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
/** Extraction kinds (type or source) that the Stage 2 editor can edit. Others are kept read-only. */
const EDITABLE_EXTRACTION_KINDS = new Set(["", "domain", "path", "query", "query_parameter", "hash"]);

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
    return {
      type: e.source,
      source: e.source,
      targetVariable: e.targetVariable.trim().replace(/^\$/, ""),
      defaultValue: e.defaultValue || undefined,
    };
  }
}

function hexToRgb(hex: string): string {
  const cleanHex = hex.replace("#", "").trim();
  if (cleanHex.length === 3) {
    const r = parseInt(cleanHex[0] + cleanHex[0], 16);
    const g = parseInt(cleanHex[1] + cleanHex[1], 16);
    const b = parseInt(cleanHex[2] + cleanHex[2], 16);
    return `rgb(${r}, ${g}, ${b})`;
  }
  if (cleanHex.length === 6) {
    const r = parseInt(cleanHex.substring(0, 2), 16);
    const g = parseInt(cleanHex.substring(2, 4), 16);
    const b = parseInt(cleanHex.substring(4, 6), 16);
    return `rgb(${r}, ${g}, ${b})`;
  }
  return hex;
}

function colorToHex(color: string): string {
  const trimmed = color.trim().toLowerCase();
  const rgbMatch = trimmed.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (rgbMatch) {
    const r = Math.min(255, Math.max(0, parseInt(rgbMatch[1], 10))).toString(16).padStart(2, "0");
    const g = Math.min(255, Math.max(0, parseInt(rgbMatch[2], 10))).toString(16).padStart(2, "0");
    const b = Math.min(255, Math.max(0, parseInt(rgbMatch[3], 10))).toString(16).padStart(2, "0");
    return `#${r}${g}${b}`;
  }
  if (trimmed.startsWith("#")) {
    if (trimmed.length === 4) {
      return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
    }
    if (trimmed.length === 7) {
      return trimmed;
    }
  }
  if (trimmed === "red") return "#ff0000";
  if (trimmed === "blue") return "#0000ff";
  if (trimmed === "green") return "#008000";
  return "#ff0000";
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
  const [targetType, setTargetType] = useState<"domain">("domain");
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
  const [actionPredicate, setActionPredicate] = useState<string>("");

  // Stage 4 Action Configuration State
  const [actionType, setActionType] = useState<"page_border" | "banner" | "tab" | "tab_title" | "corner_badge">("page_border");
  const [outlineThickness, setOutlineThickness] = useState<string>("4");
  const [outlineColor, setOutlineColor] = useState<string>("rgb(255, 0, 0)");
  const [outlineColorPicker, setOutlineColorPicker] = useState<string>("#ff0000");
  const [outlineOpacity, setOutlineOpacity] = useState<string>("100");
  const [outlinePulse, setOutlinePulse] = useState<boolean>(false);
  const [outlinePulseDuration, setOutlinePulseDuration] = useState<string>("3");
  const [outlineFlash, setOutlineFlash] = useState<boolean>(false);
  const [previewFlashing, setPreviewFlashing] = useState<boolean>(false);

  // Banner Action Configuration State
  const [bannerPosition, setBannerPosition] = useState<"top" | "bottom">("top");
  const [bannerText, setBannerText] = useState<string>("");
  const [bannerHeight, setBannerHeight] = useState<string>("36");
  const [bannerColor, setBannerColor] = useState<string>("#dc2626");
  const [bannerColorPicker, setBannerColorPicker] = useState<string>("#dc2626");
  const [bannerOpacity, setBannerOpacity] = useState<string>("100");
  const [bannerTextColor, setBannerTextColor] = useState<string>("#ffffff");
  const [bannerTextColorPicker, setBannerTextColorPicker] = useState<string>("#ffffff");
  const [bannerFont, setBannerFont] = useState<string>("sans-serif");

  // Tab Action Configuration State
  const [tabText, setTabText] = useState<string>("");
  const [tabMode, setTabMode] = useState<"prefix" | "suffix" | "replace">("replace");
  const [tabColor, setTabColor] = useState<string>("#06b6d4");
  const [tabColorPicker, setTabColorPicker] = useState<string>("#06b6d4");
  const [groupTab, setGroupTab] = useState<boolean>(false);

  // Corner Badge Configuration State
  const [badgeCorner, setBadgeCorner] = useState<"top-right" | "top-left" | "bottom-right" | "bottom-left">("top-right");
  const [badgeText, setBadgeText] = useState<string>("");
  const [badgeColor, setBadgeColor] = useState<string>("#b71c1c");
  const [badgeColorPicker, setBadgeColorPicker] = useState<string>("#b71c1c");
  const [badgeTextColor, setBadgeTextColor] = useState<string>("#ffffff");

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

  const resetActionEditor = (
    defaultType: "page_border" | "banner" | "tab" | "tab_title" | "corner_badge" = "page_border"
  ) => {
    setActionType(defaultType);
    setOutlineThickness("4");
    setOutlineColor("rgb(255, 0, 0)");
    setOutlineColorPicker("#ff0000");
    setOutlineOpacity("100");
    setOutlinePulse(false);
    setOutlinePulseDuration("3");
    setOutlineFlash(false);
    setPreviewFlashing(false);
    setBannerPosition("top");
    setBannerText("");
    setBannerHeight("36");
    setBannerColor("#dc2626");
    setBannerColorPicker("#dc2626");
    setBannerOpacity("100");
    setBannerTextColor("#ffffff");
    setBannerTextColorPicker("#ffffff");
    setBannerFont("sans-serif");
    setTabText("");
    setTabMode("replace");
    setTabColor("#06b6d4");
    setTabColorPicker("#06b6d4");
    setGroupTab(false);
    setBadgeCorner("top-right");
    setBadgeText("");
    setBadgeColor("#b71c1c");
    setBadgeColorPicker("#b71c1c");
    setBadgeTextColor("#ffffff");
    setActionPredicate("");
    setActionErrorMessage(null);
  };

  const populateActionEditor = (act: Action) => {
    setActionErrorMessage(null);
    setActionPredicate(typeof act.predicate === "string" ? act.predicate : "");
    if (act.type === "banner") {
      setActionType("banner");
      setBannerPosition(act.position === "bottom" ? "bottom" : "top");
      setBannerText(act.content || act.text || "");
      setBannerHeight(act.height ? act.height.replace("px", "") : "36");
      const bgCol = act.color || "#dc2626";
      setBannerColor(bgCol);
      setBannerColorPicker(colorToHex(bgCol));
      setBannerOpacity(act.opacity !== undefined ? String(Math.round(act.opacity * 100)) : "100");
      const txtCol = act.textColor || "#ffffff";
      setBannerTextColor(txtCol);
      setBannerTextColorPicker(colorToHex(txtCol));
      setBannerFont(act.textFont || act.font || "sans-serif");
    } else if (act.type === "tab" || act.type === "tab_title") {
      setActionType(act.type === "tab" ? "tab" : "tab_title");
      setTabText(act.text || act.content || "");
      setTabMode((act.mode as "prefix" | "suffix" | "replace") || "replace");
      const tCol = act.color || "#06b6d4";
      setTabColor(tCol);
      setTabColorPicker(colorToHex(tCol));
      setGroupTab(Boolean(act.groupTab));
    } else if (act.type === "corner_badge" || act.type === "badge") {
      setActionType("corner_badge");
      setBadgeCorner((act.corner || act.position || "top-right") as any);
      setBadgeText(act.text || act.content || "");
      const bCol = act.color || "#b71c1c";
      setBadgeColor(bCol);
      setBadgeColorPicker(colorToHex(bCol));
      const btCol = act.textColor || "#ffffff";
      setBadgeTextColor(btCol);
    } else {
      setActionType("page_border");
      const thick = act.width ? act.width.replace("px", "") : "4";
      setOutlineThickness(thick);
      const col = act.color || "rgb(255, 0, 0)";
      setOutlineColor(col);
      setOutlineColorPicker(colorToHex(col));
      const opac = act.opacity !== undefined ? String(Math.round(act.opacity * 100)) : "100";
      setOutlineOpacity(opac);
      setOutlinePulse(Boolean(act.pulse));
      setOutlinePulseDuration(act.pulseDuration !== undefined ? String(act.pulseDuration) : "3");
      setOutlineFlash(Boolean(act.flash));
      setPreviewFlashing(false);
    }
  };

  /** Builds the action in the open editor, with its predicate. Null when the form is invalid. */
  const buildActionFromForm = (): Action | null => {
    const problem = validatePredicate(actionPredicate, declaredVariableSet);
    if (problem) {
      setActionErrorMessage(problem.message);
      return null;
    }
    const body = buildActionBody();
    if (!body) return null;
    const predicate = actionPredicate.trim();
    return predicate ? { ...body, predicate } : body;
  };

  const buildActionBody = (): Action | null => {
    if (actionType === "banner") {
      if (!bannerText.trim()) {
        setActionErrorMessage("Banner text is required");
        return null;
      }
      const opacityNum = Math.min(1, Math.max(0, (parseFloat(bannerOpacity) || 100) / 100));
      const heightVal = bannerHeight.trim() ? `${bannerHeight.trim().replace(/px$/, "")}px` : "36px";
      return {
        type: "banner",
        position: bannerPosition,
        text: bannerText.trim(),
        content: bannerText.trim(),
        height: heightVal,
        color: bannerColor.trim() || "#dc2626",
        opacity: opacityNum,
        textColor: bannerTextColor.trim() || "#ffffff",
        textFont: bannerFont || "sans-serif",
        font: bannerFont || "sans-serif",
      };
    } else if (actionType === "tab" || actionType === "tab_title") {
      if (!tabText.trim()) {
        setActionErrorMessage("Tab text is required");
        return null;
      }
      return {
        type: actionType === "tab" ? "tab" : "tab_title",
        text: tabText.trim(),
        content: tabText.trim(),
        mode: tabMode,
        color: tabColor.trim() || "#06b6d4",
        groupTab,
      };
    } else if (actionType === "corner_badge") {
      const textVal = badgeText.trim();
      return {
        type: "corner_badge",
        corner: badgeCorner,
        position: badgeCorner,
        text: textVal,
        content: textVal,
        color: badgeColor.trim() || "#b71c1c",
        textColor: badgeTextColor.trim() || "#ffffff",
      };
    } else {
      const opacityNum = Math.min(1, Math.max(0, (parseFloat(outlineOpacity) || 100) / 100));
      const thicknessVal = outlineThickness.trim()
        ? `${outlineThickness.trim().replace(/px$/, "")}px`
        : "4px";
      return {
        type: "page_border",
        color: outlineColor.trim() || "rgb(255, 0, 0)",
        width: thicknessVal,
        style: "solid",
        opacity: opacityNum,
        pulse: outlinePulse,
        pulseDuration: outlinePulse ? parseFloat(outlinePulseDuration) || 3 : undefined,
        flash: outlineFlash,
      };
    }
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
        copy[editingActionIndex] = action;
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
    setTargetType("domain");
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
    setTargetType((firstTrigger?.type as "domain") || "domain");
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
      const kind = String(e.type || e.source || "").toLowerCase();
      if (!EDITABLE_EXTRACTION_KINDS.has(kind)) {
        return {
          id: e.id || `ext-${i}-${Date.now()}`,
          source: "domain",
          type: e.type,
          targetVariable: (e.targetVariable || e.variable || "").replace(/^\$/, ""),
          preserved: e,
        };
      }
      const isDomain = e.type === "domain" || e.source === "domain";
      const source: ExtractionSource = isDomain
        ? "domain"
        : e.type === "path" || e.source === "path"
        ? "path"
        : e.type === "query" || e.type === "query_parameter" || e.source === "query"
        ? "query"
        : (e.source as ExtractionSource) || "domain";

      return {
        id: e.id || `ext-${i}-${Date.now()}`,
        source,
        type: e.type,
        sourceVariable: e.sourceVariable,
        subdomainLevel: e.sourceVariable || (e as any).subdomainLevel,
        subdomainIndex: e.subdomainIndex,
        queryKey: e.paramKey || e.key,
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
    setTargetType("domain");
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

  const handleColorPickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const hex = e.target.value;
    setOutlineColorPicker(hex);
    setOutlineColor(hexToRgb(hex));
  };

  const handleColorTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setOutlineColor(val);
    const hex = colorToHex(val);
    if (hex.startsWith("#") && hex.length === 7) {
      setOutlineColorPicker(hex);
    }
  };

  const handleBannerColorPickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const hex = e.target.value;
    setBannerColorPicker(hex);
    setBannerColor(hexToRgb(hex));
  };

  const handleBannerColorTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setBannerColor(val);
    const hex = colorToHex(val);
    if (hex.startsWith("#") && hex.length === 7) {
      setBannerColorPicker(hex);
    }
  };

  const handleBannerTextColorPickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const hex = e.target.value;
    setBannerTextColorPicker(hex);
    setBannerTextColor(hexToRgb(hex));
  };

  const handleBannerTextColorTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setBannerTextColor(val);
    const hex = colorToHex(val);
    if (hex.startsWith("#") && hex.length === 7) {
      setBannerTextColorPicker(hex);
    }
  };

  const handleTabColorPickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const hex = e.target.value;
    setTabColorPicker(hex);
    setTabColor(hexToRgb(hex));
  };

  const handleTabColorTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTabColor(val);
    const hex = colorToHex(val);
    if (hex.startsWith("#") && hex.length === 7) {
      setTabColorPicker(hex);
    }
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
      const openProblem = validatePredicate(actionPredicate, declaredVariableSet);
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
          finalActions[editingActionIndex] = pendingAction;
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
    setTargetType("domain");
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

  const renderActionEditor = () => (
    <div
                  className="pipeline-spec-box stage-action-box"
                  data-testid="section-action-summary"
                >
                  <div className="pipeline-spec-header">
                    <span className="stage-title">
                      {editingActionIndex !== null
                        ? `Edit Action #${editingActionIndex + 1}`
                        : "Configure New Action"}
                    </span>
                    <span
                      className={`stage-badge ${
                        actionType === "tab" || actionType === "tab_title"
                          ? "badge-cyan"
                          : actionType === "banner"
                          ? "badge-red"
                          : actionType === "corner_badge"
                          ? "badge-neutral"
                          : "badge-blue"
                      }`}
                    >
                      {actionType === "tab" || actionType === "tab_title"
                        ? "Browser Tab"
                        : actionType === "banner"
                        ? bannerPosition === "bottom"
                          ? "Bottom Banner"
                          : "Top Banner"
                        : actionType === "corner_badge"
                        ? "Corner Badge"
                        : "Page Outline"}
                    </span>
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
                      value={actionType}
                      onChange={(e) => {
                        const val = e.target.value as any;
                        setActionType(val);
                        if (actionErrorMessage) setActionErrorMessage(null);
                        if (errorMessage) setErrorMessage(null);
                      }}
                    >
                      <option value="page_border">Page Border</option>
                      <option value="banner">Banner</option>
                      <option value="tab_title">Tab Title</option>
                      <option value="tab">Tab</option>
                      <option value="corner_badge">Corner Badge</option>
                    </select>
                  </div>

                  {/* Predicate: run this action only when it is true */}
                  <PredicateInput
                    value={actionPredicate}
                    error={validatePredicate(actionPredicate, declaredVariableSet)?.message}
                    declaredVariables={declaredVariableNames}
                    onChange={(value) => {
                      setActionPredicate(value);
                      if (actionErrorMessage) setActionErrorMessage(null);
                      if (errorMessage) setErrorMessage(null);
                    }}
                  />

                  {/* Outline Configuration Options */}
                  {(actionType === "page_border" || actionType === "border" as any) && (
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
                            value={outlineThickness}
                            onChange={(e) => setOutlineThickness(e.target.value)}
                            data-testid="input-outline-thickness"
                            placeholder="4"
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
                            value={outlineColorPicker}
                            onChange={handleColorPickerChange}
                            data-testid="input-outline-color-picker"
                            title="Select RGB color from wheel"
                          />
                          <input
                            id="input-outline-color"
                            type="text"
                            className="form-text-input color-text-input"
                            value={outlineColor}
                            onChange={handleColorTextChange}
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
                            value={outlineOpacity}
                            onChange={(e) => setOutlineOpacity(e.target.value)}
                            data-testid="input-outline-opacity"
                            placeholder="100"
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
                            checked={outlinePulse}
                            onChange={(e) => setOutlinePulse(e.target.checked)}
                            data-testid="toggle-outline-pulse"
                          />
                          <span>Pulse outline</span>
                        </label>
                      </div>

                      {outlinePulse && (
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
                              value={outlinePulseDuration}
                              onChange={(e) => setOutlinePulseDuration(e.target.value)}
                              data-testid="input-outline-pulse-duration"
                              placeholder="3"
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
                            checked={outlineFlash}
                            onChange={(e) => {
                              setOutlineFlash(e.target.checked);
                              if (e.target.checked) {
                                setPreviewFlashing(false);
                                setTimeout(() => {
                                  setPreviewFlashing(true);
                                  setTimeout(() => setPreviewFlashing(false), 800);
                                }, 20);
                              }
                            }}
                            data-testid="toggle-outline-flash"
                          />
                          <span>Flash color change when tab becomes active</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Banner Configuration Options */}
                  {actionType === "banner" && (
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
                          value={bannerPosition}
                          onChange={(e) =>
                            setBannerPosition(e.target.value as "top" | "bottom")
                          }
                        >
                          <option value="top">Top of page</option>
                          <option value="bottom">Bottom of page</option>
                        </select>
                      </div>

                      {/* Banner Text (Required) */}
                      <div className="form-field">
                        <label htmlFor="input-banner-text" className="form-label">
                          Banner Text <span className="required-star">*</span>
                        </label>
                        <input
                          id="input-banner-text"
                          type="text"
                          className={`form-text-input ${
                            (actionErrorMessage === "Banner text is required" ||
                              (errorMessage && !bannerText.trim()))
                              ? "input-invalid"
                              : ""
                          }`}
                          placeholder="e.g. STAGING ENVIRONMENT"
                          value={bannerText}
                          onChange={(e) => {
                            setBannerText(e.target.value);
                            if (actionErrorMessage) setActionErrorMessage(null);
                            if (errorMessage) setErrorMessage(null);
                          }}
                          data-testid="input-banner-text"
                        />
                        {(actionErrorMessage === "Banner text is required" ||
                          (errorMessage && !bannerText.trim())) && (
                          <span className="form-field-error" data-testid="error-banner-text">
                            Banner text is required
                          </span>
                        )}
                      </div>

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
                            value={bannerHeight}
                            onChange={(e) => setBannerHeight(e.target.value)}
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
                            value={bannerColorPicker}
                            onChange={handleBannerColorPickerChange}
                            data-testid="input-banner-color-picker"
                            title="Pick background color"
                          />
                          <input
                            id="input-banner-color"
                            type="text"
                            className="form-text-input color-text-input"
                            value={bannerColor}
                            onChange={handleBannerColorTextChange}
                            data-testid="input-banner-color"
                            placeholder="#dc2626"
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
                            value={bannerOpacity}
                            onChange={(e) => setBannerOpacity(e.target.value)}
                            data-testid="input-banner-opacity"
                            placeholder="100"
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
                            value={bannerTextColorPicker}
                            onChange={handleBannerTextColorPickerChange}
                            data-testid="input-banner-text-color-picker"
                            title="Pick text color"
                          />
                          <input
                            id="input-banner-text-color"
                            type="text"
                            className="form-text-input color-text-input"
                            value={bannerTextColor}
                            onChange={handleBannerTextColorTextChange}
                            data-testid="input-banner-text-color"
                            placeholder="#ffffff"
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
                          value={bannerFont}
                          onChange={(e) => setBannerFont(e.target.value)}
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
                  {(actionType === "tab" || actionType === "tab_title") && (
                    <div className="action-config-options" data-testid="tab-options">
                      {/* Tab Text (Required) */}
                      <div className="form-field">
                        <label htmlFor="input-tab-text" className="form-label">
                          Tab Text / Name <span className="required-star">*</span>
                        </label>
                        <input
                          id="input-tab-text"
                          type="text"
                          className={`form-text-input ${
                            (actionErrorMessage === "Tab text is required" ||
                              errorMessage === "Tab text is required")
                              ? "input-invalid"
                              : ""
                          }`}
                          placeholder="e.g. [PROD] Acme Console"
                          value={tabText}
                          onChange={(e) => {
                            setTabText(e.target.value);
                            if (actionErrorMessage) setActionErrorMessage(null);
                            if (errorMessage === "Tab text is required") setErrorMessage(null);
                          }}
                          data-testid="input-tab-text"
                        />
                        {(actionErrorMessage === "Tab text is required" ||
                          errorMessage === "Tab text is required") && (
                          <span className="error-hint" data-testid="error-tab-text">
                            Tab text is required
                          </span>
                        )}
                      </div>

                      {/* Tab Title Mode */}
                      <div className="form-field">
                        <label htmlFor="select-tab-mode" className="form-label">
                          Title Modification Mode
                        </label>
                        <select
                          id="select-tab-mode"
                          className="form-select"
                          data-testid="select-tab-mode"
                          value={tabMode}
                          onChange={(e) =>
                            setTabMode(e.target.value as "prefix" | "suffix" | "replace")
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
                                border: (tabColorPicker || "").toLowerCase() === preset.hex.toLowerCase()
                                  ? "2px solid #ffffff"
                                  : "1px solid rgba(0,0,0,0.2)",
                                boxShadow: (tabColorPicker || "").toLowerCase() === preset.hex.toLowerCase()
                                  ? "0 0 0 2px #0891b2"
                                  : "none",
                                cursor: "pointer",
                                padding: 0,
                              }}
                              title={`Chrome ${preset.name}`}
                              onClick={() => {
                                setTabColor(preset.hex);
                                setTabColorPicker(preset.hex);
                              }}
                            />
                          ))}
                        </div>
                        <div className="color-picker-row">
                          <input
                            id="input-tab-color-picker"
                            type="color"
                            className="color-wheel-picker"
                            value={tabColorPicker}
                            onChange={handleTabColorPickerChange}
                            data-testid="input-tab-color-picker"
                            title="Select tab color from wheel"
                          />
                          <input
                            id="input-tab-color"
                            type="text"
                            className="form-text-input color-text-input"
                            value={tabColor}
                            onChange={handleTabColorTextChange}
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
                            checked={groupTab}
                            onChange={(e) => setGroupTab(e.target.checked)}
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
                          {groupTab
                            ? "Enabled: Creates a native colored Chrome Tab Group around matching tabs."
                            : "Disabled: Only updates the page title and paints the tab icon; leaves the tab ungrouped."}
                        </small>
                      </div>
                    </div>
                  )}

                  {/* Corner Badge Configuration Options */}
                  {actionType === "corner_badge" && (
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
                          value={badgeCorner}
                          onChange={(e) =>
                            setBadgeCorner(e.target.value as any)
                          }
                        >
                          <option value="top-right">Top Right</option>
                          <option value="top-left">Top Left</option>
                          <option value="bottom-right">Bottom Right</option>
                          <option value="bottom-left">Bottom Left</option>
                        </select>
                      </div>

                      {/* Badge Text */}
                      <div className="form-field">
                        <label htmlFor="input-badge-text" className="form-label">
                          Badge Text <span className="required-star">*</span>
                        </label>
                        <input
                          id="input-badge-text"
                          type="text"
                          className="form-text-input"
                          placeholder="e.g. LIVE DB"
                          value={badgeText}
                          onChange={(e) => {
                            setBadgeText(e.target.value);
                            if (actionErrorMessage) setActionErrorMessage(null);
                          }}
                          data-testid="input-banner-text"
                        />
                      </div>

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
                            value={badgeColorPicker}
                            onChange={(e) => {
                              setBadgeColorPicker(e.target.value);
                              setBadgeColor(e.target.value);
                            }}
                            data-testid="input-banner-color-picker"
                          />
                          <input
                            id="input-badge-color"
                            type="text"
                            className="form-text-input color-text-input"
                            value={badgeColor}
                            onChange={(e) => {
                              const val = e.target.value;
                              setBadgeColor(val);
                              const hex = colorToHex(val);
                              if (hex.startsWith("#") && hex.length === 7) {
                                setBadgeColorPicker(hex);
                              }
                            }}
                            data-testid="input-banner-color"
                            placeholder="#b71c1c"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Action Preview */}
                  {actionType === "tab" || actionType === "tab_title" ? (
                    <div className="tab-preview-frame" data-testid="preview-tab">
                      {groupTab && (
                        <div
                          className="simulated-tab-group-pill"
                          data-testid="preview-tab-group-pill"
                          style={{
                            backgroundColor: tabColor || "#06b6d4",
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
                          {tabText || "Group"}
                        </div>
                      )}
                      <div
                        className="simulated-browser-tab"
                        style={{ borderTopColor: tabColor || "#06b6d4" }}
                      >
                        <span
                          className="tab-color-dot"
                          data-testid="preview-tab-color-dot"
                          style={{ backgroundColor: tabColor || "#06b6d4" }}
                        />
                        <span className="preview-tab-title" data-testid="preview-tab-title">
                          {tabMode === "prefix"
                            ? `${tabText || "[ENV] "}Acme Console`
                            : tabMode === "suffix"
                            ? `Acme Console ${tabText || "[ENV]"}`
                            : tabText || "(Enter tab name...)"}
                        </span>
                      </div>
                    </div>
                  ) : actionType === "banner" ? (
                    <div
                      className="banner-preview-frame"
                      data-testid="preview-banner"
                      style={{
                        backgroundColor: bannerColor || "#dc2626",
                        color: bannerTextColor || "#ffffff",
                        fontFamily: bannerFont || "sans-serif",
                        opacity: (parseFloat(bannerOpacity) || 100) / 100,
                        minHeight: `${bannerHeight || 36}px`,
                        height: `${bannerHeight || 36}px`,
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
                      <span>{bannerText || "(Enter banner text...)"}</span>
                    </div>
                  ) : actionType === "corner_badge" ? (
                    <div
                      className="corner-badge-preview-frame"
                      data-testid="preview-corner-badge"
                      style={{
                        display: "inline-block",
                        backgroundColor: badgeColor || "#b71c1c",
                        color: badgeTextColor || "#ffffff",
                        padding: "4px 10px",
                        borderRadius: "4px",
                        fontWeight: 700,
                        fontSize: "12px",
                        margin: "8px 0",
                      }}
                    >
                      <span>{badgeText || "LIVE DB"}</span>
                    </div>
                  ) : (
                    <>
                      <div
                        className={`action-preview-frame ${outlinePulse ? "is-pulsing" : ""} ${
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
                            borderColor: outlineColor || "#ff0000",
                            borderWidth: `${outlineThickness || 4}px`,
                            borderStyle: "solid",
                            opacity: (parseFloat(outlineOpacity) || 100) / 100,
                            "--preview-pulse-duration": `${parseFloat(outlinePulseDuration) || 3}s`,
                          } as React.CSSProperties
                        }
                      >
                        <span className="preview-label" style={{ color: outlineColor || "#ff0000" }}>
                          Page Outline ({outlineColor || "rgb(255, 0, 0)"}, {outlineThickness || 4}px,{" "}
                          {outlineOpacity || 100}%
                          {outlinePulse ? `, pulse ${outlinePulseDuration || 3}s` : ""}
                          {outlineFlash ? ", flash active" : ""})
                        </span>
                      </div>

                      {outlineFlash && (
                        <div style={{ marginTop: "6px" }}>
                          <button
                            type="button"
                            className="btn-tool"
                            data-testid="btn-test-flash"
                            onClick={() => {
                              setPreviewFlashing(false);
                              setTimeout(() => {
                                setPreviewFlashing(true);
                                setTimeout(() => setPreviewFlashing(false), 800);
                              }, 20);
                            }}
                          >
                            ⚡ Test Flash
                          </button>
                        </div>
                      )}
                    </>
                  )}
                  <p className="stage-desc">
                    {actionType === "tab" || actionType === "tab_title"
                      ? "Customizes the browser tab name and favicon indicator color when this configuration matches."
                      : actionType === "banner"
                      ? `Renders a ${bannerPosition} banner across the viewport displaying the specified label.`
                      : actionType === "corner_badge"
                      ? "Renders a compact badge pinned to the selected corner of the viewport."
                      : "Renders a continuous perimeter border around the entire viewport without blocking mouse clicks or interactions."}
                  </p>

                  {/* Action Form Save and Cancel Controls */}
                  <div className="action-editor-actions-row">
                    <button
                      type="button"
                      className="btn-primary-orange"
                      data-testid="btn-save-action"
                      onClick={handleSaveAction}
                    >
                      {editingActionIndex !== null ? "Save Action" : "Add Action"}
                    </button>
                    <button
                      type="button"
                      className="btn-tool"
                      data-testid="btn-cancel-action"
                      onClick={handleCancelAction}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
  );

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
                ? "Update your configuration details and targeting rules."
                : "Minimum Viable Delivery: 1 exact domain trigger, 0 extractions, 0 transformations, and 1 unconditional red page outline action."}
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
              <div
                className="pipeline-spec-box stage-target-box"
                data-testid="section-target-summary"
              >
                <div className="pipeline-spec-header">
                  <span className="stage-title">Stage 1: Target</span>
                  <span className="stage-badge badge-blue">
                    {targetType === "domain"
                      ? domainMatchType === "regex"
                        ? "Domain (Regex)"
                        : "Domain (Exact)"
                      : "Domain"}
                  </span>
                </div>

                {/* Target Type Dropdown */}
                <div className="form-field" style={{ marginTop: "8px" }}>
                  <label htmlFor="select-target-type" className="form-label">
                    Target Type
                  </label>
                  <select
                    id="select-target-type"
                    className="form-select"
                    data-testid="select-target-type"
                    value={targetType}
                    onChange={(e) => setTargetType(e.target.value as "domain")}
                  >
                    <option value="domain">Domain</option>
                  </select>
                </div>

                {/* Match Type Dropdown (when domain is selected) */}
                {targetType === "domain" && (
                  <div className="form-field">
                    <label htmlFor="select-match-type" className="form-label">
                      Match Type
                    </label>
                    <select
                      id="select-match-type"
                      className="form-select"
                      data-testid="select-match-type"
                      value={domainMatchType}
                      onChange={(e) => {
                        setDomainMatchType(e.target.value as "exact" | "regex");
                        if (errorMessage) setErrorMessage(null);
                      }}
                    >
                      <option value="exact">Exact Match</option>
                      <option value="regex">Regular Expression</option>
                    </select>
                  </div>
                )}

                {/* Target Domain Input */}
                <div className="form-field">
                  <label htmlFor="config-domain-input" className="form-label">
                    {domainMatchType === "regex"
                      ? "Target Domain (Regular Expression)"
                      : "Target Domain (Exact Match)"}{" "}
                    <span className="required-star">*</span>
                  </label>
                  <input
                    id="config-domain-input"
                    type="text"
                    className={`form-text-input ${
                      errorMessage &&
                      (!domainInput.trim() ||
                        errorMessage.toLowerCase().includes("regular expression"))
                        ? "input-invalid"
                        : ""
                    }`}
                    placeholder={
                      domainMatchType === "regex"
                        ? "e.g. ^.*\\.labeler\\.test$ or .*\\.internal\\.net"
                        : "e.g. app.labeler.test"
                    }
                    value={domainInput}
                    onChange={(e) => {
                      setDomainInput(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    data-testid="input-config-domain"
                  />
                  {errorMessage && !domainInput.trim() && (
                    <span
                      className="form-field-error"
                      data-testid="error-config-domain"
                    >
                      {domainMatchType === "regex"
                        ? "Regular expression is required"
                        : "Target domain is required"}
                    </span>
                  )}
                  {errorMessage &&
                    domainInput.trim() &&
                    errorMessage.toLowerCase().includes("regular expression") && (
                      <span
                        className="form-field-error"
                        data-testid="error-config-domain-regex"
                      >
                        {errorMessage}
                      </span>
                    )}
                  <small className="field-hint">
                    {domainMatchType === "regex"
                      ? "Evaluates a regular expression against the page domain/hostname."
                      : "Matches exact hostname. Protocols (http://, https://) and paths are stripped automatically."}
                  </small>
                </div>
              </div>

              {/* Pipeline Step 2: Extractions */}
              <div
                className="pipeline-spec-box"
                data-testid="section-extractions-summary"
              >
                <div
                  className="pipeline-spec-header"
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <span className="stage-title">Stage 2: Extractions</span>
                    <span
                      className="stage-badge badge-neutral"
                      style={{ marginLeft: "8px" }}
                    >
                      {extractionsList.length === 0
                        ? "0 Configured"
                        : `${extractionsList.length} Configured`}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-tool"
                    style={{ fontSize: "11px", padding: "2px 8px" }}
                    onClick={handleAddExtraction}
                    data-testid="btn-add-extraction"
                  >
                    + Add Extraction
                  </button>
                </div>

                {extractionsList.length === 0 ? (
                  <p className="stage-desc" style={{ marginTop: "6px" }}>
                    No variables extracted from domain, path, or query parameters.
                  </p>
                ) : (
                  <div
                    className="extractions-list-container"
                    style={{ marginTop: "10px" }}
                  >
                    {extractionsList.map((ext, idx) => (
                      <ExtractionRow
                        key={ext.id || `ext-${idx}`}
                        index={idx}
                        data={ext}
                        onChange={(updated) =>
                          handleUpdateExtraction(idx, updated)
                        }
                        onRemove={() => handleRemoveExtraction(idx)}
                      />
                    ))}
                  </div>
                )}
              </div>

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
                editorContent={isActionEditorOpen ? renderActionEditor() : undefined}
                onAddActionClick={handleAddActionClick}
                onEditAction={handleEditAction}
                onDeleteAction={handleDeleteAction}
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
