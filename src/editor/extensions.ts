// SPDX-License-Identifier: Apache-2.0
// The editor's extensions: one list, used by the page and by the tests. MIT TipTap packages only (no TipTap Pro).
import type { Extensions } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import { FindReplace } from "./findReplace";

export function writerExtensions(opts: { placeholder?: string } = {}): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
      link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: false } }),
    Image.configure({ allowBase64: true, inline: false }),
    TextAlign.configure({ types: ["heading", "paragraph"] }),
    CharacterCount,
    Placeholder.configure({ placeholder: opts.placeholder ?? "Start writing…" }),
    FindReplace,
  ];
}
