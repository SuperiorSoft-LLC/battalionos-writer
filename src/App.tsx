// SPDX-License-Identifier: Apache-2.0
// Writer: one document at a time. The editor owns the content; this component owns which file it is (ref, format, dirty)
// and the dialogs. Files go through the OS file API (doc.ts); recent files, the draft and the zoom through the app's store.
import { ExistsError, NotFoundError } from "@battalionos/app-api";
import { EditorContent, useEditor } from "@tiptap/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { bos } from "./bos";
import { nameOf, openDoc, readImage, refLabel, sameRef, saveDoc, type DocRef, type ExportFormat } from "./doc";
import { writerExtensions } from "./editor/extensions";
import { load } from "./editor/load";
import { describeError } from "./errors";
import { emptyDoc, EXTENSIONS, extOf, FORMAT_LABEL, formatOf, IMAGE_TYPES, withExt, type Format } from "./formats";
import {
  addRecent,
  clearDraft,
  loadDraft,
  loadZoom,
  recentFiles,
  removeRecent,
  saveDraft,
  saveZoom,
  type Draft,
  type Recent,
} from "./store";
import { ConfirmDialog, PromptDialog, UnsavedDialog } from "./ui/Dialog";
import { FileDialog } from "./ui/FileDialog";
import { FindBar } from "./ui/FindBar";
import { StatusBar, ZOOMS } from "./ui/StatusBar";
import { Toolbar } from "./ui/Toolbar";

/** Wait this long after the last edit before the draft is written to the store. */
const DRAFT_DELAY_MS = 1500;
const ALL_DOC_EXTS = Object.values(EXTENSIONS).flat();
const EXPORTS: { format: ExportFormat; ext: string; label: string }[] = [
  { format: "md", ext: "md", label: "Markdown (.md)" },
  { format: "html", ext: "html", label: "Web page (.html)" },
  { format: "docx", ext: "docx", label: "Word (.docx)" },
  { format: "txt", ext: "txt", label: "Plain text (.txt)" },
];
const LOSSY: Partial<Record<Format, string>> = {
  md: "Markdown keeps no alignment or underline.",
  txt: "Plain text keeps no formatting.",
};

type DialogState =
  | { kind: "open" }
  | { kind: "saveAs"; then?: () => void }
  | { kind: "export"; format: ExportFormat; ext: string }
  | { kind: "image" }
  | { kind: "link" }
  | { kind: "unsaved"; then: () => void }
  | { kind: "replace"; ref: DocRef; then: () => void }
  | null;

