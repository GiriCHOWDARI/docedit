"""Helpers to convert between plain text / Markdown and Tiptap (ProseMirror) JSON,
and back out to Markdown/PDF for export."""
import io
import json
import re

import docx as docx_lib
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, ListFlowable, ListItem


def text_to_tiptap_json(text: str) -> str:
    """Turn plain .txt content into a simple Tiptap doc: one paragraph per line."""
    lines = text.splitlines() or [""]
    content = []
    for line in lines:
        if line.strip() == "":
            content.append({"type": "paragraph"})
        else:
            content.append({"type": "paragraph", "content": [{"type": "text", "text": line}]})
    if not content:
        content = [{"type": "paragraph"}]
    return json.dumps({"type": "doc", "content": content})


_HEADING_RE = re.compile(r"^(#{1,6})\s+(.*)$")
_BULLET_RE = re.compile(r"^[-*]\s+(.*)$")
_NUMBERED_RE = re.compile(r"^\d+\.\s+(.*)$")


def markdown_to_tiptap_json(md: str) -> str:
    """Very small Markdown -> Tiptap JSON converter covering headings, bullet/numbered
    lists and paragraphs, which is enough for an imported draft to be immediately editable."""
    lines = md.splitlines()
    content = []
    i = 0
    while i < len(lines):
        line = lines[i]
        heading_match = _HEADING_RE.match(line)
        if heading_match:
            level = len(heading_match.group(1))
            text = heading_match.group(2).strip()
            content.append({
                "type": "heading",
                "attrs": {"level": min(level, 3)},
                "content": [{"type": "text", "text": text}] if text else [],
            })
            i += 1
            continue

        if _BULLET_RE.match(line):
            items = []
            while i < len(lines) and _BULLET_RE.match(lines[i]):
                item_text = _BULLET_RE.match(lines[i]).group(1).strip()
                items.append({
                    "type": "listItem",
                    "content": [{"type": "paragraph", "content": [{"type": "text", "text": item_text}]}],
                })
                i += 1
            content.append({"type": "bulletList", "content": items})
            continue

        if _NUMBERED_RE.match(line):
            items = []
            while i < len(lines) and _NUMBERED_RE.match(lines[i]):
                item_text = _NUMBERED_RE.match(lines[i]).group(1).strip()
                items.append({
                    "type": "listItem",
                    "content": [{"type": "paragraph", "content": [{"type": "text", "text": item_text}]}],
                })
                i += 1
            content.append({"type": "orderedList", "content": items})
            continue

        if line.strip() == "":
            content.append({"type": "paragraph"})
        else:
            content.append({"type": "paragraph", "content": [{"type": "text", "text": line}]})
        i += 1

    if not content:
        content = [{"type": "paragraph"}]
    return json.dumps({"type": "doc", "content": content})


def _inline_text(node) -> str:
    text = node.get("text", "")
    marks = {m.get("type") for m in node.get("marks", [])}
    if "bold" in marks:
        text = f"**{text}**"
    if "italic" in marks:
        text = f"*{text}*"
    if "underline" in marks:
        text = f"<u>{text}</u>"
    return text


def tiptap_json_to_markdown(content_json: str) -> str:
    """Serialize Tiptap JSON back out to Markdown for the export stretch feature."""
    try:
        doc = json.loads(content_json)
    except (json.JSONDecodeError, TypeError):
        return ""

    lines = []
    for node in doc.get("content", []):
        node_type = node.get("type")
        if node_type == "heading":
            level = node.get("attrs", {}).get("level", 1)
            text = "".join(_inline_text(n) for n in node.get("content", []))
            lines.append(f"{'#' * level} {text}")
        elif node_type == "paragraph":
            text = "".join(_inline_text(n) for n in node.get("content", []))
            lines.append(text)
        elif node_type == "bulletList":
            for item in node.get("content", []):
                for p in item.get("content", []):
                    text = "".join(_inline_text(n) for n in p.get("content", []))
                    lines.append(f"- {text}")
        elif node_type == "orderedList":
            for idx, item in enumerate(node.get("content", []), start=1):
                for p in item.get("content", []):
                    text = "".join(_inline_text(n) for n in p.get("content", []))
                    lines.append(f"{idx}. {text}")
        else:
            lines.append("")
    return "\n".join(lines) + "\n"


