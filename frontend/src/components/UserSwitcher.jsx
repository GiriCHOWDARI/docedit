function initials(name) {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

const AVATAR_COLORS = {
  "alice@docedit.test": "bg-violet-500",
  "bob@docedit.test": "bg-amber-500",
  "priya@docedit.test": "bg-emerald-500",
};

export default function UserSwitcher({ users, currentUser, onSwitch }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-slate-400 hidden sm:inline">Viewing as</span>
      <div className="relative">
        <select
          value={currentUser?.email || ""}
          onChange={(e) => onSwitch(e.target.value)}
          className="appearance-none cursor-pointer bg-white border border-slate-200 rounded-full pl-9 pr-8 py-1.5 text-sm font-medium text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-400"
        >
          {users.map((u) => (
            <option key={u.email} value={u.email}>
              {u.name}
            </option>
          ))}
        </select>
        {currentUser && (
          <span
            className={`absolute left-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full ${
              AVATAR_COLORS[currentUser.email] || "bg-slate-400"
            } text-white text-[10px] font-bold flex items-center justify-center pointer-events-none`}
          >
            {initials(currentUser.name)}
          </span>
        )}
      </div>
    </div>
  );
}
