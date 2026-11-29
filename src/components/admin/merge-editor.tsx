import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { MERGE_FIELDS, type MergeKey } from "@/lib/email-centre";

export type MergeEditorHandle = { insert: (key: MergeKey) => void };
const TOKEN = /\{\{\s*([a-z_]+)\s*\}\}/gi;
const isKey = (key: string): key is MergeKey => key in MERGE_FIELDS;

function chip(key: MergeKey) {
  const el = document.createElement("span");
  el.className = "merge-chip";
  el.contentEditable = "false";
  el.dataset["merge"] = key;
  el.textContent = MERGE_FIELDS[key].label;
  return el;
}
/** The stored wording ("Hi {{first_name}}") as text and chips. */
function fill(root: HTMLElement, value: string) {
  root.replaceChildren();
  let at = 0;
  for (const m of value.matchAll(TOKEN)) {
    const key = (m[1] ?? "").toLowerCase();
    if (!isKey(key)) continue;
    if (m.index > at) root.append(value.slice(at, m.index));
    root.append(chip(key));
    at = m.index + m[0].length;
  }
  if (at < value.length) root.append(value.slice(at));
}
/** What is on screen, back as stored wording. */
function read(node: Node): string {
  let out = "";
  node.childNodes.forEach((child, i) => {
    if (child.nodeType === Node.TEXT_NODE) out += child.textContent ?? "";
    else if (child instanceof HTMLElement) {
      const key = child.dataset["merge"];
      if (key) out += `{{${key}}}`;
      else if (child.tagName === "BR") out += "\n";
      else out += `${i > 0 && out && !out.endsWith("\n") ? "\n" : ""}${read(child)}`;
    }
  });
  return out;
}
/**
 * A wording field where merge values show as readable chips ("First name") rather than
 * raw tokens. The value passed in and out is still the stored wording with its tokens.
 */
export const MergeEditor = forwardRef<
  MergeEditorHandle,
  {
    value: string;
    onChange: (value: string) => void;
    label: string;
    multiline?: boolean;
    disabled?: boolean;
    onFocus?: () => void;
  }
>(function MergeEditor({ value, onChange, label, multiline, disabled, onFocus }, ref) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current && read(box.current) !== value) fill(box.current, value);
  }, [value]);
  const changed = () => box.current && onChange(read(box.current));
  const typeText = (text: string) => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !box.current?.contains(sel.anchorNode)) return;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    changed();
  };
  useImperativeHandle(ref, () => ({
    insert(key) {
      const root = box.current;
      if (!root || disabled) return;
      const el = chip(key),
        sel = window.getSelection();
      if (sel && sel.rangeCount && root.contains(sel.anchorNode)) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(el);
        range.setStartAfter(el);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      } else root.append(el);
      changed();
    },
  }));
  return (
    <div
      ref={box}
      role="textbox"
      aria-label={label}
      aria-multiline={!!multiline}
      aria-disabled={!!disabled}
      tabIndex={disabled ? -1 : 0}
      contentEditable={!disabled}
      suppressContentEditableWarning
      className={`merge-editor${multiline ? " merge-editor-long" : ""}`}
      onInput={changed}
      onFocus={onFocus}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        if (multiline) typeText("\n");
      }}
      onPaste={(e) => {
        e.preventDefault();
        const text = e.clipboardData.getData("text/plain");
        typeText(multiline ? text : text.replace(/\s*\n\s*/g, " "));
      }}
    />
  );
});
