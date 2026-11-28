// SPDX-License-Identifier: Apache-2.0
// The one client of this page. Under BattalionOS it talks to the OS; in a plain browser (`pnpm dev`) it runs on the
// package's local backend: an in-memory file tree with a few sample documents, and the store kept in localStorage.
import { connect } from "@battalionos/app-api";
import { SAMPLE_FILES } from "./samples";

export const bos = connect({
  local: {
    files: SAMPLE_FILES,
    storage: typeof localStorage === "undefined" ? undefined : localStorage,
    storageKey: "writer",
    appId: "writer",
  },
});
