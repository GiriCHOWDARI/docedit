// A styled stand-in for window.confirm(): the native browser dialog looks
// out of place next to the rest of the app's design, blocks all JS execution
// while open, and can't be restyled at all.
export default function ConfirmModal({ title, body, confirmLabel = "Confirm", danger = false, onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 bg-slate-900/30 flex items-center justify-center z-50" onClick={onCancel}>
      <div
        className="bg-white rounded-xl shadow-xl w-full max-w-sm p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-semibold text-slate-800 mb-1.5">{title}</h2>
        {body && <p className="text-sm text-slate-500 mb-5">{body}</p>}
        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="text-sm px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className={`text-sm px-3 py-1.5 rounded-lg text-white font-medium ${
              danger ? "bg-rose-600 hover:bg-rose-700" : "bg-indigo-600 hover:bg-indigo-700"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
