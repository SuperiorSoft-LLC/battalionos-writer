// SPDX-License-Identifier: Apache-2.0
// Word and character count, the format, the zoom.
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";

export const ZOOMS = [0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2];

export function StatusBar(p: { editor: Editor; format: string; note: string | null; zoom: number; onZoom: (z: number) => void }) {
  const counts = useEditorState({
    editor: p.editor,
    selector: ({ editor }) => ({
      words: editor.storage.characterCount.words() as number,
      chars: editor.storage.characterCount.characters() as number,
    }),
  });
  return (
    <footer className="statusbar">
      <span>
        {counts.words} {counts.words === 1 ? "word" : "words"} · {counts.chars} characters
      </span>
      <span className="status-note" aria-live="polite">
        {p.note}
      </span>
      <span>{p.format}</span>
      <label className="zoom">
        Zoom{" "}
        <select aria-label="Zoom" value={p.zoom} onChange={(e) => p.onZoom(Number(e.target.value))}>
          {ZOOMS.map((z) => (
            <option key={z} value={z}>
              {Math.round(z * 100)}%
            </option>
          ))}
        </select>
      </label>
    </footer>
  );
}
