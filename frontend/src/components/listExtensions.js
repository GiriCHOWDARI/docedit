// Tiptap's stock OrderedList node already carries a `type` attribute that maps
// directly onto the standard HTML <ol type="1|a|A|i|I"> values, which the
// backend's PDF exporter (reportlab) uses verbatim as its own `bulletType` --
// so ordered lists need no extension at all, just re-exporting.
export { OrderedList } from "@tiptap/extension-ordered-list";

// Bullet lists have no built-in style variant, so this adds one: a
// `bulletStyle` attribute (disc / circle / square) rendered as an inline
// `list-style-type` so the browser draws the matching marker, and persisted
// in the Tiptap JSON so the PDF/Markdown exporters can read it back too.
import { BulletList as StockBulletList } from "@tiptap/extension-bullet-list";

export const BulletList = StockBulletList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      bulletStyle: {
        default: "disc",
        parseHTML: (element) => {
          const style = element.getAttribute("style") || "";
          const match = style.match(/list-style-type:\s*(disc|circle|square)/i);
          return match ? match[1].toLowerCase() : "disc";
        },
        renderHTML: (attributes) => {
          if (!attributes.bulletStyle || attributes.bulletStyle === "disc") return {};
          return { style: `list-style-type: ${attributes.bulletStyle}` };
        },
      },
    };
  },
});
