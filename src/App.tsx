import { useEffect, useState } from "react";
import { Header } from "./components/Header";
import { CurrentTabView } from "./components/organisms/CurrentTabView";
import { ManagementView } from "./components/organisms/ManagementView";
import { ConfigurationFormView } from "./components/organisms/ConfigurationFormView";
import { hostnameForNewForm, type ConfigurationFormResult } from "./components/organisms/configuration-form";
import type { PreviewSource } from "./components/molecules/PreviewControls";
import { useCurrentTabUrl } from "./hooks/useCurrentTabUrl";
import { useConfigurations } from "./hooks/useConfigurations";
import type { Configuration } from "./schema";
import "./App.css";

type ListView = "current-tab" | "manage";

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
  const [view, setView] = useState<ListView | "add">("current-tab");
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
  const { configs, clone, toggleActive, remove, reorder, save } = useConfigurations();

  useEffect(() => {
    if (!highlight) return;
    const timer = setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlight]);

  const showList = (next: ListView) => {
    setForm(null);
    setHighlight(null);
    setView(next);
  };

  const openForm = (configuration: Configuration | null) => {
    if (view !== "add") setFormReturnView(view);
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

  return (
    <div className="labeler-app-root">
      <Header
        activeView={view}
        onHomeClick={() => showList("current-tab")}
        onManageClick={() => showList("manage")}
        onAddClick={() => openForm(null)}
      />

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
      </main>
    </div>
  );
}

export default App;
