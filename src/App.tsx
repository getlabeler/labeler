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
import type { Configuration } from "./schema";
import "./App.css";

export function App() {
  const [view, setView] = useState<"manage" | "add">("manage");
  const [configs, setConfigs] = useState<Configuration[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [domainInput, setDomainInput] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const data = await getConfigurations();
    setConfigs(data);
  }, []);

  useEffect(() => {
    loadData();
    const unsubscribe = onStorageChange((updated) => {
      setConfigs(updated);
    });
    return () => unsubscribe();
  }, [loadData]);

  const handleNewClick = () => {
    setEditingId(null);
    setNameInput("");
    setDomainInput("");
    setErrorMessage(null);
    setView("add");
  };

  const handleEdit = (id: string) => {
    const target = configs.find((c) => c.id === id);
    if (!target) return;
    setEditingId(id);
    setNameInput(target.name);
    setDomainInput(target.triggers?.[0]?.pattern || target.triggers?.[0]?.match || "");
    setErrorMessage(null);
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
    setErrorMessage(null);
    setView("manage");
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
      setErrorMessage("Target domain is required");
      return;
    }

    // Normalize domain: strip protocol, paths, and trailing slashes
    const cleanDomain = trimmedDomain
      .toLowerCase()
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "")
      .replace(/:\d+$/, "");

    if (editingId) {
      const existing = configs.find((c) => c.id === editingId);
      if (existing) {
        await updateConfiguration(editingId, {
          name: trimmedName,
          triggers: [
            {
              type: "domain",
              pattern: cleanDomain,
              matchType: "exact",
            },
            ...(existing.triggers?.slice(1) || []),
          ],
        });
      }
    } else {
      const newConfig: Configuration = {
        id: `config-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        name: trimmedName,
        isActive: true,
        triggers: [
          {
            type: "domain",
            pattern: cleanDomain,
            matchType: "exact",
          },
        ],
        extractions: [],
        transformations: [],
        actions: [
          {
            type: "page_border",
            color: "red",
            width: "4px",
          },
        ],
      };
      await addConfiguration(newConfig);
    }

    setEditingId(null);
    setNameInput("");
    setDomainInput("");
    setErrorMessage(null);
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

              {/* Field 2: Target Domain */}
              <div className="form-field">
                <label htmlFor="config-domain-input" className="form-label">
                  Target Domain (Exact Match) <span className="required-star">*</span>
                </label>
                <input
                  id="config-domain-input"
                  type="text"
                  className={`form-text-input ${
                    errorMessage && !domainInput.trim() ? "input-invalid" : ""
                  }`}
                  placeholder="e.g. app.labeler.test"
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
                    Target domain is required
                  </span>
                )}
                <small className="field-hint">
                  Matches exact hostname. Protocols (http://, https://) and paths are stripped automatically.
                </small>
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

              {/* Pipeline Step 4: Action (Red Outline) */}
              <div
                className="pipeline-spec-box stage-action-box"
                data-testid="section-action-summary"
              >
                <div className="pipeline-spec-header">
                  <span className="stage-title">Stage 4: Action (Page Outline)</span>
                  <span className="stage-badge badge-red">Unconditional</span>
                </div>
                <div className="action-preview-frame" data-testid="preview-border">
                  <span className="preview-label">Red Page Outline (#FF0000)</span>
                </div>
                <p className="stage-desc">
                  Renders a continuous red perimeter border around the entire viewport without blocking mouse clicks or interactions.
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
