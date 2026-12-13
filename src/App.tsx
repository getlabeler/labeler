import { useCallback, useEffect, useRef, useState } from "react";
import { Header } from "./components/Header";
import { CurrentTabView } from "./components/organisms/CurrentTabView";
import { ManagementView } from "./components/organisms/ManagementView";
import { ConfigurationFormView } from "./components/organisms/ConfigurationFormView";
import { ImportExportView } from "./components/organisms/ImportExportView";
import { PasteConfigurationView } from "./components/organisms/PasteConfigurationView";
import { ShareDialog } from "./components/molecules/ShareDialog";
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
import {
  buildShareCode,
  looksLikeSharedConfiguration,
  pasteSuccessMessage,
  serializeShareJson,
  shareFileName,
} from "./services/config-share";
import { getStoredItemCount, StoredItemsChangedError } from "./services/storage";
import "./App.css";

type ListView = "current-tab" | "manage";
type View = ListView | "add" | "import-export" | "paste-config";

/** One opening of the Paste Configuration View. A new `key` mounts a fresh view. */
interface OpenPaste {
  key: number;
  text: string;
  reviewOnOpen: boolean;
  /** Back and Escape return here. */
  returnView: ListView | "import-export";
}

/** The open Share dialog. */
interface OpenShare {
  configuration: Configuration;
  code: string;
  /** Focus goes back to this element when the dialog closes. */
  returnFocus: HTMLElement | null;
  /** `data-testid` to focus when `returnFocus` is gone (a row menu item closes with its menu). */
  returnFocusTestId: string;
  error: string | null;
}

