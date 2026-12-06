// SPDX-License-Identifier: Apache-2.0
import type { Editor } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";
import type { Content } from "../formats";

/** Show `content` with a fresh undo history (opening a file is not an undoable edit). */
export function load(editor: Editor, content: Content): void {
  editor.commands.setContent("json" in content ? content.json : content.html, { emitUpdate: false });
  editor.view.updateState(EditorState.create({ doc: editor.state.doc, plugins: editor.state.plugins }));
}
