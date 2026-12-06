// SPDX-License-Identifier: Apache-2.0
// Find and replace bar. The query lives in the editor's find plugin (one owner); this bar reads it and sends commands.
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import { getFind } from "../editor/findReplace";

export function FindBar(p: { editor: Editor; replace: boolean; onClose: () => void }) {
  const { editor } = p;
  const f = useEditorState({ editor, selector: ({ editor: e }) => getFind(e.state) });
  const [query, setQuery] = useState(() => {
    const { from, to } = editor.state.selection;
    return from !== to ? editor.state.doc.textBetween(from, to, " ").slice(0, 200) : f.query;
  });
  const [caseSensitive, setCase] = useState(f.caseSensitive);
  const [replacement, setReplacement] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  useEffect(() => {
    editor.commands.setFind(query, caseSensitive);
  }, [editor, query, caseSensitive]);
  useEffect(() => () => void editor.commands.clearFind(), [editor]);

  const close = () => {
    p.onClose();
    editor.commands.focus();
  };
  const count = f.matches.length ? `${f.current + 1} of ${f.matches.length}` : query ? "No results" : "";

  return (
    <div
      className="findbar"
      role="search"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <input
        ref={input}
        aria-label="Find"
        placeholder="Find"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.shiftKey ? editor.commands.findPrevious : editor.commands.findNext)();
        }}
      />
      <span className="find-count" aria-live="polite">
        {count}
      </span>
      <button title="Previous (Shift+Enter)" aria-label="Previous match" disabled={!f.matches.length} onClick={() => editor.commands.findPrevious()}>
        ↑
      </button>
      <button title="Next (Enter)" aria-label="Next match" disabled={!f.matches.length} onClick={() => editor.commands.findNext()}>
        ↓
      </button>
      <label className="find-case">
        <input type="checkbox" checked={caseSensitive} onChange={(e) => setCase(e.target.checked)} /> Match case
      </label>
      {p.replace && (
        <>
          <input aria-label="Replace with" placeholder="Replace with" value={replacement} onChange={(e) => setReplacement(e.target.value)} />
          <button disabled={f.current < 0} onClick={() => editor.commands.replaceCurrent(replacement)}>
            Replace
          </button>
          <button disabled={!f.matches.length} onClick={() => editor.commands.replaceAll(replacement)}>
            Replace all
          </button>
        </>
      )}
      <button className="find-close" aria-label="Close find" onClick={close}>
        ✕
      </button>
    </div>
  );
}