_DOCX_HEADING_LEVEL_RE = re.compile(r"[Hh]eading\s*(\d)")


def _docx_paragraph_marks(paragraph):
    """Build Tiptap text nodes from a docx paragraph's runs, keeping bold/italic/
    underline per-run (a single paragraph can mix styled and plain runs)."""
    nodes = []
    for run in paragraph.runs:
        if not run.text:
            continue
        marks = []
        if run.bold:
            marks.append({"type": "bold"})
        if run.italic:
            marks.append({"type": "italic"})
        if run.underline:
            marks.append({"type": "underline"})
        node = {"type": "text", "text": run.text}
        if marks:
            node["marks"] = marks
        nodes.append(node)
    return nodes


def docx_to_tiptap_json(file_bytes: bytes) -> str:
    """Convert an uploaded .docx file into Tiptap JSON: headings (by Word style),
    bullet/numbered lists (by Word's own list numbering format), and paragraphs
    with bold/italic/underline preserved. Tables and images are not carried over
    -- out of scope for this app's document model, same as the Markdown importer."""
    document = docx_lib.Document(io.BytesIO(file_bytes))
    content = []
    list_items = []  # buffered consecutive list paragraphs
    list_type = None  # "bulletList" | "orderedList"

    def flush_list():
        nonlocal list_items, list_type
        if list_items:
            content.append({"type": list_type, "content": list_items})
        list_items = []
        list_type = None

    for para in document.paragraphs:
        style_name = (para.style.name if para.style else "") or ""
        heading_match = _DOCX_HEADING_LEVEL_RE.match(style_name)
        text_nodes = _docx_paragraph_marks(para)

        is_list = False
        this_list_type = None
        style_lower = style_name.lower()
        if "list bullet" in style_lower:
            is_list, this_list_type = True, "bulletList"
        elif "list number" in style_lower:
            is_list, this_list_type = True, "orderedList"
        else:
            # Lists typed directly via Word's ribbon (not one of docx's named
            # "List Bullet"/"List Number" styles) usually keep the generic "List
            # Paragraph" style but carry direct numbering (w:numPr) instead --
            # that's the fallback signal for those.
            try:
                numPr = para._p.find(
                    ".//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}numPr"
                )
                if numPr is not None:
                    is_list = True
                    # No reliable bullet-vs-numbered signal without reading
                    # numbering.xml's abstractNum definitions; default to bullets,
                    # which is the far more common case for ribbon-typed lists.
                    this_list_type = "bulletList"
            except Exception:
                is_list = False

        if heading_match:
            flush_list()
            level = min(int(heading_match.group(1)), 3)
            content.append({
                "type": "heading",
                "attrs": {"level": level},
                "content": text_nodes,
            })
        elif is_list:
            if list_type and list_type != this_list_type:
                flush_list()
            list_type = this_list_type
            list_items.append({
                "type": "listItem",
                "content": [{"type": "paragraph", "content": text_nodes}] if text_nodes else [{"type": "paragraph"}],
            })
        else:
            flush_list()
            if text_nodes:
                content.append({"type": "paragraph", "content": text_nodes})
            else:
                content.append({"type": "paragraph"})

    flush_list()
    if not content:
        content = [{"type": "paragraph"}]
    return json.dumps({"type": "doc", "content": content})


