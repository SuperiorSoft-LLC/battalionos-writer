// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
// Writer's logic on the app-api's local backend (no OS): open, edit and save round trips for each format, find/replace,
// the store (recent files, draft), open-with, and the .docx export.
import { createBos, localTransport, NotFoundError, type Bos } from "@battalionos/app-api";
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { nameOf, openDoc, readImage, saveDoc, type DocRef } from "../src/doc";
import { imageSize, toDocx } from "../src/docx";
import { writerExtensions } from "../src/editor/extensions";
import { load } from "../src/editor/load";
import { findMatches, getFind } from "../src/editor/findReplace";
import { formatOf, parse, withExt } from "../src/formats";
import { addRecent, clearDraft, loadDraft, recentFiles, RECENT_MAX, saveDraft } from "../src/store";
import { SAMPLE_FILES } from "../src/samples";

// A 1x1 PNG.
const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const PNG = `data:image/png;base64,${PNG_B64}`;

const editors: Editor[] = [];
afterEach(() => editors.splice(0).forEach((e) => e.destroy()));

function newBos(files: Record<string, string> = SAMPLE_FILES, more: Parameters<typeof localTransport>[0] = {}): Bos {
  return createBos(localTransport({ files, appId: "writer", ...more }), "local");
}
function newEditor(): Editor {
  const e = new Editor({ extensions: writerExtensions() });
  editors.push(e);
  return e;
}
async function open(bos: Bos, path: string): Promise<Editor> {
  const e = newEditor();
  const { content } = await openDoc(bos, { root: "local", path });
  load(e, content);
  return e;
}
function types(doc: JSONContent): string[] {
  const out: string[] = [];
  const walk = (n: JSONContent) => {
    out.push(n.type!);
    n.content?.forEach(walk);
  };
  walk(doc);
  return out;
}
const local = (path: string): DocRef => ({ root: "local", path });

describe("formats", () => {
  it("knows the formats by extension", () => {
    expect(formatOf("a/b.bdoc")).toBe("bdoc");
    expect(formatOf("x.MD")).toBe("md");
    expect(formatOf("x.htm")).toBe("html");
    expect(formatOf("x.txt")).toBe("txt");
    expect(formatOf("x.docx")).toBeNull();
    expect(formatOf("README")).toBeNull();
    expect(withExt("a/b.md", "bdoc")).toBe("a/b.bdoc");
    expect(withExt("a/b", "html")).toBe("a/b.html");
  });
  it("refuses a broken or foreign .bdoc with a readable error", () => {
    expect(() => parse("bdoc", "{nope")).toThrow(/not valid JSON/);
    expect(() => parse("bdoc", '{"format":"other"}')).toThrow(/not a Writer document/);
    expect(() => parse("bdoc", '{"format":"bdoc","version":99,"doc":{"type":"doc"}}')).toThrow(/newer Writer/);
  });
});