/** True when the paste target is a text field: paste anywhere ignores it. */
function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) {
    return !["checkbox", "radio", "button", "submit", "reset", "file", "color", "range"].includes(target.type);
  }
  return target instanceof HTMLSelectElement;
}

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
  const [view, setView] = useState<View>("current-tab");
  const [paste, setPaste] = useState<OpenPaste | null>(null);
  const [share, setShare] = useState<OpenShare | null>(null);
  // The current view, for async work that must not act after the user left the view.
  const viewRef = useRef<View>(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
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
  const { configs, storageError, clone, toggleActive, remove, reorder, save, replaceAll, addShared } = useConfigurations();
  // Raw stored items, invalid included: the import confirmation counts them (import-export spec §1.5).
  // null while it is read: the view keeps Import disabled until the count is known.
  const [storedItemCount, setStoredItemCount] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string; testId: string } | null>(null);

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
    if (view !== "import-export" && view !== "paste-config") return;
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
    setPaste(null);
    setHighlight(null);
    setView(next);
  };

  const openForm = (configuration: Configuration | null) => {
    // Save and Cancel return to the list view that opened the form; from Import / Export, to Manage.
    if (view === "current-tab" || view === "manage") setFormReturnView(view);
    else if (view === "import-export" || view === "paste-config") setFormReturnView("manage");
    setPaste(null);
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
    setPaste(null);
    setHighlight(null);
    if (view !== "import-export") setStoredItemCount(null);
    setView("import-export");
  };

  /** Opens the Paste Configuration View (share-configuration spec rule 7). */
  const openPaste = useCallback(
    (text: string, reviewOnOpen: boolean) => {
      const returnView: OpenPaste["returnView"] =
        view === "current-tab" || view === "manage" || view === "import-export"
          ? view
          : view === "paste-config" && paste
            ? paste.returnView
            : "manage";
      setForm(null);
      setHighlight(null);
      // Reset the count only when the view changes: the recount effect runs on a view change.
      if (view !== "paste-config") setStoredItemCount(null);
      setPaste((prev) => ({ key: (prev?.key ?? 0) + 1, text, reviewOnOpen, returnView }));
      setView("paste-config");
    },
    [view, paste]
  );

  const closePaste = useCallback(() => {
    const returnView = paste?.returnView ?? "manage";
    setPaste(null);
    setView(returnView);
  }, [paste]);

  // Paste anywhere: a share code or configuration JSON pasted outside a text field
  // in the Current Tab View or the Management View opens the Paste Configuration View.
  // Only the text of the paste event is read; the clipboard is never read on its own.
  useEffect(() => {
    if (view !== "current-tab" && view !== "manage") return;
    if (share) return;
    const handlePaste = (event: ClipboardEvent) => {
      if (isTextField(event.target) || isTextField(document.activeElement)) return;
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!looksLikeSharedConfiguration(text)) return;
      event.preventDefault();
      openPaste(text, true);
    };
    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [view, share, openPaste]);

  const handleAddPasted = async (configuration: Configuration, enabled: boolean) => {
    const { configuration: saved, position } = await addShared(configuration, enabled);
    setPaste(null);
    setForm(null);
    // The new card must be visible, so the Management View search is cleared.
    setSearchQuery("");
    setHighlight({ id: saved.id });
    setView("manage");
    setToast({ message: pasteSuccessMessage(saved.name, position, enabled), testId: "toast-paste-success" });
  };

  /** Opens the Share dialog for a stored configuration (share-configuration spec rule 1). */
  const openShare = async (id: string, returnFocusTestId: string) => {
    const configuration = configs.find((c) => c.id === id);
    if (!configuration) return;
    const openedFrom = view;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let code: string;
    try {
      code = await buildShareCode(configuration);
    } catch (err) {
      console.warn("[Labeler] Failed to build the share code:", err);
      code = "";
    }
    // The user left the view while the code was made: do not open the dialog over another view.
    if (viewRef.current !== openedFrom) return;
    setShare({
      configuration,
      code,
      returnFocus,
      returnFocusTestId,
      error: code ? null : "Could not make the share code. Use Copy as JSON or Download .json.",
    });
  };

  const closeShare = () => {
    const target = share;
    setShare(null);
    if (!target) return;
    // Focus goes back to the opener; a row menu item is gone, so its menu button gets it.
    requestAnimationFrame(() => {
      const fallback = document.querySelector<HTMLElement>(`[data-testid="${CSS.escape(target.returnFocusTestId)}"]`);
      (target.returnFocus?.isConnected ? target.returnFocus : fallback)?.focus();
    });
  };

  /** Writes the clipboard in response to the click; the extension asks for no clipboard permission. */
  const copyShare = async (text: string, message: string) => {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch (err) {
      console.warn("[Labeler] Clipboard write failed:", err);
      setShare((prev) => prev && { ...prev, error: "Could not copy. Select the code and copy it." });
      return;
    }
    closeShare();
    setToast({ message, testId: "toast-share-copied" });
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
    setToast({ message: importSuccessMessage(imported.length), testId: "toast-import-success" });
  };

  return (
    <div className="labeler-app-root">
      <Header
        activeView={view}
        onHomeClick={() => showList("current-tab")}
        onManageClick={() => showList("manage")}
        onAddClick={() => openForm(null)}
        onImportExportClick={openImportExport}
        onPasteConfigClick={() => openPaste("", false)}
      />

      {hostAccess.missing && <HostAccessBanner onGrantAccess={hostAccess.grant} />}

      {storageError && (
        <div className="host-access-banner" role="alert" data-testid="banner-storage-error">
          <p className="host-access-banner__text">{storageError}</p>
        </div>
      )}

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
            onShare={(id) => void openShare(id, "btn-share-applied")}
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
            onShare={(id) => void openShare(id, `menu-trigger-${id}`)}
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
            onAddInstead={(text) => openPaste(text, true)}
          />
        )}

        {view === "paste-config" && paste && (
          <PasteConfigurationView
            key={paste.key}
            configurations={configs}
            storedItemCount={storedItemCount}
            url={currentTabUrl}
            initialText={paste.text}
            reviewOnOpen={paste.reviewOnOpen}
            onBack={closePaste}
            onAdd={handleAddPasted}
          />
        )}
      </main>

      {share && (
        <ShareDialog
          name={share.configuration.name}
          shareCode={share.code}
          error={share.error}
          onCopyCode={() => void copyShare(share.code, "Share code copied")}
          onCopyJson={() => void copyShare(serializeShareJson(share.configuration), "JSON copied")}
          onDownload={() =>
            downloadTextFile(shareFileName(share.configuration.name), serializeShareJson(share.configuration))
          }
          onClose={closeShare}
        />
      )}

      {toast && <Toast message={toast.message} testId={toast.testId} onDismiss={() => setToast(null)} />}
    </div>
  );
}

export default App;