export function App() {
  const [ref, setRef] = useState<DocRef | null>(null);
  const [format, setFormat] = useState<Format>("bdoc");
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [find, setFind] = useState<null | "find" | "replace">(null);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [menu, setMenu] = useState<null | "recent" | "export">(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [zoom, setZoom] = useState(1);

  // The latest state for callbacks registered once (open-with, keys, the draft timer).
  const live = useRef({ ref, dirty, format });
  live.current = { ref, dirty, format };
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const editor = useEditor({
    extensions: writerExtensions(),
    content: emptyDoc(),
    editorProps: { attributes: { class: "prose", "aria-label": "Document", spellcheck: "true" } },
    onUpdate: ({ editor: e }) => {
      setDirty(true);
      if (draftTimer.current) clearTimeout(draftTimer.current);
      draftTimer.current = setTimeout(() => {
        saveDraft(bos, { ref: live.current.ref, doc: e.getJSON(), at: Date.now() }).then(
          (kept) => !kept && setNote("Too large to keep a draft: save to keep your changes."),
          () => undefined,
        );
      }, DRAFT_DELAY_MS);
    },
  });

  const flash = (text: string) => {
    setError(null);
    setNote(text);
  };
  const fail = (e: unknown) => setError(describeError(e));

  const settle = useCallback(async (next: DocRef | null, fmt: Format) => {
    if (draftTimer.current) clearTimeout(draftTimer.current);
    setRef(next);
    setFormat(fmt);
    setDirty(false);
    setDraft(null);
    await clearDraft(bos).catch(() => undefined);
    if (next) setRecent(await addRecent(bos, next));
  }, []);

  /** Run `action` now, or after the person saves or discards the unsaved changes. */
  const guard = useCallback((action: () => void) => {
    if (live.current.dirty) setDialog({ kind: "unsaved", then: action });
    else action();
  }, []);

  const newDoc = useCallback(() => {
    if (!editor) return;
    load(editor, { json: emptyDoc() });
    void settle(null, "bdoc");
    flash("New document");
  }, [editor, settle]);

  const openRef = useCallback(
    async (next: DocRef) => {
      if (!editor) return;
      setBusy(true);
      try {
        const { format: fmt, content } = await openDoc(bos, next);
        load(editor, content);
        await settle(next, fmt);
        flash(`Opened ${nameOf(next.path)}`);
      } catch (e) {
        fail(e);
        if (e instanceof NotFoundError) setRecent(await removeRecent(bos, next));
      } finally {
        setBusy(false);
      }
    },
    [editor, settle],
  );

  /** Write to `target`; `overwrite: false` asks before replacing another file. */
  const writeTo = useCallback(
    async (target: DocRef, opts: { overwrite: boolean; then?: () => void }) => {
      if (!editor) return;
      const fmt = formatOf(target.path);
      if (!fmt) return fail(new Error(`Choose a name ending in ${ALL_DOC_EXTS.map((e) => "." + e).join(", ")}.`));
      setBusy(true);
      try {
        await saveDoc(bos, target, editor, { overwrite: opts.overwrite });
        await settle(target, fmt);
        flash(`Saved ${nameOf(target.path)}${LOSSY[fmt] ? ". " + LOSSY[fmt] : ""}`);
        opts.then?.();
      } catch (e) {
        if (e instanceof ExistsError) setDialog({ kind: "replace", ref: target, then: () => void writeTo(target, { overwrite: true, then: opts.then }) });
        else fail(e);
      } finally {
        setBusy(false);
      }
    },
    [editor, settle],
  );

  const save = useCallback(
    (then?: () => void) => {
      const cur = live.current.ref;
      if (cur) void writeTo(cur, { overwrite: true, then });
      else setDialog({ kind: "saveAs", then });
    },
    [writeTo],
  );

  const exportTo = async (target: DocRef, fmt: ExportFormat, overwrite = false) => {
    if (!editor) return;
    setBusy(true);
    try {
      await saveDoc(bos, target, editor, { format: fmt, overwrite });
      flash(`Exported ${refLabel(target)}`);
    } catch (e) {
      if (e instanceof ExistsError) setDialog({ kind: "replace", ref: target, then: () => void exportTo(target, fmt, true) });
      else fail(e);
    } finally {
      setBusy(false);
    }
  };

  // Start: recent files, zoom, a draft left from last time; then files handed over by "Open with".
  useEffect(() => {
    if (!editor) return;
    recentFiles(bos).then(setRecent, () => undefined);
    loadZoom(bos).then((z) => z && setZoom(z), () => undefined);
    loadDraft(bos).then(setDraft, () => undefined);
    const off = bos.onOpenFile((path) => {
      const next = { root: "local", path };
      if (sameRef(next, live.current.ref) && !live.current.dirty) return;
      guard(() => void openRef(next));
    });
    return off;
  }, [editor, guard, openRef]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (live.current.dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const name = ref ? nameOf(ref.path) : "Untitled";
  useEffect(() => {
    document.title = `${dirty ? "• " : ""}${name} — Writer`;
  }, [name, dirty]);

  const changeZoom = useCallback((z: number) => {
    const next = Math.min(ZOOMS[ZOOMS.length - 1]!, Math.max(ZOOMS[0]!, Math.round(z * 100) / 100));
    setZoom(next);
    void saveZoom(bos, next).catch(() => undefined);
  }, []);

  // App shortcuts (the editor's own: Ctrl+B/I/U, Ctrl+Z/Y, lists, alignment, ...).
  useEffect(() => {
    const step = (dir: 1 | -1) => {
      const i = ZOOMS.findIndex((z) => z >= zoom);
      changeZoom(ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, (i < 0 ? ZOOMS.length - 1 : i) + dir))]!);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12" && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setDialog({ kind: "saveAs" });
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const k = e.key.toLowerCase();
      const act: Record<string, () => void> = {
        s: () => save(),
        o: () => guard(() => setDialog({ kind: "open" })),
        n: () => guard(newDoc),
        f: () => setFind("find"),
        h: () => setFind("replace"),
        k: () => setDialog({ kind: "link" }),
        "=": () => step(1),
        "+": () => step(1),
        "-": () => step(-1),
        "0": () => changeZoom(1),
      };
      const fn = act[k];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, guard, newDoc, zoom, changeZoom]);

  if (!editor) return <div className="state">Loading the editor…</div>;

  const startDir = ref ?? (recent[0] ? { root: recent[0].root, path: recent[0].path } : null);
  const baseName = name.replace(/\.[^.]+$/, "");

  return (
    <div className="app" aria-busy={busy}>
      <header className="menubar">
        <div className="file-actions" role="group" aria-label="File">
          <button title="New (Ctrl+N)" onClick={() => guard(newDoc)}>
            New
          </button>
          <button title="Open (Ctrl+O)" onClick={() => guard(() => setDialog({ kind: "open" }))}>
            Open…
          </button>
          <div className="menu">
            <button aria-haspopup="menu" aria-expanded={menu === "recent"} onClick={() => setMenu(menu === "recent" ? null : "recent")}>
              Recent ▾
            </button>
            {menu === "recent" && (
              <ul className="menu-list" role="menu" onMouseLeave={() => setMenu(null)}>
                {!recent.length && <li className="menu-empty">No recent files</li>}
                {recent.map((r) => (
                  <li key={r.root + ":" + r.path} role="none">
                    <button
                      role="menuitem"
                      title={refLabel(r)}
                      onClick={() => {
                        setMenu(null);
                        guard(() => void openRef({ root: r.root, path: r.path }));
                      }}
                    >
                      {nameOf(r.path)} <span className="muted">{refLabel(r)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button title="Save (Ctrl+S)" onClick={() => save()}>
            Save
          </button>
          <button title="Save As (F12)" onClick={() => setDialog({ kind: "saveAs" })}>
            Save As…
          </button>
          <div className="menu">
            <button aria-haspopup="menu" aria-expanded={menu === "export"} onClick={() => setMenu(menu === "export" ? null : "export")}>
              Export ▾
            </button>
            {menu === "export" && (
              <ul className="menu-list" role="menu" onMouseLeave={() => setMenu(null)}>
                {EXPORTS.map((x) => (
                  <li key={x.format} role="none">
                    <button
                      role="menuitem"
                      onClick={() => {
                        setMenu(null);
                        setDialog({ kind: "export", format: x.format, ext: x.ext });
                      }}
                    >
                      {x.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="doc-title" title={ref ? refLabel(ref) : "Not saved yet"}>
          {name}
          {dirty && <span className="dirty" aria-label="unsaved changes"> •</span>}
        </div>
      </header>

      <Toolbar editor={editor} onLink={() => setDialog({ kind: "link" })} onImage={() => setDialog({ kind: "image" })} onFind={() => setFind("find")} />
      {find && <FindBar editor={editor} replace={find === "replace"} onClose={() => setFind(null)} />}

      {error && (
        <div className="banner error" role="alert">
          {error}
          <button aria-label="Dismiss" onClick={() => setError(null)}>
            ✕
          </button>
        </div>
      )}
      {draft && (
        <div className="banner" role="status">
          Unsaved changes{draft.ref ? ` to ${nameOf(draft.ref.path)}` : ""} from {new Date(draft.at).toLocaleString()} were kept.
          <button
            onClick={() => {
              load(editor, { json: draft.doc });
              setRef(draft.ref);
              setFormat((draft.ref && formatOf(draft.ref.path)) || "bdoc");
              setDirty(true);
              setDraft(null);
            }}
          >
            Restore
          </button>
          <button
            onClick={() => {
              setDraft(null);
              void clearDraft(bos);
            }}
          >
            Discard
          </button>
        </div>
      )}

      <main className="canvas" onMouseDown={(e) => e.target === e.currentTarget && editor.commands.focus("end")}>
        <div className="page" style={{ zoom }}>
          <EditorContent editor={editor} />
        </div>
      </main>

      <StatusBar editor={editor} format={FORMAT_LABEL[format]} note={busy ? "Working…" : note} zoom={zoom} onZoom={changeZoom} />

      {dialog?.kind === "open" && (
        <FileDialog
          bos={bos}
          mode="open"
          title="Open"
          extensions={ALL_DOC_EXTS}
          start={startDir}
          onCancel={() => setDialog(null)}
          onChoose={(r) => {
            setDialog(null);
            void openRef(r);
          }}
        />
      )}
      {dialog?.kind === "saveAs" && (
        <FileDialog
          bos={bos}
          mode="save"
          title="Save As"
          extensions={ALL_DOC_EXTS}
          start={startDir}
          suggestedName={ref ? name : "Untitled.bdoc"}
          onCancel={() => setDialog(null)}
          onChoose={(r) => {
            const then = dialog.then;
            setDialog(null);
            const target = extOf(r.path) ? r : { ...r, path: withExt(r.path, "bdoc") };
            void writeTo(target, { overwrite: sameRef(target, ref), then });
          }}
        />
      )}
      {dialog?.kind === "export" && (
        <FileDialog
          bos={bos}
          mode="save"
          title={`Export as ${dialog.ext.toUpperCase()}`}
          okLabel="Export"
          extensions={[dialog.ext]}
          start={startDir}
          suggestedName={`${baseName}.${dialog.ext}`}
          onCancel={() => setDialog(null)}
          onChoose={(r) => {
            const { format: fmt, ext } = dialog;
            setDialog(null);
            void exportTo(extOf(r.path) === ext ? r : { ...r, path: withExt(r.path, ext) }, fmt);
          }}
        />
      )}
      {dialog?.kind === "image" && (
        <FileDialog
          bos={bos}
          mode="open"
          title="Insert image"
          okLabel="Insert"
          extensions={Object.keys(IMAGE_TYPES)}
          start={startDir}
          onCancel={() => setDialog(null)}
          onChoose={async (r) => {
            setDialog(null);
            const mime = IMAGE_TYPES[extOf(r.path)];
            if (!mime) return fail(new Error("Choose a PNG, JPEG, GIF, WebP, BMP or SVG image."));
            try {
              editor.chain().focus().setImage({ src: await readImage(bos, r, mime), alt: nameOf(r.path) }).run();
            } catch (e) {
              fail(e);
            }
          }}
        />
      )}
      {dialog?.kind === "link" && (
        <PromptDialog
          title="Link"
          label="Address (leave empty to remove the link)"
          initial={String(editor.getAttributes("link").href ?? "")}
          onCancel={() => setDialog(null)}
          onOk={(url) => {
            setDialog(null);
            const c = editor.chain().focus().extendMarkRange("link");
            (url.trim() ? c.setLink({ href: url.trim() }) : c.unsetLink()).run();
          }}
        />
      )}
      {dialog?.kind === "unsaved" && (
        <UnsavedDialog
          name={name}
          onCancel={() => setDialog(null)}
          onDiscard={() => {
            const then = dialog.then;
            setDialog(null);
            setDirty(false);
            live.current.dirty = false;
            then();
          }}
          onSave={() => {
            const then = dialog.then;
            setDialog(null);
            save(then);
          }}
        />
      )}
      {dialog?.kind === "replace" && (
        <ConfirmDialog
          title="Replace file?"
          text={`${refLabel(dialog.ref)} already exists. Replace it?`}
          okLabel="Replace"
          onCancel={() => setDialog(null)}
          onOk={() => {
            const then = dialog.then;
            setDialog(null);
            then();
          }}
        />
      )}
    </div>
  );
}