describe("open, edit, save round trips", () => {
  it(".bdoc keeps everything: alignment, marks, task list, table, image", async () => {
    const bos = newBos({});
    const e = newEditor();
    e.commands.setContent(
      `<h1 style="text-align: center">Title</h1><p><u>under</u> <s>strike</s> <a href="https://example.org">link</a></p>
       <ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>done</p></li></ul>
       <table><tr><th><p>A</p></th></tr><tr><td><p>1</p></td></tr></table><img src="${PNG}" alt="dot">`,
    );
    const before = e.getJSON();
    await saveDoc(bos, local("Docs/full.bdoc"), e);
    const text = await bos.fs.readText("Docs/full.bdoc");
    expect(JSON.parse(text)).toMatchObject({ format: "bdoc", version: 1 });
    const again = await open(bos, "Docs/full.bdoc");
    expect(again.getJSON()).toEqual(before);
    expect(types(before)).toEqual(expect.arrayContaining(["heading", "taskList", "taskItem", "table", "tableHeader", "image"]));
    expect(before.content![0]!.attrs!.textAlign).toBe("center");
  });

  it(".md: opens GFM (task list, table), edits and saves Markdown back", async () => {
    const bos = newBos();
    const e = await open(bos, "Documents/Welcome.md");
    expect(types(e.getJSON())).toEqual(expect.arrayContaining(["heading", "taskList", "taskItem", "table", "tableHeader"]));
    e.commands.focus("end");
    e.commands.insertContent("<p>Added line</p>");
    await saveDoc(bos, local("Documents/Welcome.md"), e);
    const md = await bos.fs.readText("Documents/Welcome.md");
    expect(md).toMatch(/^# Welcome to Writer/);
    expect(md).toContain("**local backend**");
    expect(md).toContain("- [x] open a file");
    expect(md).toContain("- [ ] save it as `.bdoc`");
    expect(md).toMatch(/\| Format \| Keeps \|/);
    expect(md).toContain("Added line");
    const again = await open(bos, "Documents/Welcome.md");
    expect(again.getJSON()).toEqual(e.getJSON());
  });

  it(".html: saves a whole page and opens its body", async () => {
    const bos = newBos();
    const e = await open(bos, "Documents/page.html");
    expect(e.getHTML()).toContain("<h2>An HTML page</h2>");
    e.commands.setTextSelection(1);
    e.commands.insertContent("New ");
    await saveDoc(bos, local("Documents/page.html"), e);
    const html = await bos.fs.readText("Documents/page.html");
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain("<title>page</title>");
    expect(html).toContain("New An HTML page");
    const again = await open(bos, "Documents/page.html");
    expect(again.getJSON()).toEqual(e.getJSON());
  });

  it(".txt: one paragraph per line", async () => {
    const bos = newBos();
    const e = await open(bos, "Documents/notes.txt");
    expect(e.getJSON().content).toHaveLength(2);
    e.commands.focus("end");
    e.commands.splitBlock();
    e.commands.insertContent("Third line");
    await saveDoc(bos, local("Documents/notes.txt"), e);
    expect(await bos.fs.readText("Documents/notes.txt")).toBe("A plain text file.\nEach line is a paragraph.\nThird line\n");
  });

  it("Save As does not overwrite unless asked; a missing file is NotFoundError; an unknown type is refused", async () => {
    const bos = newBos();
    const e = await open(bos, "Documents/notes.txt");
    await expect(saveDoc(bos, local("Documents/page.html"), e, { overwrite: false })).rejects.toMatchObject({ code: "exists" });
    await saveDoc(bos, local("Documents/copy.md"), e, { overwrite: false });
    expect(await bos.fs.readText("Documents/copy.md")).toContain("Each line is a paragraph.");
    await expect(openDoc(bos, local("Documents/gone.bdoc"))).rejects.toBeInstanceOf(NotFoundError);
    await expect(openDoc(bos, local("Documents/x.pdf"))).rejects.toThrow(/does not open/);
  });

  it("reads an image under the root as a data URL", async () => {
    const bos = newBos({});
    await bos.fs.mkdir("Pictures");
    await bos.fs.writeBytes("Pictures/dot.png", Uint8Array.from(atob(PNG_B64), (c) => c.charCodeAt(0)));
    expect(await readImage(bos, local("Pictures/dot.png"), "image/png")).toBe(PNG);
  });
});

describe("find and replace", () => {
  it("finds across marks, case-insensitive by default, and replaces all in one undo step", () => {
    const e = newEditor();
    load(e, { html: "<p>Cat <b>ca</b>t cat.</p><p>CAT</p>" });
    expect(findMatches(e.state.doc, "cat", false)).toHaveLength(4);
    expect(findMatches(e.state.doc, "cat", true)).toHaveLength(2);
    e.commands.setFind("cat");
    expect(getFind(e.state).matches).toHaveLength(4);
    e.commands.findNext();
    expect(getFind(e.state).current).toBe(1);
    e.commands.replaceAll("dog");
    expect(e.getText({ blockSeparator: "\n" })).toBe("dog dog dog.\ndog");
    expect(getFind(e.state).matches).toHaveLength(0);
    e.commands.undo();
    expect(e.getText({ blockSeparator: "\n" })).toBe("Cat cat cat.\nCAT");
  });
  it("replaces the current match and moves on", () => {
    const e = newEditor();
    e.commands.setContent("<p>a b a b</p>");
    e.commands.setTextSelection(1);
    e.commands.setFind("b", true);
    expect(getFind(e.state).current).toBe(0);
    e.commands.replaceCurrent("X");
    expect(e.getText()).toBe("a X a b");
    expect(getFind(e.state).matches).toHaveLength(1);
    expect(getFind(e.state).current).toBe(0);
  });
});

describe("store", () => {
  it("keeps recent files newest first, without duplicates, at most RECENT_MAX", async () => {
    const bos = newBos({});
    for (let i = 0; i < RECENT_MAX + 3; i++) await addRecent(bos, local(`f${i}.md`), i);
    await addRecent(bos, local("f5.md"), 100);
    const list = await recentFiles(bos);
    expect(list).toHaveLength(RECENT_MAX);
    expect(list[0]).toMatchObject({ path: "f5.md" });
    expect(list.filter((r) => r.path === "f5.md")).toHaveLength(1);
  });
  it("keeps a draft and drops one over the store limit", async () => {
    const bos = newBos({}, { storeMaxBytes: 4096 });
    const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "draft" }] }] };
    expect(await saveDraft(bos, { ref: local("a.bdoc"), doc, at: 1 })).toBe(true);
    expect(await loadDraft(bos)).toMatchObject({ ref: local("a.bdoc"), doc });
    const big = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x".repeat(10000) }] }] };
    expect(await saveDraft(bos, { ref: null, doc: big, at: 2 })).toBe(false);
    expect(await loadDraft(bos)).toBeNull();
    await saveDraft(bos, { ref: null, doc, at: 3 });
    await clearDraft(bos);
    expect(await loadDraft(bos)).toBeNull();
  });
});

