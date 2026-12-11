import { useState } from "react";

export default function ShareModal({ doc, users, currentUser, onShare, onUnshare, onClose }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const shareable = users.filter(
    (u) => u.email !== currentUser.email && !doc.shared_with.includes(u.email)
  );

  const submit = async (e) => {
    e.preventDefault();
    if (!email) return;
    setBusy(true);
    setError("");
    try {
      await onShare(email);
      setEmail("");
    } catch (err) {
      setError(err.message || "Could not share document");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/30 flex items-center justify-center z-50" onClick={onClose}>
      <div
        className="bg-white rounded-xl shadow-xl w-full max-w-md p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-slate-800">Share "{doc.title}"</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            ✕
          </button>
        </div>

        <form onSubmit={submit} className="flex gap-2 mb-4">
          <select
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
          >
            <option value="">Select a person…</option>
            {shareable.map((u) => (
              <option key={u.email} value={u.email}>
                {u.name} ({u.email})
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={busy || !email}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg px-4"
          >
            Share
          </button>
        </form>
        {error && <p className="text-xs text-rose-600 mb-3 -mt-2">{error}</p>}

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">
            Who has access
          </h3>
          <ul className="space-y-1.5">
            <li className="flex items-center justify-between text-sm">
              <span>{currentUser.name} (you)</span>
              <span className="text-xs text-slate-400">Owner</span>
            </li>
            {doc.shared_with.map((em) => {
              const u = users.find((x) => x.email === em);
              return (
                <li key={em} className="flex items-center justify-between text-sm">
                  <span>{u ? u.name : em}</span>
                  <button
                    onClick={() => onUnshare(em)}
                    className="text-xs text-slate-400 hover:text-rose-600"
                  >
                    Remove
                  </button>
                </li>
              );
            })}
            {doc.shared_with.length === 0 && (
              <li className="text-xs text-slate-400">Not shared with anyone yet</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
