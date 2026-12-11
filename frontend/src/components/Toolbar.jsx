import { useState } from "react";

function Btn({ active, onClick, title, children }) {
  return (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`w-8 h-8 flex items-center justify-center rounded-md text-sm font-medium transition-colors ${
        active ? "bg-indigo-100 text-indigo-700" : "text-slate-600 hover:bg-slate-100"
      }`}
    >
      {children}
    </button>
  );
}

const BULLET_STYLES = [
  { value: "disc", label: "• Disc" },
  { value: "circle", label: "○ Circle" },
  { value: "square", label: "▪ Square" },
];

// Values match the standard HTML <ol type="..."> vocabulary, which the
// backend's PDF exporter maps straight onto reportlab's own bulletType.
const ORDERED_STYLES = [
  { value: "1", label: "1, 2, 3…" },
  { value: "a", label: "a, b, c…" },
  { value: "A", label: "A, B, C…" },
  { value: "i", label: "i, ii, iii…" },
  { value: "I", label: "I, II, III…" },
];

function ListStyleMenu({ options, current, onPick, onClose }) {
  return (
    <>
      <div className="fixed inset-0 z-10" onClick={onClose} />
      <div className="absolute left-0 top-9 z-20 bg-white border border-slate-200 rounded-lg shadow-lg py-1 w-28 text-sm">
        {options.map((opt) => (
          <button
            key={opt.value}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(opt.value)}
            className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 ${
              current === opt.value ? "text-indigo-700 font-medium" : "text-slate-600"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </>
  );
}

export default function Toolbar({ editor }) {
  const [bulletMenuOpen, setBulletMenuOpen] = useState(false);
  const [orderedMenuOpen, setOrderedMenuOpen] = useState(false);

  if (!editor) return null;

  const isBulletActive = editor.isActive("bulletList");
  const isOrderedActive = editor.isActive("orderedList");
  const bulletStyle = editor.getAttributes("bulletList").bulletStyle || "disc";
  const orderedType = editor.getAttributes("orderedList").type || "1";

  const pickBulletStyle = (value) => {
    setBulletMenuOpen(false);
    if (!isBulletActive) editor.chain().focus().toggleBulletList().run();
    editor.chain().focus().updateAttributes("bulletList", { bulletStyle: value }).run();
  };

  const pickOrderedStyle = (value) => {
    setOrderedMenuOpen(false);
    if (!isOrderedActive) editor.chain().focus().toggleOrderedList().run();
    editor.chain().focus().updateAttributes("orderedList", { type: value }).run();
  };

  return (
    <div className="flex items-center gap-0.5 px-2 py-1.5 border-b border-slate-200 bg-white sticky top-0 z-10 flex-wrap">
      <Btn title="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
        <span className="font-bold">B</span>
      </Btn>
      <Btn title="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <span className="italic">I</span>
      </Btn>
      <Btn title="Underline" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
        <span className="underline">U</span>
      </Btn>
      <div className="w-px h-5 bg-slate-200 mx-1" />
      <Btn title="Heading 1" active={editor.isActive("heading", { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>
        H1
      </Btn>
      <Btn title="Heading 2" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
        H2
      </Btn>
      <Btn title="Heading 3" active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
        H3
      </Btn>
      <div className="w-px h-5 bg-slate-200 mx-1" />

      <div className="relative flex items-center">
        <Btn title="Bullet list" active={isBulletActive} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          •≡
        </Btn>
        <button
          type="button"
          title="Bullet style"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setBulletMenuOpen((v) => !v)}
          className="w-4 h-8 flex items-center justify-center text-slate-400 hover:text-slate-600 text-[10px]"
        >
          ▾
        </button>
        {bulletMenuOpen && (
          <ListStyleMenu
            options={BULLET_STYLES}
            current={bulletStyle}
            onPick={pickBulletStyle}
            onClose={() => setBulletMenuOpen(false)}
          />
        )}
      </div>

      <div className="relative flex items-center">
        <Btn title="Numbered list" active={isOrderedActive} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          1.
        </Btn>
        <button
          type="button"
          title="Numbering style"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setOrderedMenuOpen((v) => !v)}
          className="w-4 h-8 flex items-center justify-center text-slate-400 hover:text-slate-600 text-[10px]"
        >
          ▾
        </button>
        {orderedMenuOpen && (
          <ListStyleMenu
            options={ORDERED_STYLES}
            current={orderedType}
            onPick={pickOrderedStyle}
            onClose={() => setOrderedMenuOpen(false)}
          />
        )}
      </div>
    </div>
  );
}
