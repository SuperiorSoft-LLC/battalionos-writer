// SPDX-License-Identifier: Apache-2.0
// OWNER-FIX-0217: Writer opens as a window inside the desktop, so the OS draws its minimize, maximize, pop-out and close.
// With no `ui.window.mode` the OS opens an app `fill` (full screen) with no title-bar controls.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("app.json window", () => {
  const w = JSON.parse(readFileSync("app.json", "utf8")).ui.window;
  it("opens windowed so the OS draws the window controls", () => {
    expect(w.mode).toBe("windowed");
  });
  it("does not opt out of the OS controls", () => {
    expect(w.chrome).toBeUndefined();
  });
});
