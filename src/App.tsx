import { useState, useEffect, useCallback } from "react";
import { Header } from "./components/Header";
import { SearchInput } from "./components/molecules/SearchInput";
import { ConfigurationCard, type ActionSummary } from "./components/organisms/ConfigurationCard";
import {
  getConfigurations,
  addConfiguration,
  updateConfiguration,
  cloneConfiguration,
  deleteConfiguration,
  onStorageChange,
} from "./services/storage";
import type { Configuration, Action, Trigger } from "./schema";
import "./App.css";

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

export function App() {
  const [view, setView] = useState<"manage" | "add">("manage");
  const [configs, setConfigs] = useState<Configuration[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [domainInput, setDomainInput] = useState("");
  const [targetType, setTargetType] = useState<"domain">("domain");
  const [domainMatchType, setDomainMatchType] = useState<"exact" | "regex">("exact");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Stage 4 Action Configuration State
  const [actionType, setActionType] = useState<"page_border">("page_border");
  const [outlineThickness, setOutlineThickness] = useState<string>("4");
  const [outlineColor, setOutlineColor] = useState<string>("rgb(255, 0, 0)");
  const [outlineColorPicker, setOutlineColorPicker] = useState<string>("#ff0000");
  const [outlineOpacity, setOutlineOpacity] = useState<string>("100");
  const [outlinePulse, setOutlinePulse] = useState<boolean>(false);
  const [outlinePulseDuration, setOutlinePulseDuration] = useState<string>("3");
  const [outlineFlash, setOutlineFlash] = useState<boolean>(false);
  const [previewFlashing, setPreviewFlashing] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    const data = await getConfigurations();
    setConfigs(data);
  }, []);

  useEffect(() => {
    void getConfigurations().then((data) => {
      setConfigs(data);
    });
    const unsubscribe = onStorageChange((updated) => {
      setConfigs(updated);
    });
    return () => unsubscribe();
  }, []);

  const handleNewClick = () => {
    setEditingId(null);
    setNameInput("");
    setDomainInput("");
    setTargetType("domain");
    setDomainMatchType("exact");
    setErrorMessage(null);
    setActionType("page_border");
    setOutlineThickness("4");
    setOutlineColor("rgb(255, 0, 0)");
    setOutlineColorPicker("#ff0000");
    setOutlineOpacity("100");
    setOutlinePulse(false);
    setOutlinePulseDuration("3");
    setOutlineFlash(false);
    setPreviewFlashing(false);
    setView("add");
  };

  const handleEdit = (id: string) => {
    const target = configs.find((c) => c.id === id);
    if (!target) return;
    setEditingId(id);
    setNameInput(target.name);
    const firstTrigger = target.triggers?.[0];
    setDomainInput(firstTrigger?.pattern || firstTrigger?.match || "");
    setTargetType((firstTrigger?.type as "domain") || "domain");
    const mType =
      firstTrigger?.matchType === "regex" || firstTrigger?.type === "regex"
        ? "regex"
        : "exact";
    setDomainMatchType(mType);
    setErrorMessage(null);
    const act = target.actions?.[0];
    if (act) {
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
    } else {
      setActionType("page_border");
      setOutlineThickness("4");
      setOutlineColor("rgb(255, 0, 0)");
      setOutlineColorPicker("#ff0000");
      setOutlineOpacity("100");
      setOutlinePulse(false);
      setOutlinePulseDuration("3");
      setOutlineFlash(false);
      setPreviewFlashing(false);
    }
    setView("add");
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

  const handleDelete = async (id: string) => {
    await deleteConfiguration(id);
    await loadData();
  };

  const handleCancel = () => {
    setEditingId(null);
    setNameInput("");
    setDomainInput("");
    setTargetType("domain");
    setDomainMatchType("exact");
    setErrorMessage(null);
    setActionType("page_border");
    setOutlineThickness("4");
    setOutlineColor("rgb(255, 0, 0)");
    setOutlineColorPicker("#ff0000");
    setOutlineOpacity("100");
    setOutlinePulse(false);
    setOutlinePulseDuration("3");
    setOutlineFlash(false);
    setPreviewFlashing(false);
    setView("manage");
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

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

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
      try {
        const regexMatch = cleanDomain.match(/^\/(.+)\/([gimsuy]*)$/);
        if (regexMatch) {
          new RegExp(regexMatch[1], regexMatch[2]);
        } else {
          new RegExp(cleanDomain);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Syntax error";
        setErrorMessage(`Invalid regular expression: ${msg}`);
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

    const opacityNum = Math.min(1, Math.max(0, (parseFloat(outlineOpacity) || 100) / 100));
    const thicknessVal = outlineThickness.trim()
      ? `${outlineThickness.trim().replace(/px$/, "")}px`
      : "4px";

    const actionItem: Action = {
      type: actionType,
      color: outlineColor.trim() || "rgb(255, 0, 0)",
      width: thicknessVal,
      opacity: opacityNum,
      pulse: outlinePulse,
      pulseDuration: outlinePulse ? parseFloat(outlinePulseDuration) || 3 : undefined,
      flash: outlineFlash,
    };

    const triggerItem: Trigger = {
      type: "domain",
      pattern: cleanDomain,
      matchType: domainMatchType,
    };

    if (editingId) {
      const existing = configs.find((c) => c.id === editingId);
      if (existing) {
        await updateConfiguration(editingId, {
          name: trimmedName,
          triggers: [
            triggerItem,
            ...(existing.triggers?.slice(1) || []),
          ],
          actions: [actionItem, ...(existing.actions?.slice(1) || [])],
        });
      }
    } else {
      const newConfig: Configuration = {
        id: `config-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        name: trimmedName,
        isActive: true,
        triggers: [triggerItem],
        extractions: [],
        transformations: [],
        actions: [actionItem],
      };
      await addConfiguration(newConfig);
    }

    setEditingId(null);
    setNameInput("");
    setDomainInput("");
    setTargetType("domain");
    setDomainMatchType("exact");
    setErrorMessage(null);
    setActionType("page_border");
    setOutlineThickness("4");
    setOutlineColor("rgb(255, 0, 0)");
    setOutlineColorPicker("#ff0000");
    setOutlineOpacity("100");
    setOutlinePulse(false);
    setOutlinePulseDuration("3");
    setOutlineFlash(false);
    setPreviewFlashing(false);
    await loadData();
    setView("manage");
  };

  const filtered = configs.filter((c) => {
    const q = searchQuery.toLowerCase();
    const nameMatch = c.name.toLowerCase().includes(q);
    const domainMatch = c.triggers?.some((t) =>
      (t.pattern || t.match || "").toLowerCase().includes(q)
    );
    return nameMatch || domainMatch;
  });

  return (
    <div className="labeler-app-root">
      <Header
        activeView={view}
        onManageClick={() => {
          setEditingId(null);
          setView("manage");
        }}
        onAddClick={handleNewClick}
      />

      <main className="labeler-main-content">
        {view === "manage" && (
          <section className="view-manage" data-testid="view-manage">
            <div className="search-bar-wrap">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                onClear={() => setSearchQuery("")}
                placeholder="Search configurations or domains..."
              />
            </div>

            <div className="section-header-row">
              <span className="section-title">Active Configurations</span>
              <span className="section-count" data-testid="config-count">
                {filtered.length} Total
              </span>
            </div>

            {filtered.length === 0 ? (
              <div className="empty-state-box" data-testid="empty-state">
                <span className="empty-state-icon">🏷️</span>
                <p className="empty-state-text">
                  {configs.length === 0
                    ? "No configurations found. Click '+ Add' to create your first rule."
                    : "No configurations match your search."}
                </p>
                {configs.length === 0 && (
                  <button
                    type="button"
                    className="btn-primary-orange"
                    onClick={handleNewClick}
                    data-testid="btn-empty-add"
                  >
                    + Add Configuration
                  </button>
                )}
              </div>
            ) : (
              <div className="config-list-wrap" data-testid="config-list">
                {filtered.map((config, index) => {
                  const firstTrigger = config.triggers?.[0];
                  const domainDisplay =
                    firstTrigger?.pattern ||
                    firstTrigger?.match ||
                    "app.labeler.test";

                  const actionsSummary: ActionSummary[] = (config.actions || []).map((a) => ({
                    type: (a.type === "page_border"
                      ? "border"
                      : a.type === "banner"
                      ? "banner"
                      : a.type === "tab_title"
                      ? "tab-title"
                      : "ribbon") as ActionSummary["type"],
                    isConditional: Boolean(a.predicate),
                    label: a.type,
                  }));

                  return (
                    <ConfigurationCard
                      key={config.id}
                      id={config.id}
                      name={config.name}
                      pattern={domainDisplay}
                      order={index + 1}
                      isActive={config.isActive !== false}
                      actions={actionsSummary}
                      onClick={handleEdit}
                      onEdit={handleEdit}
                      onClone={handleClone}
                      onDelete={handleDelete}
                      onToggleActive={handleToggleActive}
                    />
                  );
                })}
              </div>
            )}
          </section>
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

              {/* Pipeline Step 2: Extractions (0) */}
              <div
                className="pipeline-spec-box"
                data-testid="section-extractions-summary"
              >
                <div className="pipeline-spec-header">
                  <span className="stage-title">Stage 2: Extractions</span>
                  <span className="stage-badge badge-neutral">0 Configured</span>
                </div>
                <p className="stage-desc">
                  No variables extracted from cookies, storage, or query parameters.
                </p>
              </div>

              {/* Pipeline Step 3: Transformations (0) */}
              <div
                className="pipeline-spec-box"
                data-testid="section-transformations-summary"
              >
                <div className="pipeline-spec-header">
                  <span className="stage-title">Stage 3: Transformations</span>
                  <span className="stage-badge badge-neutral">0 Configured</span>
                </div>
                <p className="stage-desc">
                  No transformations or lookups applied.
                </p>
              </div>

              {/* Pipeline Step 4: Action */}
              <div
                className="pipeline-spec-box stage-action-box"
                data-testid="section-action-summary"
              >
                <div className="pipeline-spec-header">
                  <span className="stage-title">Stage 4: Action</span>
                  <span className="stage-badge badge-blue">Page Outline</span>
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
                    onChange={(e) => setActionType(e.target.value as "page_border")}
                  >
                    <option value="page_border">Page Outline</option>
                  </select>
                </div>

                {/* Outline Configuration Options */}
                {actionType === "page_border" && (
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

                {/* Action Preview */}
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
                <p className="stage-desc">
                  Renders a continuous perimeter border around the entire viewport without blocking mouse clicks or interactions.
                </p>
              </div>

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
