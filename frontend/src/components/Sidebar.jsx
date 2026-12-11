import { useRef, useState } from "react";
import ConfirmModal from "./ConfirmModal";
import { api, extractErrorMessage } from "../api";

function DocRow({ doc, active, onSelect, onRenamed, onDeleteRequest }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(doc.title);
  const [exportError, setExportError] = useState("");

  const startRename = (e) => {
    e.stopPropagation();
    setDraftTitle(doc.title);
    setRenaming(true);
    setMenuOpen(false);
  };

  const commitRename = async () => {
    setRenaming(false);
    const next = draftTitle.trim() || "Untitled document";
    if (next !== doc.title) await onRenamed(doc.id, next);
  };

  const handleExport = async (e, format) => {
    e.stopPropagation();
    setMenuOpen(false);
    try {
      setExportError("");
      await api.exportDocument(doc.id, format);
    } catch (err) {
      setExportError(extractErrorMessage(err));
    }
  };

  if (renaming) {
    return (
      <div className="px-3 py-2">
        <input
          autoFocus
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setRenaming(false);
          }}
          onClick={(e) => e.stopPropagation()}
          className="w-full text-sm rounded-md border border-indigo-300 px-2 py-1 outline-none focus:ring-2 focus:ring-indigo-200"
        />
      </div>
    );
  }

  return (
    <div
      className={`group relative w-full rounded-lg text-sm transition-colors ${
        active ? "bg-indigo-50 text-indigo-700 font-medium" : "text-slate-600 hover:bg-slate-100"
      }`}
    >
      <button onClick={() => onSelect(doc.id)} className="w-full text-left px-3 py-2 pr-8 truncate" title={doc.title}>
        <div className="truncate">{doc.title || "Untitled document"}</div>
        <div className="text-[11px] text-slate-400">
          {new Date(doc.updated_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
        </div>
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((v) => !v);
        }}
        className={`absolute right-1 top-1.5 w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:bg-slate-200 hover:text-slate-600 ${
          menuOpen ? "bg-slate-200 text-slate-600" : "opacity-0 group-hover:opacity-100"
        }`}
        title="Document options"
      >
        ⋮
      </button>

      {menuOpen && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
          <div className="absolute right-1 top-8 z-20 bg-white border border-slate-200 rounded-lg shadow-lg py-1 w-36 text-sm">
            {doc.is_owner && (
              <button onClick={startRename} className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-600">
                Rename
              </button>
            )}
            <button onClick={(e) => handleExport(e, "md")} className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-600">
              Export .md
            </button>
            <button onClick={(e) => handleExport(e, "pdf")} className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-600">
              Export .pdf
            </button>
            {doc.is_owner && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen(false);
                  onDeleteRequest(doc);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-rose-50 text-rose-600"
              >
                Delete
              </button>
            )}
          </div>
        </>
      )}
      {exportError && <p className="px-3 pb-1 text-[11px] text-rose-600">{exportError}</p>}
    </div>
  );
}

export default function Sidebar({ documents, selectedId, onSelect, onCreate, onUpload, onRenamed, onDeleted, uploadError }) {
  const fileRef = useRef(null);
  const [creating, setCreating] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);

  const owned = documents.filter((d) => d.is_owner);
  const shared = documents.filter((d) => !d.is_owner);

  const handleCreate = async () => {
    setCreating(true);
    try {
      await onCreate();
    } finally {
      setCreating(false);
    }
  };

  const confirmDelete = async () => {
    const doc = pendingDelete;
    setPendingDelete(null);
    await onDeleted(doc.id);
  };

  return (
    <aside className="w-64 shrink-0 border-r border-slate-200 bg-white flex flex-col h-full">
      <div className="p-3 space-y-2 border-b border-slate-100">
        <button
          onClick={handleCreate}
          disabled={creating}
          className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium rounded-lg py-2 transition-colors"
        >
          + New document
        </button>
        <button
          onClick={() => fileRef.current?.click()}
          className="w-full border border-slate-200 hover:bg-slate-50 text-slate-600 text-sm rounded-lg py-2 transition-colors"
        >
          ↑ Upload .txt / .md / .docx
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".txt,.md,.docx"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) onUpload(e.target.files[0]);
            e.target.value = "";
          }}
        />
        {uploadError && <p className="text-xs text-rose-600">{uploadError}</p>}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 px-3 mb-1">
            Owned by you
          </h3>
          <div className="space-y-0.5">
            {owned.length === 0 && <p className="px-3 text-xs text-slate-400">No documents yet</p>}
            {owned.map((d) => (
              <DocRow
                key={d.id}
                doc={d}
                active={d.id === selectedId}
                onSelect={onSelect}
                onRenamed={onRenamed}
                onDeleteRequest={setPendingDelete}
              />
            ))}
          </div>
        </div>
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 px-3 mb-1">
            Shared with you
          </h3>
          <div className="space-y-0.5">
            {shared.length === 0 && <p className="px-3 text-xs text-slate-400">Nothing shared yet</p>}
            {shared.map((d) => (
              <DocRow
                key={d.id}
                doc={d}
                active={d.id === selectedId}
                onSelect={onSelect}
                onRenamed={onRenamed}
                onDeleteRequest={setPendingDelete}
              />
            ))}
          </div>
        </div>
      </div>

      {pendingDelete && (
        <ConfirmModal
          title={`Delete "${pendingDelete.title || "Untitled document"}"?`}
          body="This can't be undone."
          confirmLabel="Delete"
          danger
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </aside>
  );
}
