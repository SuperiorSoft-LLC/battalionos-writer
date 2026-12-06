// SPDX-License-Identifier: Apache-2.0
// Open / Save As / Export / Insert image: a file browser over the OS's file roots (`bos.fs.roots()`), or a typed path.
// The OS's native picker (`files.user`) is not used: it answers device paths outside the OS root, which the file API refuses.
import type { Bos, FsEntry, FsRoot } from "@battalionos/app-api";
import { useEffect, useMemo, useState } from "react";
import type { DocRef } from "../doc";
import { describeError } from "../errors";
import { extOf } from "../formats";
import { Dialog } from "./Dialog";

export interface FileDialogProps {
  bos: Bos;
  mode: "open" | "save";
  title: string;
  /** Extensions listed (lowercase, no dot); folders are always listed. */
  extensions: string[];
  /** Where to start, and in save mode the proposed file name. */
  start?: DocRef | null;
  suggestedName?: string;
  okLabel?: string;
  onChoose: (ref: DocRef) => void;
  onCancel: () => void;
}

function parent(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}
function join(dir: string, name: string): string {
  return dir ? `${dir}/${name}` : name;
}
function clean(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
}

export function FileDialog(p: FileDialogProps) {
  const [roots, setRoots] = useState<FsRoot[]>([]);
  const [root, setRoot] = useState(p.start?.root ?? "local");
  const [dir, setDir] = useState(p.start ? parent(p.start.path) : "");
  const [entries, setEntries] = useState<FsEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(p.suggestedName ?? "");
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    p.bos.fs.roots().then(setRoots, () => setRoots([{ id: "local", label: "This device", kind: "local", writable: true, trash: true }]));
  }, [p.bos]);

  useEffect(() => {
    let live = true;
    setEntries(null);
    setError(null);
    setSelected(null);
    p.bos.fs
      .root(root === "local" ? undefined : root)
      .listAll(dir)
      .then(
        (list) => live && setEntries(list),
        (e) => live && setError(describeError(e)),
      );
    return () => {
      live = false;
    };
  }, [p.bos, root, dir]);

  const shown = useMemo(() => {
    const ok = new Set(p.extensions);
    return (entries ?? [])
      .filter((e) => e.kind === "dir" || ok.has(extOf(e.name)))
      .sort((a, b) => (a.kind === "dir" ? 0 : 1) - (b.kind === "dir" ? 0 : 1) || a.name.localeCompare(b.name));
  }, [entries, p.extensions]);

  const rootInfo = roots.find((r) => r.id === root);
  const readOnly = p.mode === "save" && rootInfo && !rootInfo.writable;
  const crumbs = dir ? dir.split("/") : [];

  const choose = (path: string) => p.onChoose({ root, path: clean(path) });
  const accept = () => {
    if (p.mode === "open") {
      if (selected) choose(join(dir, selected));
      else if (name.trim()) choose(name.includes("/") ? name : join(dir, name.trim()));
      return;
    }
    const n = name.trim();
    if (!n || readOnly) return;
    choose(n.includes("/") ? n : join(dir, n));
  };
  const canAccept = p.mode === "open" ? !!selected || !!name.trim() : !!name.trim() && !readOnly;

  return (
    <Dialog
      title={p.title}
      wide
      onCancel={p.onCancel}
      footer={
        <>
          <button onClick={p.onCancel}>Cancel</button>
          <button className="primary" disabled={!canAccept} onClick={accept}>
            {p.okLabel ?? (p.mode === "open" ? "Open" : "Save")}
          </button>
        </>
      }
    >
      <div className="fd">
        <nav className="fd-roots" aria-label="Places">
          {(roots.length ? roots : [{ id: "local", label: "This device", kind: "local" } as FsRoot]).map((r) => (
            <button
              key={r.id}
              className={r.id === root ? "fd-root active" : "fd-root"}
              aria-current={r.id === root}
              onClick={() => {
                setRoot(r.id);
                setDir("");
              }}
            >
              {r.label}
              {r.kind === "remote" && <span className="badge">remote</span>}
            </button>
          ))}
        </nav>
        <div className="fd-main">
          <div className="fd-crumbs" aria-label="Folder">
            <button onClick={() => setDir("")}>{rootInfo?.label ?? "Root"}</button>
            {crumbs.map((c, i) => (
              <span key={i}>
                {" / "}
                <button onClick={() => setDir(crumbs.slice(0, i + 1).join("/"))}>{c}</button>
              </span>
            ))}
          </div>
          <ul className="fd-list" role="listbox" aria-label="Files">
            {error && (
              <li className="fd-state error" role="alert">
                {error}
              </li>
            )}
            {!error && entries === null && <li className="fd-state">Loading…</li>}
            {!error && entries !== null && !shown.length && <li className="fd-state">Nothing here to open.</li>}
            {dir && !error && (
              <li>
                <button className="fd-entry" onClick={() => setDir(parent(dir))}>
                  ⬑ Up
                </button>
              </li>
            )}
            {shown.map((e) => (
              <li key={e.name} role="option" aria-selected={selected === e.name}>
                <button
                  className={selected === e.name ? "fd-entry selected" : "fd-entry"}
                  onClick={() => {
                    if (e.kind === "dir") setDir(join(dir, e.name));
                    else {
                      setSelected(e.name);
                      if (p.mode === "save") setName(e.name);
                    }
                  }}
                  onDoubleClick={() => e.kind !== "dir" && choose(join(dir, e.name))}
                >
                  <span aria-hidden>{e.kind === "dir" ? "📁" : "📄"}</span> {e.name}
                </button>
              </li>
            ))}
          </ul>
          <label className="field">
            {p.mode === "open" ? "Or type a path under this root" : "File name (or a path under this root)"}
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSelected(null);
              }}
              onKeyDown={(e) => e.key === "Enter" && accept()}
              placeholder={p.mode === "open" ? "Documents/letter.bdoc" : "Untitled.bdoc"}
            />
          </label>
          {readOnly && <p className="error">This place is read-only: choose another.</p>}
        </div>
      </div>
    </Dialog>
  );
}
