import { useEffect, useState } from "react";
import { Header } from "./components/Header";
import { CurrentTabView } from "./components/organisms/CurrentTabView";
import { ManagementView } from "./components/organisms/ManagementView";
import { ConfigurationFormView } from "./components/organisms/ConfigurationFormView";
import { ImportExportView } from "./components/organisms/ImportExportView";
import { hostnameForNewForm, type ConfigurationFormResult } from "./components/organisms/configuration-form";
import type { PreviewSource } from "./components/molecules/PreviewControls";
import { Toast } from "./components/atoms/Toast";
import { useCurrentTabUrl } from "./hooks/useCurrentTabUrl";
import { useConfigurations } from "./hooks/useConfigurations";
import { useHostAccess } from "./hooks/useHostAccess";
import { HostAccessBanner } from "./components/molecules/HostAccessBanner";
import { CONFIGURATION_FILE_NAME, type Configuration } from "./schema";
import { importSuccessMessage, serializeConfigurationFile } from "./services/config-transfer";
import { downloadTextFile } from "./services/download";
import { getStoredItemCount, StoredItemsChangedError } from "./services/storage";
import "./App.css";

type ListView = "current-tab" | "manage";

/** How long the import success message shows. */
const TOAST_MS = 4000;

/** One opening of the Add/Edit form. A new `key` mounts a fresh form. */
interface OpenForm {
  key: number;
  configuration: Configuration | null;
  initialDomain: string;
}

/** How long a card stays highlighted after "Manage order". */
const HIGHLIGHT_MS = 2000;

export function App() {
  // The side panel always opens on the Current Tab View; the last view is not remembered.
  const [view, setView] = useState<ListView | "add" | "import-export">("current-tab");
  // The view that opened the Add/Edit form; Save and Cancel return to it.
  const [formReturnView, setFormReturnView] = useState<ListView>("current-tab");
  const [form, setForm] = useState<OpenForm | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  // Card to scroll to and highlight after "Manage order" on a shadowed item (cleared after a short time).
  // Each "Manage order" click is a new request object, so asking for the same card
  // again restarts the highlight timer even when the id is unchanged.
  const [highlight, setHighlight] = useState<{ id: string } | null>(null);
  // The transformation preview settings stay for the whole side panel session.
  const [previewSource, setPreviewSource] = useState<PreviewSource>("tab");
  const [previewSampleUrl, setPreviewSampleUrl] = useState("");

  const currentTabUrl = useCurrentTabUrl();
  const hostAccess = useHostAccess();
  const { configs, clone, toggleActive, remove, reorder, save, replaceAll } = useConfigurations();
  // Raw stored items, invalid included: the import confirmation counts them (import-export spec §1.5).
  // null while it is read: the view keeps Import disabled until the count is known.
  const [storedItemCount, setStoredItemCount] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string } | null>(null);

  useEffect(() => {
    if (!highlight) return;
    const timer = setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlight]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  // Recount when the view opens and whenever the stored configurations change.
  useEffect(() => {
    if (view !== "import-export") return;
    let current = true;
    void getStoredItemCount().then((count) => {
      if (current) setStoredItemCount(count);
    });
    return () => {
      current = false;
    };
  }, [view, configs]);

  const showList = (next: ListView) => {
    setForm(null);
    setHighlight(null);
    setView(next);
  };

  const openForm = (configuration: Configuration | null) => {
    // Save and Cancel return to the list view that opened the form; from Import / Export, to Manage.
    if (view === "current-tab" || view === "manage") setFormReturnView(view);
    else if (view === "import-export") setFormReturnView("manage");
    setForm((prev) => ({
      key: (prev?.key ?? 0) + 1,
      configuration,
      initialDomain: configuration ? "" : hostnameForNewForm(currentTabUrl),
    }));
    setHighlight(null);
    setView("add");
  };

  const handleEdit = (id: string) => {
    const target = configs.find((c) => c.id === id);
    if (target) openForm(target);
  };

  const closeForm = () => {
    setForm(null);
    setView(formReturnView);
  };

  const handleSave = async (result: ConfigurationFormResult) => {
    await save(form?.configuration?.id ?? null, result);
    closeForm();
  };

  const openImportExport = () => {
    setForm(null);
    setHighlight(null);
    if (view !== "import-export") setStoredItemCount(null);
    setView("import-export");
  };

  const handleExport = () => {
    downloadTextFile(CONFIGURATION_FILE_NAME, serializeConfigurationFile(configs));
  };

  // A failed write rejects, so the Import / Export View stays open and shows the error.
  const handleImport = async (imported: Configuration[], expectedStoredCount: number) => {
    // The write checks that storage still holds what the user confirmed (import-export spec §1.5).
    try {
      await replaceAll(imported, expectedStoredCount);
    } catch (err) {
      if (err instanceof StoredItemsChangedError) setStoredItemCount(err.actualCount);
      throw err;
    }
    // Every imported card must be visible, so the Management View search is cleared.
    setSearchQuery("");
    showList("manage");
    setToast({ message: importSuccessMessage(imported.length) });
  };

  return (
    <div className="labeler-app-root">
      <Header
        activeView={view}
        onHomeClick={() => showList("current-tab")}
        onManageClick={() => showList("manage")}
        onAddClick={() => openForm(null)}
        onImportExportClick={openImportExport}
      />

      {hostAccess.missing && <HostAccessBanner onGrantAccess={hostAccess.grant} />}

      <main className="labeler-main-content">
        {view === "current-tab" && (
          <CurrentTabView
            configurations={configs}
            url={currentTabUrl}
            onOpenConfiguration={handleEdit}
            onManageOrder={(id) => {
              setForm(null);
              // The target card must be visible, so the Management View search is cleared.
              setSearchQuery("");
              setHighlight({ id });
              setView("manage");
            }}
            onAddConfiguration={() => openForm(null)}
          />
        )}

        {view === "manage" && (
          <ManagementView
            configurations={configs}
            url={currentTabUrl}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            highlightId={highlight?.id ?? null}
            onAddConfiguration={() => openForm(null)}
            onOpenConfiguration={handleEdit}
            onClone={clone}
            onDelete={remove}
            onToggleActive={toggleActive}
            onReorder={reorder}
          />
        )}

        {view === "add" && form && (
          <ConfigurationFormView
            key={form.key}
            configuration={form.configuration}
            initialDomain={form.initialDomain}
            currentTabUrl={currentTabUrl}
            previewSource={previewSource}
            previewSampleUrl={previewSampleUrl}
            onPreviewSourceChange={setPreviewSource}
            onPreviewSampleUrlChange={setPreviewSampleUrl}
            onSave={handleSave}
            onCancel={closeForm}
          />
        )}

        {view === "import-export" && (
          <ImportExportView
            exportableCount={configs.length}
            storedItemCount={storedItemCount}
            onBack={() => showList("manage")}
            onExport={handleExport}
            onImport={handleImport}
          />
        )}
      </main>

      {toast && <Toast message={toast.message} testId="toast-import-success" onDismiss={() => setToast(null)} />}
    </div>
  );
}

export default App;
