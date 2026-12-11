import { useEffect, useState, useCallback } from "react";
import Sidebar from "./components/Sidebar";
import Editor from "./components/Editor";
import UserSwitcher from "./components/UserSwitcher";
import { api, setCurrentUserEmail, getStoredUserEmail, extractErrorMessage } from "./api";

export default function App() {
  const [users, setUsers] = useState([]);
  const [currentEmail, setCurrentEmail] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploadError, setUploadError] = useState("");
  const [globalError, setGlobalError] = useState("");

  // Bootstrap: load users, pick a logged-in user (stored or first seeded one).
  useEffect(() => {
    api.listUsers().then((list) => {
      setUsers(list);
      const stored = getStoredUserEmail();
      const initial = list.find((u) => u.email === stored) || list[0];
      if (initial) {
        setCurrentUserEmail(initial.email);
        setCurrentEmail(initial.email);
      }
    });
  }, []);

  const reloadDocuments = useCallback(async (keepSelection = true) => {
    const docs = await api.listDocuments();
    setDocuments(docs);
    if (!keepSelection) return docs;
    setSelectedId((prevId) => {
      if (prevId && docs.some((d) => d.id === prevId)) return prevId;
      return docs[0]?.id ?? null;
    });
    return docs;
  }, []);

  useEffect(() => {
    if (!currentEmail) return;
    setLoading(true);
    reloadDocuments().finally(() => setLoading(false));
  }, [currentEmail, reloadDocuments]);

  const switchUser = (email) => {
    setCurrentUserEmail(email);
    setCurrentEmail(email);
    setSelectedId(null);
  };

  const handleCreate = async () => {
    const doc = await api.createDocument("Untitled document");
    await reloadDocuments(false); // pulls the new doc down from the server, as the single source of truth
    setSelectedId(doc.id);
  };

  const handleUpload = async (file) => {
    setUploadError("");
    try {
      const doc = await api.uploadDocument(file);
      setDocuments((prev) => [doc, ...prev]);
      setSelectedId(doc.id);
    } catch (err) {
      setUploadError(extractErrorMessage(err));
    }
  };

  const handleDocUpdated = (updated) => {
    setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  const handleDocDeleted = (id) => {
    setDocuments((prev) => {
      const next = prev.filter((d) => d.id !== id);
      setSelectedId(next[0]?.id ?? null);
      return next;
    });
  };

  const handleRenamed = async (id, title) => {
    const updated = await api.updateDocument(id, { title });
    handleDocUpdated(updated);
  };

  const handleDeletedFromSidebar = async (id) => {
    await api.deleteDocument(id);
    handleDocDeleted(id);
  };

  const currentUser = users.find((u) => u.email === currentEmail);
  const selectedDoc = documents.find((d) => d.id === selectedId);

  if (!currentUser) {
    return (
      <div className="h-screen flex items-center justify-center text-slate-400 text-sm">
        Loading…
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col">
      <header className="h-14 shrink-0 border-b border-slate-200 bg-white flex items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-sm font-bold">
            D
          </div>
          <span className="font-semibold text-slate-800">DocEdit</span>
        </div>
        <UserSwitcher users={users} currentUser={currentUser} onSwitch={switchUser} />
      </header>

      <div className="flex-1 flex min-h-0">
        <Sidebar
          documents={documents}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onCreate={handleCreate}
          onUpload={handleUpload}
          onRenamed={handleRenamed}
          onDeleted={handleDeletedFromSidebar}
          uploadError={uploadError}
        />
        {loading ? (
          <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">
            Loading documents…
          </div>
        ) : selectedDoc ? (
          <Editor
            key={selectedDoc.id}
            doc={selectedDoc}
            users={users}
            currentUser={currentUser}
            onDocUpdated={handleDocUpdated}
            onDocDeleted={handleDocDeleted}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-3">
            <p className="text-sm">No document selected.</p>
            <button
              onClick={handleCreate}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg px-4 py-2"
            >
              Create your first document
            </button>
          </div>
        )}
      </div>
      {globalError && (
        <div className="absolute bottom-4 right-4 bg-rose-600 text-white text-sm rounded-lg px-4 py-2 shadow-lg">
          {globalError}
        </div>
      )}
    </div>
  );
}
