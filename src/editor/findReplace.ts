// SPDX-License-Identifier: Apache-2.0
// Find and replace: the matches of a query are highlighted (decorations), one is current; next/previous move it, replace
// changes the current one, replace all changes every one in a single undo step. Matches stay inside one text block.
import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export interface Match {
  from: number;
  to: number;
}
export interface FindState {
  query: string;
  caseSensitive: boolean;
  matches: Match[];
  /** Index into `matches`, -1 when there are none. */
  current: number;
}

export const findKey = new PluginKey<FindState>("writerFind");
const EMPTY: FindState = { query: "", caseSensitive: false, matches: [], current: -1 };

/** Every match of `query` in `doc`, in document order. */
export function findMatches(doc: PMNode, query: string, caseSensitive: boolean): Match[] {
  if (!query) return [];
  const q = caseSensitive ? query : query.toLowerCase();
  const out: Match[] = [];
  doc.descendants((block, pos) => {
    if (!block.isTextblock) return true;
    // The block's text with the document position of each character; a non-text inline (image, break) breaks a match.
    let text = "";
    const at: number[] = [];
    block.forEach((child, offset) => {
      const start = pos + 1 + offset;
      if (child.isText) {
        for (let i = 0; i < child.text!.length; i++) at.push(start + i);
        text += child.text;
      } else {
        at.push(start);
        text += "￼";
      }
    });
    const hay = caseSensitive ? text : text.toLowerCase();
    for (let i = hay.indexOf(q); i !== -1; i = hay.indexOf(q, i + q.length)) out.push({ from: at[i]!, to: at[i + q.length - 1]! + 1 });
    return false;
  });
  return out;
}

function nearest(matches: Match[], pos: number): number {
  if (!matches.length) return -1;
  const i = matches.findIndex((m) => m.from >= pos);
  return i === -1 ? 0 : i;
}

type Meta = { query?: string; caseSensitive?: boolean; current?: number };

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    findReplace: {
      /** Set the query (and case); the current match is the first at or after the cursor. */
      setFind: (query: string, caseSensitive?: boolean) => ReturnType;
      clearFind: () => ReturnType;
      findNext: () => ReturnType;
      findPrevious: () => ReturnType;
      replaceCurrent: (text: string) => ReturnType;
      replaceAll: (text: string) => ReturnType;
    };
  }
}

export function getFind(state: EditorState): FindState {
  return findKey.getState(state) ?? EMPTY;
}

function select(tr: Transaction, m: Match | undefined): Transaction {
  return m ? tr.setSelection(TextSelection.create(tr.doc, m.from, m.to)).scrollIntoView() : tr;
}

export const FindReplace = Extension.create({
  name: "findReplace",

  addCommands() {
    const move =
      (step: 1 | -1) =>
      () =>
      ({ state, tr, dispatch }: { state: EditorState; tr: Transaction; dispatch?: (tr: Transaction) => void }) => {
        const f = getFind(state);
        if (!f.matches.length) return false;
        const current = (f.current + step + f.matches.length) % f.matches.length;
        if (dispatch) dispatch(select(tr.setMeta(findKey, { current } satisfies Meta), f.matches[current]));
        return true;
      };
    return {
      setFind:
        (query, caseSensitive = false) =>
        ({ tr, dispatch }) => {
          if (dispatch) dispatch(tr.setMeta(findKey, { query, caseSensitive } satisfies Meta));
          return true;
        },
      clearFind:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) dispatch(tr.setMeta(findKey, { query: "" } satisfies Meta));
          return true;
        },
      findNext: move(1),
      findPrevious: move(-1),
      replaceCurrent:
        (text) =>
        ({ state, tr, dispatch }) => {
          const f = getFind(state);
          const m = f.matches[f.current];
          if (!m) return false;
          if (dispatch) {
            if (text) tr.insertText(text, m.from, m.to);
            else tr.delete(m.from, m.to);
            dispatch(tr);
          }
          return true;
        },
      replaceAll:
        (text) =>
        ({ state, tr, dispatch }) => {
          const f = getFind(state);
          if (!f.matches.length) return false;
          if (dispatch) {
            // Back to front, so earlier positions stay valid.
            for (const m of [...f.matches].reverse()) {
              if (text) tr.insertText(text, m.from, m.to);
              else tr.delete(m.from, m.to);
            }
            dispatch(tr);
          }
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key: findKey,
        state: {
          init: () => EMPTY,
          apply(tr, prev, _old, next) {
            const meta = tr.getMeta(findKey) as Meta | undefined;
            const query = meta?.query ?? prev.query;
            const caseSensitive = meta?.caseSensitive ?? prev.caseSensitive;
            if (!query) return EMPTY;
            if (!meta && !tr.docChanged) return prev;
            const matches = findMatches(next.doc, query, caseSensitive);
            let current: number;
            if (meta?.current !== undefined) current = meta.current;
            else if (meta?.query !== undefined) current = nearest(matches, next.selection.from);
            else current = matches.length ? Math.min(Math.max(prev.current, 0), matches.length - 1) : -1;
            // After a replace the cursor sits at the end of the new text: the current match is the next one.
            if (!meta && tr.docChanged) current = nearest(matches, next.selection.to);
            return { query, caseSensitive, matches, current };
          },
        },
        props: {
          decorations(state) {
            const f = getFind(state);
            if (!f.matches.length) return DecorationSet.empty;
            return DecorationSet.create(
              state.doc,
              f.matches.map((m, i) => Decoration.inline(m.from, m.to, { class: i === f.current ? "find-hit find-current" : "find-hit" })),
            );
          },
        },
      }),
    ];
  },
});
