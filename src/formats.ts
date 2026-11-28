// SPDX-License-Identifier: Apache-2.0
// The file formats Writer opens and saves, as pure functions over text (no OS calls here: see doc.ts).
//
//   .bdoc  Writer's own format: UTF-8 JSON {"format": "bdoc", "version": 1, "doc": <the TipTap/ProseMirror document>}.
//          Keeps everything the editor shows (alignment, task lists, tables, embedded images). README: "The .bdoc format".
//   .md    Markdown (GFM: tables, task lists, strikethrough). Alignment and underline are not kept.
//   .html  An HTML page; Writer saves a whole page (<!doctype html> ... <body>) and opens the body of any page.
//   .txt   Plain text: one paragraph per line; formatting is not kept.
import type { JSONContent } from "@tiptap/core";
import { marked } from "marked";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";

export type Format = "bdoc" | "md" | "html" | "txt";
/** What the editor can open: HTML or a TipTap JSON document. */
export type Content = { html: string } | { json: JSONContent };
/** The parts of an editor that saving reads (a TipTap `Editor` has them all). */
export interface DocSource {
  getHTML(): string;
  getJSON(): JSONContent;
  getText(opts?: { blockSeparator?: string }): string;
}

export const BDOC_VERSION = 1;
export const EXTENSIONS: Record<Format, string[]> = { bdoc: ["bdoc"], md: ["md", "markdown"], html: ["html", "htm"], txt: ["txt"] };
export const FORMAT_LABEL: Record<Format, string> = { bdoc: "Writer document", md: "Markdown", html: "HTML", txt: "Plain text" };
/** Images the Insert image dialog offers (from the OS root), with their mime type. */
export const IMAGE_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  svg: "image/svg+xml",
};

