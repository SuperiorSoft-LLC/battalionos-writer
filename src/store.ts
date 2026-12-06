// SPDX-License-Identifier: Apache-2.0
// What Writer keeps in its own store (`os_store`, no permission): the recent files, the autosaved draft, the zoom.
import { TooLargeError, type Bos } from "@battalionos/app-api";
import type { JSONContent } from "@tiptap/core";
import { sameRef, type DocRef } from "./doc";

/** How many recent files the Open menu lists. */
export const RECENT_MAX = 10;
const RECENT = "recent";
const DRAFT = "draft";
const ZOOM = "zoom";

export interface Recent extends DocRef {
  at: number;
}
/** The unsaved state of the open document: restored after a crash or a closed window. */
export interface Draft {
  ref: DocRef | null;
  doc: JSONContent;
  at: number;
}

export async function recentFiles(bos: Bos): Promise<Recent[]> {
  const v = await bos.store.get<Recent[]>(RECENT);
  return Array.isArray(v) ? v.filter((r) => r && typeof r.path === "string" && typeof r.root === "string") : [];
}

/** Put `ref` first in the recent list. */
export async function addRecent(bos: Bos, ref: DocRef, now = Date.now()): Promise<Recent[]> {
  const list = [{ root: ref.root, path: ref.path, at: now }, ...(await recentFiles(bos)).filter((r) => !sameRef(r, ref))].slice(0, RECENT_MAX);
  await bos.store.set(RECENT, list);
  return list;
}

export async function removeRecent(bos: Bos, ref: DocRef): Promise<Recent[]> {
  const list = (await recentFiles(bos)).filter((r) => !sameRef(r, ref));
  await bos.store.set(RECENT, list);
  return list;
}

export async function loadDraft(bos: Bos): Promise<Draft | null> {
  const d = await bos.store.get<Draft>(DRAFT);
  return d && d.doc?.type === "doc" ? d : null;
}

/** Keep the draft. False when it is over the store's size limit (a document with large images): it is not kept then. */
export async function saveDraft(bos: Bos, draft: Draft): Promise<boolean> {
  try {
    await bos.store.set(DRAFT, draft);
    return true;
  } catch (e) {
    if (e instanceof TooLargeError) {
      await bos.store.delete(DRAFT);
      return false;
    }
    throw e;
  }
}

export async function clearDraft(bos: Bos): Promise<void> {
  await bos.store.delete(DRAFT);
}

export async function loadZoom(bos: Bos): Promise<number | null> {
  const z = await bos.store.get<number>(ZOOM);
  return typeof z === "number" ? z : null;
}
export async function saveZoom(bos: Bos, zoom: number): Promise<void> {
  await bos.store.set(ZOOM, zoom);
}
