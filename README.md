# Writer for BattalionOS

A word processor for [BattalionOS](https://github.com/SuperiorSoft-LLC): headings, lists, task lists, tables, images, links,
alignment, find and replace, on a page-like layout with zoom. Opens and saves `.bdoc`, Markdown, plain text and HTML through
the OS's file API, and exports Markdown, HTML and Word (`.docx`).

**This is an example third-party app.** It is built the way anyone outside the BattalionOS repo would build one: a page-only
React + Vite app from the `templates/page-app` template, talking to the OS only through the public client
`@battalionos/app-api` and the documented `os_fs_*`, `os_store_*` and open-with calls. It uses no private OS shortcuts.
The editor is [TipTap](https://tiptap.dev) (ProseMirror), MIT packages only: no TipTap Pro extensions.

## Features

- **Formatting:** paragraph styles (Normal, Heading 1–4), bold, italic, underline, strikethrough, inline code, links,
  bulleted / numbered / task lists, quotes, code blocks, horizontal lines, left / center / right / justify alignment.
- **Tables:** insert a 3×3 table with a header row; add or delete rows and columns, delete the table (the table buttons show
  while the cursor is in one).
- **Images** from the OS's files (Insert image): PNG, JPEG, GIF, WebP, BMP, SVG, embedded in the document so it travels with it.
- **Find and replace** (Ctrl+F, Ctrl+H): every match highlighted, next / previous, match case, replace, replace all (one undo step).
- **Undo / redo**, word and character count, zoom 50–200% (kept between runs), a page-like layout, print-friendly.
- **Files:** New, Open… (a file browser over every root the OS offers, `bos.fs.roots()`: this device and any remote folder,
  or type a path), Save, Save As… (asks before replacing a file; makes missing folders), Recent (the last 10, in the
  app's store).
- **Open with:** Writer declares `.bdoc`, `.md`, `.txt` and `.html` in `app.json` `fileTypes`, so Files (or any app) can hand
  it a file; `bos.onOpenFile` opens it, also one handed over before the page loaded.
- **Unsaved changes:** the title shows `•`; New, Open, Recent and Open with ask **Save / Don't save / Cancel** first, and
  closing the page warns. A draft is autosaved to the app's store (`os_store`) 1.5 s after each edit and offered back
  (**Restore / Discard**) at the next start. A draft larger than the store limit (big embedded images) is not kept, and the
  status bar says so.
- **Export:** Markdown, HTML (a whole page), Word (`.docx`), plain text. Export writes a copy; the open document stays as it is.

### Keyboard

| Keys | Does |
|---|---|
| Ctrl+N, Ctrl+O, Ctrl+S, F12 | New, Open, Save, Save As |
| Ctrl+F, Ctrl+H | Find, Find and replace (Enter / Shift+Enter: next / previous; Esc closes) |
| Ctrl+K | Link |
| Ctrl+Z, Ctrl+Y (Ctrl+Shift+Z) | Undo, Redo |
| Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+Shift+S, Ctrl+E | Bold, italic, underline, strikethrough, inline code |
| Ctrl+Alt+0…4 | Normal text, Heading 1–4 (Ctrl+Alt+1 … ) |
| Ctrl+Shift+7 / 8 / 9 | Numbered, bulleted, task list |
| Ctrl+Shift+B, Ctrl+Alt+C | Quote, code block |
| Ctrl+Shift+L / E / R / J | Align left, center, right, justify |
| Ctrl+= / Ctrl+- / Ctrl+0 | Zoom in, out, 100% |

Markdown shortcuts work as you type too: `# ` heading, `- ` list, `1. ` numbered, `[ ] ` task, `> ` quote, ```` ``` ```` code.

Permissions (`app.json`): `files.read`, `files.write`. Nothing else. (The OS's native picker, `files.user`, is not used: it
answers device paths outside the OS root, which the file API does not accept.)

## The formats

| Extension | Opens | Saves | Keeps |
|---|---|---|---|
| `.bdoc` | yes | yes | everything (Writer's own format) |
| `.md`, `.markdown` | yes (GFM) | yes | headings, marks, links, lists, task lists, tables, code, quotes, images; not alignment or underline |
| `.html`, `.htm` | yes (the page's body) | yes (a whole page) | everything shown |
| `.txt` | yes (a paragraph per line) | yes | text only |
| `.docx` | no | export only | headings, marks, links, lists, task lists (☐ ☑), quotes, code, tables, embedded PNG/JPEG/GIF/BMP images, alignment |

Saving to Markdown or plain text says in the status bar what the format does not keep.

### The .bdoc format

A `.bdoc` file is UTF-8 JSON:

```json
{ "format": "bdoc", "version": 1, "doc": { "type": "doc", "content": [ ... ] } }
```

`doc` is the editor's document as TipTap / ProseMirror JSON (the node and mark names of the extensions in
[src/editor/extensions.ts](src/editor/extensions.ts)). Images are embedded as `data:` URLs. A reader refuses a file whose
`format` is not `"bdoc"` or whose `version` is newer than it knows; a new version is only for a change old readers cannot
read. Mime type: `application/vnd.battalionos.bdoc+json`.

### Word (.docx)

Export uses [`docx`](https://github.com/dolanmiu/docx) (MIT), loaded only when you export. It is clean for everything in the
table above. Not done (follow-ups): **opening** `.docx` (needs a DOCX reader such as `mammoth`, BSD-2-Clause, which keeps
little formatting), WebP and SVG images in the Word file (written as a note), merged-cell widths.

## Build

Node 22 and pnpm 11.

```
pnpm install
pnpm dev          # http://127.0.0.1:5174 in a plain browser, on the package's in-memory local backend (no OS, no disk)
pnpm typecheck
pnpm test         # vitest on the local backend: open/edit/save round trips per format, find/replace, store, open-with, export, the packer
pnpm build        # dist-app/ = app.json + ui/
pnpm package      # out/: .bosapp per platform + .minisig, feed.json, catalog-entry.json, public.key
```

## Install it locally in BattalionOS

1. `pnpm build`, then `pnpm package`. Without `BOS_APP_SIGNING_KEY` in the environment the package is signed with a
   **throwaway key**: fine for trying it on your own machine, never for publishing.
2. In BattalionOS open the **Armory**, tab **Installed**, and choose **Install from folder…**. Pick this project folder
   (the Armory takes the `.bosapp` for your device from `out/`), or the `out/` or `dist-app/` folder. Or choose
   **Package file…** and pick `out/writer-0.1.0-windows-x86_64.bosapp`.
3. The Armory asks **Unsigned local app: install it only if you built it.** Confirm; Writer installs, marked **Local**.
4. In Files, right-click a `.md`, `.txt`, `.html` or `.bdoc` file, **Open with** → **Writer**.
5. To update: bump `version` in `app.json`, build and package again, and use **Reinstall from folder** on the app's page.

With live reload instead: keep `pnpm dev` running and start a BattalionOS dev build with
`scripts/bos-dev.ps1 -App <this folder>\dist-app -AppUrl http://127.0.0.1:5174` (from a BattalionOS checkout).

## How `@battalionos/app-api` is used

The package is not on npm yet, so it is **vendored**: `vendor/app-api/` is a copy of `packages/app-api` from the
BattalionOS repo (source commit in [vendor/app-api/VENDORED.md](vendor/app-api/VENDORED.md)), and `package.json` depends
on it with `"@battalionos/app-api": "link:./vendor/app-api"`. When the package is published, replace that with a version.

| Where | Calls |
|---|---|
| [src/doc.ts](src/doc.ts) | `fs.root(id).readText / readBytes / writeText / writeBytes / mkdir` |
| [src/ui/FileDialog.tsx](src/ui/FileDialog.tsx) | `fs.roots()`, `fs.root(id).listAll` |
| [src/store.ts](src/store.ts) | `store.get / set / delete` (recent files, draft, zoom) |
| [src/App.tsx](src/App.tsx) | `onOpenFile` |

## Layout

```
app.json                 id writer, permissions, fileTypes
src/App.tsx              the document (which file, format, dirty) and the dialogs
src/formats.ts           .bdoc / .md / .html / .txt <-> editor content (pure)
src/doc.ts               open / save through the OS file API
src/docx.ts              Word export
src/store.ts             recent files, draft, zoom (os_store)
src/editor/              TipTap extensions, find and replace
src/ui/                  toolbar, find bar, status bar, dialogs, file browser
test/                    vitest (jsdom + the app-api local backend)
scripts/                 package.mjs (pack + minisign), from the template
```

## Signing and releases

CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) only typechecks, tests and builds. There is no signing or
release step: a release needs the app's real signing key (`BOS_APP_SIGNING_KEY`), which is added later.

License: Apache-2.0 (`LICENSE`; LICENSE-FIX-1, owner decision 2026-12-06: apps are Apache-2.0, only the BattalionOS core is MPL-2.0). `vendor/` keeps the licence of the copy it vendored (Apache-2.0). Third-party: TipTap and ProseMirror (MIT), docx (MIT), marked (MIT), turndown and
turndown-plugin-gfm (MIT), React (MIT).
