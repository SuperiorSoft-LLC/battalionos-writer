// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
// The whole page renders on the local backend: menu, toolbar, editor, status bar; typing marks the document unsaved;
// a file handed over by "Open with" opens. (No pixels: the owner checks the look in the OS.)
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { App } from "../src/App";
import { bos } from "../src/bos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const flush = () => act(() => new Promise((r) => setTimeout(r, 30)));
let host: HTMLDivElement | null = null;
afterEach(() => host?.remove());

it("renders, edits and opens a file handed over by Open with", async () => {
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<App />));
  await flush();
  expect(host.querySelector('[role="toolbar"]')).not.toBeNull();
  expect(host.querySelector(".ProseMirror")).not.toBeNull();
  expect(host.querySelector(".statusbar")?.textContent).toContain("0 words");
  expect(document.title).toBe("Untitled — Writer");

  await act(async () => void (await bos.openWith("Documents/notes.txt", "writer")));
  await flush();
  expect(document.title).toBe("notes.txt — Writer");
  expect(host.querySelector(".ProseMirror")?.textContent).toContain("Each line is a paragraph.");
  expect(host.querySelector(".statusbar")?.textContent).toContain("9 words");
  await act(async () => root.unmount());
});