export function extOf(path: string): string {
  const name = path.split("/").pop() ?? "";
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/** The format of a path by its extension, or null when Writer does not open it. */
export function formatOf(path: string): Format | null {
  const ext = extOf(path);
  for (const f of Object.keys(EXTENSIONS) as Format[]) if (EXTENSIONS[f].includes(ext)) return f;
  return null;
}

/** `path` with its extension set to `ext` (added when it has none). */
export function withExt(path: string, ext: string): string {
  const cur = extOf(path);
  return (cur ? path.slice(0, -cur.length - 1) : path) + "." + ext;
}

export function emptyDoc(): JSONContent {
  return { type: "doc", content: [{ type: "paragraph" }] };
}

/** Text -> editor content. Throws a readable Error for a broken .bdoc. */
export function parse(format: Format, text: string): Content {
  switch (format) {
    case "bdoc": {
      let v: unknown;
      try {
        v = JSON.parse(text);
      } catch {
        throw new Error("This .bdoc file is not valid JSON.");
      }
      const o = v as { format?: unknown; version?: unknown; doc?: JSONContent };
      if (o?.format !== "bdoc" || typeof o.version !== "number" || o.doc?.type !== "doc")
        throw new Error("This is not a Writer document (.bdoc).");
      if (o.version > BDOC_VERSION) throw new Error(`This .bdoc was made by a newer Writer (version ${o.version}).`);
      return { json: o.doc };
    }
    case "txt": {
      const lines = text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
      return {
        json: {
          type: "doc",
          content: lines.map((l) => (l ? { type: "paragraph", content: [{ type: "text", text: l }] } : { type: "paragraph" })),
        },
      };
    }
    case "md":
      return { html: taskListsFromGfm(marked.parse(text, { gfm: true, async: false }) as string) };
    case "html":
      return { html: bodyOf(text) };
  }
}

/** Editor -> file text. (.docx is binary: see docx.ts.) */
export function serialize(format: Format, src: DocSource, title = "Document"): string {
  switch (format) {
    case "bdoc":
      return JSON.stringify({ format: "bdoc", version: BDOC_VERSION, doc: src.getJSON() }) + "\n";
    case "txt":
      return src.getText({ blockSeparator: "\n" }) + "\n";
    case "md":
      return toMarkdown(src.getHTML());
    case "html":
      return htmlPage(src.getHTML(), title);
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

export function htmlPage(body: string, title: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
body { font-family: system-ui, sans-serif; line-height: 1.5; max-width: 50rem; margin: 2rem auto; padding: 0 1rem; }
table { border-collapse: collapse; } td, th { border: 1px solid #999; padding: 4px 8px; vertical-align: top; }
blockquote { border-left: 3px solid #ccc; margin-left: 0; padding-left: 1rem; color: #444; }
pre { background: #f4f4f4; padding: .75rem; overflow-x: auto; } img { max-width: 100%; }
ul[data-type="taskList"] { list-style: none; padding-left: .5rem; } ul[data-type="taskList"] li { display: flex; gap: .5rem; }
</style>
</head>
<body>
${body}
</body>
</html>
`;
}

function parseHtml(html: string): Document {
  return new DOMParser().parseFromString(html, "text/html");
}

/** The body of a whole page; a fragment as is. */
function bodyOf(html: string): string {
  if (!/<(html|body|head)[\s>]/i.test(html)) return html;
  return parseHtml(html).body.innerHTML;
}

/** marked writes task items as `<li><input type="checkbox" checked disabled> text</li>`; TipTap reads data-type lists. */
function taskListsFromGfm(html: string): string {
  if (!html.includes('type="checkbox"')) return html;
  const doc = parseHtml(html);
  for (const ul of Array.from(doc.querySelectorAll("ul"))) {
    const items = Array.from(ul.children).filter((li) => li.tagName === "LI");
    const boxOf = (li: Element) =>
      Array.from(li.children).find((c) => c.tagName === "INPUT") ??
      Array.from(li.children).find((c) => c.tagName === "P")?.querySelector("input[type=checkbox]");
    if (!items.length || !items.every((li) => boxOf(li))) continue;
    ul.setAttribute("data-type", "taskList");
    for (const li of items) {
      const box = boxOf(li)!;
      li.setAttribute("data-type", "taskItem");
      li.setAttribute("data-checked", box.hasAttribute("checked") ? "true" : "false");
      box.remove();
    }
  }
  return doc.body.innerHTML;
}

let turndown: TurndownService | null = null;
function toMarkdown(html: string): string {
  if (!turndown) {
    const t = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-", emDelimiter: "_" });
    t.use(gfm);
    // TipTap's task item: <li data-type="taskItem" data-checked><label><input></label><div>content</div></li>
    t.addRule("taskItem", {
      filter: (n) => n.nodeName === "LI" && (n as HTMLElement).getAttribute("data-type") === "taskItem",
      replacement: (content, n) => {
        const checked = (n as HTMLElement).getAttribute("data-checked") === "true";
        return `- [${checked ? "x" : " "}] ${content.trim().replace(/\n+/g, "\n  ")}\n`;
      },
    });
    t.addRule("taskLabel", {
      filter: (n) => n.nodeName === "LABEL" && (n.parentNode as HTMLElement | null)?.getAttribute?.("data-type") === "taskItem",
      replacement: () => "",
    });
    // A paragraph inside a table cell stays on the cell's line.
    t.addRule("cellParagraph", {
      filter: (n) => n.nodeName === "P" && /^(TD|TH)$/.test(n.parentNode?.nodeName ?? ""),
      replacement: (content, n) => (n.previousSibling ? " " : "") + content.trim(),
    });
    t.addRule("underline", { filter: ["u"], replacement: (c) => c });
    turndown = t;
  }
  // The GFM table rule needs the header row first in the table: drop TipTap's <colgroup> (column widths) before it.
  if (html.includes("<colgroup")) {
    const doc = parseHtml(html);
    doc.querySelectorAll("colgroup").forEach((c) => c.remove());
    html = doc.body.innerHTML;
  }
  return turndown.turndown(html).trim() + "\n";
}
