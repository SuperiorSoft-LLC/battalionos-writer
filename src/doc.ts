// SPDX-License-Identifier: Apache-2.0
// Opening and saving documents through the OS file API (`files.read`, `files.write`), on any root from `bos.fs.roots()`.
import { ExistsError, NotFoundError, type Bos, type FsApi } from "@battalionos/app-api";
import type { JSONContent } from "@tiptap/core";
import { formatOf, parse, serialize, type Content, type DocSource, type Format } from "./formats";

/** A file: the root id (`"local"` = the OS root) and a `/`-separated path under it. */
export interface DocRef {
  root: string;
  path: string;
}
export type ExportFormat = Format | "docx";

export function nameOf(path: string): string {
  return path.split("/").pop() || path;
}
export function sameRef(a: DocRef | null | undefined, b: DocRef | null | undefined): boolean {
  return !!a && !!b && a.root === b.root && a.path === b.path;
}
/** Display form: `path`, with the root id first when it is not the OS's own root. */
export function refLabel(ref: DocRef): string {
  return ref.root === "local" ? ref.path : `${ref.root}: ${ref.path}`;
}

function fsOf(bos: Bos, root: string) {
  return bos.fs.root(root === "local" ? undefined : root);
}

/** Read and parse a file. Throws for a type Writer does not open, and the API's typed errors (NotFoundError, ...). */
export async function openDoc(bos: Bos, ref: DocRef): Promise<{ format: Format; content: Content }> {
  const format = formatOf(ref.path);
  if (!format) throw new Error(`Writer does not open ${nameOf(ref.path)}: use .bdoc, .md, .txt or .html.`);
  const text = await fsOf(bos, ref.root).readText(ref.path);
  return { format, content: parse(format, text) };
}

/** Save the editor's document as `format` (by the path's extension when left out). `overwrite: false` refuses an existing
 *  file with ExistsError, for Save As to ask first. */
export async function saveDoc(
  bos: Bos,
  ref: DocRef,
  src: DocSource,
  opts: { format?: ExportFormat; overwrite?: boolean } = {},
): Promise<number> {
  const format = opts.format ?? formatOf(ref.path);
  if (!format) throw new Error(`Writer cannot save ${nameOf(ref.path)}: use .bdoc, .md, .txt or .html.`);
  const fs = fsOf(bos, ref.root);
  const overwrite = opts.overwrite ?? true;
  const title = nameOf(ref.path).replace(/\.[^.]+$/, "");
  let write: () => Promise<{ size: number }>;
  if (format === "docx") {
    // Loaded on first use: the Word writer is most of the page's size.
    const bytes = await (await import("./docx")).toDocx(src.getJSON() as JSONContent, title);
    write = () => fs.writeBytes(ref.path, bytes, { overwrite });
  } else {
    const text = serialize(format, src, title);
    write = () => fs.writeText(ref.path, text, { overwrite });
  }
  try {
    return (await write()).size;
  } catch (e) {
    // Save As into a folder that is not there yet: make it, then write.
    if (!(e instanceof NotFoundError) || !ref.path.includes("/")) throw e;
    await mkdirs(fs, ref.path.slice(0, ref.path.lastIndexOf("/")));
    return (await write()).size;
  }
}

/** Make `dir` and any missing parents (`os_fs_mkdir` makes one folder). */
async function mkdirs(fs: FsApi, dir: string): Promise<void> {
  const parts = dir.split("/").filter(Boolean);
  for (let i = 1; i <= parts.length; i++) {
    try {
      await fs.mkdir(parts.slice(0, i).join("/"));
    } catch (e) {
      if (!(e instanceof ExistsError)) throw e;
    }
  }
}

/** An image under the root as a data: URL (embedded, so a saved document carries it). */
export async function readImage(bos: Bos, ref: DocRef, mime: string): Promise<string> {
  const bytes = await fsOf(bos, ref.root).readBytes(ref.path);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(s)}`;
}
