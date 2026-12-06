// SPDX-License-Identifier: Apache-2.0
// The one modal of the app: a labelled dialog, Escape cancels, focus moves into it and back to where it was.
import { useEffect, useId, useRef, type ReactNode } from "react";

export function Dialog(props: { title: string; onCancel: () => void; children: ReactNode; footer: ReactNode; wide?: boolean }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>("[data-autofocus], input, select, button");
    first?.focus();
    return () => before?.focus?.();
  }, []);
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && props.onCancel()}>
      <div
        ref={box}
        className={props.wide ? "dialog wide" : "dialog"}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            props.onCancel();
          }
        }}
      >
        <h2 id={id}>{props.title}</h2>
        <div className="dialog-body">{props.children}</div>
        <div className="dialog-footer">{props.footer}</div>
      </div>
    </div>
  );
}

/** One line of text (a link's address). Enter accepts. */
export function PromptDialog(props: { title: string; label: string; initial: string; onOk: (v: string) => void; onCancel: () => void; okLabel?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const ok = () => props.onOk(ref.current?.value ?? "");
  return (
    <Dialog
      title={props.title}
      onCancel={props.onCancel}
      footer={
        <>
          <button onClick={props.onCancel}>Cancel</button>
          <button className="primary" onClick={ok}>
            {props.okLabel ?? "OK"}
          </button>
        </>
      }
    >
      <label className="field">
        {props.label}
        <input ref={ref} defaultValue={props.initial} data-autofocus onKeyDown={(e) => e.key === "Enter" && ok()} />
      </label>
    </Dialog>
  );
}

/** A yes/no question. */
export function ConfirmDialog(props: { title: string; text: string; okLabel: string; onOk: () => void; onCancel: () => void }) {
  return (
    <Dialog
      title={props.title}
      onCancel={props.onCancel}
      footer={
        <>
          <button onClick={props.onCancel}>Cancel</button>
          <button className="primary" data-autofocus onClick={props.onOk}>
            {props.okLabel}
          </button>
        </>
      }
    >
      <p>{props.text}</p>
    </Dialog>
  );
}

/** Unsaved changes: Save, Don't save, Cancel. */
export function UnsavedDialog(props: { name: string; onSave: () => void; onDiscard: () => void; onCancel: () => void }) {
  return (
    <Dialog
      title="Unsaved changes"
      onCancel={props.onCancel}
      footer={
        <>
          <button onClick={props.onCancel}>Cancel</button>
          <button onClick={props.onDiscard}>Don't save</button>
          <button className="primary" data-autofocus onClick={props.onSave}>
            Save
          </button>
        </>
      }
    >
      <p>Save the changes to {props.name} first?</p>
    </Dialog>
  );
}
