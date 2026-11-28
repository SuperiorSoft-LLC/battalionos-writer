// SPDX-License-Identifier: Apache-2.0
// The one client of this page. Under BattalionOS it talks to the OS; in a plain browser (`pnpm dev`) it runs on the
// package's local backend: an in-memory file tree with a few sample documents, and the store kept in localStorage, unless
// the person connects to a file service first (FS-REMOTE-4, Connect.tsx: `setBos` swaps the client before App renders).
import { connect, type Bos } from "@battalionos/app-api";
import { SAMPLE_FILES } from "./samples";

export let bos: Bos = connect({
  local: {
    files: SAMPLE_FILES,
    storage: typeof localStorage === "undefined" ? undefined : localStorage,
    storageKey: "writer",
    appId: "writer",
  },
});

/** FS-REMOTE-4: the client every module uses from now on (set once, before App renders). */
export function setBos(client: Bos): void {
  bos = client;
}
