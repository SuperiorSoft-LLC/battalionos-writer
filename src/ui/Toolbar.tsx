// SPDX-License-Identifier: Apache-2.0
// The formatting toolbar. It reads the editor's state (useEditorState) and only sends commands: no state of its own.
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import type { ReactNode } from "react";

const STYLES = [
  { value: "p", label: "Normal text" },
  { value: "1", label: "Heading 1" },
  { value: "2", label: "Heading 2" },
  { value: "3", label: "Heading 3" },
  { value: "4", label: "Heading 4" },
];

function Btn(p: { label: string; keys?: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  const title = p.keys ? `${p.label} (${p.keys})` : p.label;
  return (
    <button
      type="button"
      className={p.active ? "tb active" : "tb"}
      title={title}
      aria-label={p.label}
      aria-pressed={p.active ?? undefined}
      disabled={p.disabled}
      onMouseDown={(e) => e.preventDefault() /* keep the editor's selection */}
      onClick={p.onClick}
    >
      {p.children}
    </button>
  );
}

const Sep = () => <span className="tb-sep" aria-hidden />;

export function Toolbar(p: { editor: Editor; onLink: () => void; onImage: () => void; onFind: () => void }) {
  const { editor } = p;
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      style: e.isActive("heading") ? String(e.getAttributes("heading").level) : "p",
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      link: e.isActive("link"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      codeBlock: e.isActive("codeBlock"),
      table: e.isActive("table"),
      align: (["left", "center", "right", "justify"] as const).find((a) => e.isActive({ textAlign: a })) ?? "left",
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <Btn label="Undo" keys="Ctrl+Z" disabled={!s.canUndo} onClick={() => c().undo().run()}>
        ↶
      </Btn>
      <Btn label="Redo" keys="Ctrl+Y" disabled={!s.canRedo} onClick={() => c().redo().run()}>
        ↷
      </Btn>
      <Sep />
      <select
        aria-label="Paragraph style"
        className="tb-select"
        value={s.style}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "p") c().setParagraph().run();
          else c().setHeading({ level: Number(v) as 1 | 2 | 3 | 4 }).run();
        }}
      >
        {STYLES.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Sep />
      <Btn label="Bold" keys="Ctrl+B" active={s.bold} onClick={() => c().toggleBold().run()}>
        <b>B</b>
      </Btn>
      <Btn label="Italic" keys="Ctrl+I" active={s.italic} onClick={() => c().toggleItalic().run()}>
        <i>I</i>
      </Btn>
      <Btn label="Underline" keys="Ctrl+U" active={s.underline} onClick={() => c().toggleUnderline().run()}>
        <u>U</u>
      </Btn>
      <Btn label="Strikethrough" keys="Ctrl+Shift+S" active={s.strike} onClick={() => c().toggleStrike().run()}>
        <s>S</s>
      </Btn>
      <Btn label="Inline code" keys="Ctrl+E" active={s.code} onClick={() => c().toggleCode().run()}>
        {"</>"}
      </Btn>
      <Btn label="Link" keys="Ctrl+K" active={s.link} onClick={p.onLink}>
        🔗
      </Btn>
      <Sep />
      <Btn label="Bulleted list" keys="Ctrl+Shift+8" active={s.bullet} onClick={() => c().toggleBulletList().run()}>
        •≡
      </Btn>
      <Btn label="Numbered list" keys="Ctrl+Shift+7" active={s.ordered} onClick={() => c().toggleOrderedList().run()}>
        1≡
      </Btn>
      <Btn label="Task list" keys="Ctrl+Shift+9" active={s.task} onClick={() => c().toggleTaskList().run()}>
        ☑
      </Btn>
      <Btn label="Quote" keys="Ctrl+Shift+B" active={s.quote} onClick={() => c().toggleBlockquote().run()}>
        ❝
      </Btn>
      <Btn label="Code block" keys="Ctrl+Alt+C" active={s.codeBlock} onClick={() => c().toggleCodeBlock().run()}>
        {"{ }"}
      </Btn>
      <Btn label="Horizontal line" onClick={() => c().setHorizontalRule().run()}>
        ―
      </Btn>
      <Sep />
      {(["left", "center", "right", "justify"] as const).map((a) => (
        <Btn
          key={a}
          label={`Align ${a}`}
          keys={{ left: "Ctrl+Shift+L", center: "Ctrl+Shift+E", right: "Ctrl+Shift+R", justify: "Ctrl+Shift+J" }[a]}
          active={s.align === a}
          onClick={() => c().setTextAlign(a).run()}
        >
          {{ left: "⇤", center: "↔", right: "⇥", justify: "☰" }[a]}
        </Btn>
      ))}
      <Sep />
      <Btn label="Insert image from files" onClick={p.onImage}>
        🖼
      </Btn>
      <Btn label="Insert table" onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
        ▦
      </Btn>
      {s.table && (
        <span className="tb-group" role="group" aria-label="Table">
          <Btn label="Add row below" onClick={() => c().addRowAfter().run()}>
            +row
          </Btn>
          <Btn label="Add column right" onClick={() => c().addColumnAfter().run()}>
            +col
          </Btn>
          <Btn label="Delete row" onClick={() => c().deleteRow().run()}>
            −row
          </Btn>
          <Btn label="Delete column" onClick={() => c().deleteColumn().run()}>
            −col
          </Btn>
          <Btn label="Delete table" onClick={() => c().deleteTable().run()}>
            ✕▦
          </Btn>
        </span>
      )}
      <Sep />
      <Btn label="Find and replace" keys="Ctrl+F" onClick={p.onFind}>
        🔍
      </Btn>
    </div>
  );
}