_PDF_STYLES = getSampleStyleSheet()
_PDF_BODY = ParagraphStyle("DocEditBody", parent=_PDF_STYLES["Normal"], fontSize=11, leading=15, spaceAfter=8)
_PDF_HEADINGS = {
    1: ParagraphStyle("DocEditH1", parent=_PDF_STYLES["Heading1"], fontSize=20, leading=24, spaceBefore=12, spaceAfter=8),
    2: ParagraphStyle("DocEditH2", parent=_PDF_STYLES["Heading2"], fontSize=16, leading=20, spaceBefore=10, spaceAfter=6),
    3: ParagraphStyle("DocEditH3", parent=_PDF_STYLES["Heading3"], fontSize=13, leading=17, spaceBefore=8, spaceAfter=4),
}
# Tiptap's orderedList "type" attribute already uses the standard HTML
# <ol type="1|a|A|i|I"> vocabulary, which is the exact same vocabulary reportlab's
# ListFlowable(bulletType=...) expects -- so it's passed straight through, no
# translation needed. Valid values, for defensive validation only:
_VALID_ORDERED_TYPES = {"1", "a", "A", "i", "I"}

# Deliberate scope cut: reportlab's base-14 fonts (no embedded font file in this
# project) can only render glyphs in the WinAnsi charset, which has the plain
# "bulletchar" (.) but not the circle/square glyphs reportlab names "circle" and
# "square" -- those render as blank boxes. Rather than ship broken PDF glyphs,
# every bullet style still renders as the standard bullet in PDF exports; the
# disc/circle/square choice is a live-editor (web) distinction only.


def _inline_html(node) -> str:
    """Like _inline_text, but emits reportlab's small HTML-subset markup instead
    of Markdown, since Paragraph flowables render that subset directly."""
    text = (node.get("text", "") or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    marks = {m.get("type") for m in node.get("marks", [])}
    if "bold" in marks:
        text = f"<b>{text}</b>"
    if "italic" in marks:
        text = f"<i>{text}</i>"
    if "underline" in marks:
        text = f"<u>{text}</u>"
    return text


def tiptap_json_to_pdf_bytes(content_json: str, title: str = "Document") -> bytes:
    """Render Tiptap JSON to a PDF using reportlab (free, no external service)."""
    try:
        doc = json.loads(content_json)
    except (json.JSONDecodeError, TypeError):
        doc = {"content": []}

    buf = io.BytesIO()
    pdf = SimpleDocTemplate(
        buf, pagesize=LETTER,
        topMargin=inch, bottomMargin=inch, leftMargin=inch, rightMargin=inch,
        title=title,
    )
    flowables = [Paragraph(_escape(title), _PDF_HEADINGS[1]), Spacer(1, 12)]

    for node in doc.get("content", []):
        node_type = node.get("type")
        if node_type == "heading":
            level = min(node.get("attrs", {}).get("level", 1), 3)
            text = "".join(_inline_html(n) for n in node.get("content", []))
            flowables.append(Paragraph(text or "&nbsp;", _PDF_HEADINGS[level]))
        elif node_type == "paragraph":
            text = "".join(_inline_html(n) for n in node.get("content", []))
            flowables.append(Paragraph(text or "&nbsp;", _PDF_BODY))
        elif node_type in ("bulletList", "orderedList"):
            attrs = node.get("attrs", {})
            items = []
            for item in node.get("content", []):
                for p in item.get("content", []):
                    text = "".join(_inline_html(n) for n in p.get("content", []))
                    items.append(ListItem(Paragraph(text or "&nbsp;", _PDF_BODY)))
            if node_type == "orderedList":
                ordered_type = attrs.get("type") or "1"
                if ordered_type not in _VALID_ORDERED_TYPES:
                    ordered_type = "1"
                list_kwargs = {"bulletType": ordered_type, "start": attrs.get("start", 1)}
            else:
                list_kwargs = {"bulletType": "bullet"}
            flowables.append(ListFlowable(items, **list_kwargs))

    pdf.build(flowables)
    return buf.getvalue()


def _escape(text: str) -> str:
    return (text or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