describe("open with", () => {
  it("a file handed to Writer arrives through onOpenFile and opens", async () => {
    const bos = newBos();
    const got: string[] = [];
    const off = bos.onOpenFile((p) => got.push(p));
    await bos.openWith("Documents/notes.txt", "writer");
    await new Promise((r) => setTimeout(r, 20));
    off();
    expect(got).toEqual(["Documents/notes.txt"]);
    const { format } = await openDoc(bos, local(got[0]!));
    expect(format).toBe("txt");
    expect(nameOf(got[0]!)).toBe("notes.txt");
  });
});

describe("export", () => {
  it("writes a .docx (a zip) with text, lists, a table and an image", async () => {
    const bos = newBos({});
    const e = newEditor();
    e.commands.setContent(
      `<h1>T</h1><p><b>b</b> <a href="https://x.org">l</a></p><ol><li><p>one</p><ul><li><p>sub</p></li></ul></li></ol>
       <ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>todo</p></li></ul>
       <blockquote><p>q</p></blockquote><pre><code>a\nb</code></pre><table><tr><td><p>1</p></td></tr></table><img src="${PNG}"><hr>`,
    );
    const size = await saveDoc(bos, local("out/doc.docx"), e, { format: "docx" });
    const bytes = await bos.fs.readBytes("out/doc.docx");
    expect(bytes.length).toBe(size);
    expect(String.fromCharCode(bytes[0]!, bytes[1]!)).toBe("PK");
    const direct = await toDocx(e.getJSON());
    expect(direct.length).toBeGreaterThan(1000);
  });
  it("exports Markdown and HTML from any document", async () => {
    const bos = newBos({});
    const e = newEditor();
    e.commands.setContent("<h2>Hi</h2><p><em>there</em></p>");
    await saveDoc(bos, local("x.md"), e, { format: "md" });
    await saveDoc(bos, local("x.html"), e, { format: "html" });
    expect(await bos.fs.readText("x.md")).toBe("## Hi\n\n_there_\n");
    expect(await bos.fs.readText("x.html")).toContain("<h2>Hi</h2><p><em>there</em></p>");
  });
  it("reads image sizes from their headers", () => {
    const png = Uint8Array.from(atob(PNG_B64), (c) => c.charCodeAt(0));
    expect(imageSize("png", png)).toEqual({ width: 1, height: 1 });
    const gif = new Uint8Array([71, 73, 70, 56, 57, 97, 3, 0, 2, 0, 0]);
    expect(imageSize("gif", gif)).toEqual({ width: 3, height: 2 });
  });
});
