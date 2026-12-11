import { useEffect, useRef, useState, useCallback } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import { BulletList, OrderedList } from "./listExtensions";
import Toolbar from "./Toolbar";
import ShareModal from "./ShareModal";
import ConfirmModal from "./ConfirmModal";
import { api, extractErrorMessage } from "../api";

export default function DocumentEditor({ doc, users, currentUser, onDocUpdated, onDocDeleted }) {
  const [title, setTitle] = useState(doc.title);
  const [status, setStatus] = useState("saved"); // 'saved' | 'saving' | 'error'
  const [shareOpen, setShareOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [error, setError] = useState("");
  const saveTimer = useRef(null);
  const pendingChanges = useRef({});
  const latestDocId = useRef(doc.id);

  useEffect(() => {
    setTitle(doc.title);
    latestDocId.current = doc.id;
    pendingChanges.current = {};
  }, [doc.id, doc.title]);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({ bulletList: false, orderedList: false }),
        BulletList,
        OrderedList,
        Underline,
      ],
      content: safeParse(doc.content),
      editable: true,
      onUpdate: ({ editor }) => scheduleSave({ content: JSON.stringify(editor.getJSON()) }),
    },
    [doc.id]
  );

  // Changes (title, content) can arrive in quick succession — a keystroke right
  // after a rename, say. We merge every pending field into one object rather than
  // letting a later debounce silently cancel and discard an earlier one.
  const scheduleSave = useCallback(
    (payload) => {
      pendingChanges.current = { ...pendingChanges.current, ...payload };
      setStatus("saving");
      setError("");
      if (saveTimer.current) clearTimeout(saveTimer.current);
      const docId = doc.id;
      saveTimer.current = setTimeout(async () => {
        const toSend = pendingChanges.current;
        pendingChanges.current = {};
        try {
          const updated = await api.updateDocument(docId, toSend);
          if (latestDocId.current === docId) {
            setStatus("saved");
            onDocUpdated(updated);
          }
        } catch (err) {
          // Put the failed changes back so the next edit retries them too.
          pendingChanges.current = { ...toSend, ...pendingChanges.current };
          setStatus("error");
          setError(extractErrorMessage(err));
        }
      }, 600);
    },
    [doc.id, onDocUpdated]
  );

  const handleTitleChange = (e) => {
    setTitle(e.target.value);
    scheduleSave({ title: e.target.value || "Untitled document" });
  };

  const handleShare = async (email) => {
    try {
      const updated = await api.shareDocument(doc.id, email);
      onDocUpdated(updated);
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  };

  const handleUnshare = async (email) => {
    const updated = await api.unshareDocument(doc.id, email);
    onDocUpdated(updated);
  };

  const handleDelete = async () => {
    setDeleteOpen(false);
    await api.deleteDocument(doc.id);
    onDocDeleted(doc.id);
  };

  const [exportError, setExportError] = useState("");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const handleExport = async (format) => {
    setExportMenuOpen(false);
    try {
      setExportError("");
      await api.exportDocument(doc.id, format);
    } catch (err) {
      setExportError(extractErrorMessage(err));
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-w-0">
      <div className="px-6 pt-5 pb-2 flex items-start justify-between gap-4 border-b border-slate-100 bg-white">
        <div className="flex-1 min-w-0">
          <input
            value={title}
            onChange={handleTitleChange}
            disabled={!doc.is_owner}
            placeholder="Untitled document"
            className="text-xl font-semibold text-slate-800 w-full outline-none bg-transparent disabled:text-slate-500"
          />
          <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
            {doc.is_owner ? (
              <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                ● Owned by you
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-600 font-medium">
                ● Shared by {doc.owner_email}
              </span>
            )}
            <span>·</span>
            <span>
              {status === "saving" && "Saving…"}
              {status === "saved" && "All changes saved"}
              {status === "error" && <span className="text-rose-600">Couldn't save — {error}</span>}
            </span>
            {exportError && <span className="text-rose-600">· Export failed — {exportError}</span>}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 relative">
          <button
            onClick={() => setExportMenuOpen((v) => !v)}
            className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 hover:bg-slate-50 text-slate-600"
            title="Export this document"
          >
            Export ▾
          </button>
          {exportMenuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setExportMenuOpen(false)} />
              <div className="absolute right-0 top-10 z-20 bg-white border border-slate-200 rounded-lg shadow-lg py-1 w-32 text-sm">
                <button onClick={() => handleExport("md")} className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-600">
                  Markdown (.md)
                </button>
                <button onClick={() => handleExport("pdf")} className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-600">
                  PDF (.pdf)
                </button>
              </div>
            </>
          )}
          {doc.is_owner && (
            <>
              <button
                onClick={() => setShareOpen(true)}
                className="text-sm bg-indigo-50 text-indigo-700 rounded-lg px-3 py-1.5 hover:bg-indigo-100 font-medium"
              >
                Share
              </button>
              <button
                onClick={() => setDeleteOpen(true)}
                className="text-sm text-slate-400 hover:text-rose-600 px-2"
                title="Delete document"
              >
                Delete
              </button>
            </>
          )}
        </div>
      </div>

      <Toolbar editor={editor} />

      {/* Gray canvas holding a paper-like page, the way Google Docs frames its
          editing surface -- a document to look at and take, not a plain
          full-width text box. */}
      <div className="flex-1 overflow-y-auto bg-slate-100">
        <div
          className="mx-auto my-8 w-[816px] max-w-[calc(100%-2rem)] min-h-[1056px] bg-white shadow-md rounded-sm px-[96px] py-[96px] cursor-text"
          onMouseDown={(e) => {
            // Clicking anywhere in the blank "page" (not on existing editor
            // content, which handles its own focus) should still place the
            // cursor in the document -- otherwise a new/short document can't
            // be clicked into below its last line.
            if (e.target === e.currentTarget) {
              e.preventDefault();
              editor?.chain().focus("end").run();
            }
          }}
        >
          <EditorContent editor={editor} />
        </div>
      </div>

      {shareOpen && (
        <ShareModal
          doc={doc}
          users={users}
          currentUser={currentUser}
          onShare={handleShare}
          onUnshare={handleUnshare}
          onClose={() => setShareOpen(false)}
        />
      )}

      {deleteOpen && (
        <ConfirmModal
          title={`Delete "${doc.title || "Untitled document"}"?`}
          body="This can't be undone."
          confirmLabel="Delete"
          danger
          onConfirm={handleDelete}
          onCancel={() => setDeleteOpen(false)}
        />
      )}
    </div>
  );
}

function safeParse(content) {
  try {
    return JSON.parse(content);
  } catch {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }
}
