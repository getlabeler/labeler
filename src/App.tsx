import { useState, useEffect, useCallback } from "react";
import { Header } from "./components/Header";
import { SearchInput } from "./components/molecules/SearchInput";
import {
  getConfigurations,
  addConfiguration,
  deleteConfiguration,
  onStorageChange,
} from "./services/storage";
import type { Configuration } from "./schema";
import "./App.css";

export function App() {
  const [view, setView] = useState<"manage" | "add">("manage");
  const [configs, setConfigs] = useState<Configuration[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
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

  const handleDelete = async (id: string) => {
    await deleteConfiguration(id);
    await loadData();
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
        onManageClick={() => setView("manage")}
        onAddClick={() => setView("add")}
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
                    onClick={() => setView("add")}
                    data-testid="btn-empty-add"
                  >
                    + Add Configuration
                  </button>
                )}
              </div>
            ) : (
              <div className="config-list-wrap" data-testid="config-list">
                {filtered.map((config) => {
                  const firstTrigger = config.triggers?.[0];
                  const domainDisplay =
                    firstTrigger?.pattern ||
                    firstTrigger?.match ||
                    "app.labeler.test";

                  return (
                    <article
                      key={config.id}
                      className="config-item-card"
                      data-testid={`config-item-${config.id}`}
                    >
                      <div className="config-item-header">
                        <div className="config-item-info">
                          <span
                            className="config-item-name"
                            data-testid={`config-name-${config.id}`}
                          >
                            {config.name}
                          </span>
                          <span
                            className="badge-red-outline"
                            data-testid={`config-action-${config.id}`}
                          >
                            Red Outline
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn-delete"
                          onClick={() => handleDelete(config.id)}
                          data-testid={`btn-delete-${config.id}`}
                          title={`Delete configuration ${config.name}`}
                        >
                          Delete
                        </button>
                      </div>

                      <div className="config-item-domain-row">
                        <span className="domain-label">Exact Domain:</span>
                        <code
                          className="domain-code"
                          data-testid={`config-domain-${config.id}`}
                        >
                          {domainDisplay}
                        </code>
                      </div>

                      <div className="config-item-pipeline-summary">
                        <span
                          className="summary-pill pill-extract"
                          data-testid={`config-extractions-${config.id}`}
                        >
                          0 Extractions
                        </span>
                        <span
                          className="summary-pill pill-transform"
                          data-testid={`config-transformations-${config.id}`}
                        >
                          0 Transformations
                        </span>
                        <span
                          className="summary-pill pill-action"
                          data-testid={`config-actions-${config.id}`}
                        >
                          1 Action (Red Border)
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {view === "add" && (
          <section className="view-add-wrap" data-testid="view-add-config">
            <h2 className="view-title">Add New Configuration</h2>
            <p className="view-subtitle">
              Minimum Viable Delivery: 1 exact domain trigger, 0 extractions, 0 transformations, and 1 unconditional red page outline action.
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
                  Save Configuration
                </button>
                <button
                  type="button"
                  className="btn-tool"
                  onClick={() => {
                    setNameInput("");
                    setDomainInput("");
                    setErrorMessage(null);
                    setView("manage");
                  }}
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
