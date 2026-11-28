// SPDX-License-Identifier: Apache-2.0
// Export to Word (.docx) with the MIT `docx` package: the editor's JSON document walked into Word paragraphs, runs, lists,
// tables and images. Export only: Writer does not open .docx (see README, follow-ups).
import type { JSONContent } from "@tiptap/core";
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type IRunOptions,
  type ParagraphChild,
} from "docx";

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4];
const ALIGN: Record<string, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
};
/** Largest image width on the page, in pixels (an A4/Letter text column at 96 dpi). */
const MAX_IMAGE_WIDTH = 600;
const ORDERED = "writer-ordered";

type Ctx = { list: { kind: "bullet" | "ordered"; level: number } | null; quote: boolean; ordered: number };
type Block = Paragraph | Table;

function runs(nodes: JSONContent[] | undefined, base: Partial<IRunOptions> = {}): ParagraphChild[] {
  const out: ParagraphChild[] = [];
  for (const n of nodes ?? []) {
    if (n.type === "hardBreak") {
      out.push(new TextRun({ text: "", break: 1 }));
      continue;
    }
    if (n.type !== "text" || !n.text) continue;
    const o: { -readonly [K in keyof IRunOptions]?: IRunOptions[K] } = { ...base, text: n.text };
    let href: string | null = null;
    for (const m of n.marks ?? []) {
      if (m.type === "bold") o.bold = true;
      else if (m.type === "italic") o.italics = true;
      else if (m.type === "underline") o.underline = {};
      else if (m.type === "strike") o.strike = true;
      else if (m.type === "code") o.font = "Consolas";
      else if (m.type === "link") href = String(m.attrs?.href ?? "");
    }
    if (href) {
      o.style = "Hyperlink";
      out.push(new ExternalHyperlink({ link: href, children: [new TextRun(o as IRunOptions)] }));
    } else out.push(new TextRun(o as IRunOptions));
  }
  return out;
}

function dataUrlBytes(src: string): { type: "png" | "jpg" | "gif" | "bmp"; data: Uint8Array } | null {
  const m = /^data:image\/(png|jpe?g|gif|bmp);base64,(.*)$/i.exec(src);
  if (!m) return null;
  const bin = atob(m[2]!);
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  const t = m[1]!.toLowerCase();
  return { type: t === "jpeg" || t === "jpg" ? "jpg" : (t as "png" | "gif" | "bmp"), data };
}

/** Pixel size of a PNG/GIF/JPEG/BMP from its header, or null. */
export function imageSize(type: string, d: Uint8Array): { width: number; height: number } | null {
  const be16 = (i: number) => (d[i]! << 8) | d[i + 1]!;
  const le16 = (i: number) => d[i]! | (d[i + 1]! << 8);
  const le32 = (i: number) => (d[i]! | (d[i + 1]! << 8) | (d[i + 2]! << 16) | (d[i + 3]! << 24)) >>> 0;
  if (type === "png" && d.length > 24) return { width: (be16(16) << 16) | be16(18), height: (be16(20) << 16) | be16(22) };
  if (type === "gif" && d.length > 10) return { width: le16(6), height: le16(8) };
  if (type === "bmp" && d.length > 26) return { width: le32(18), height: Math.abs(le32(22) | 0) };
  if (type === "jpg") {
    for (let i = 2; i + 9 < d.length; ) {
      if (d[i] !== 0xff) return null;
      const marker = d[i + 1]!;
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
        return { height: be16(i + 5), width: be16(i + 7) };
      i += 2 + be16(i + 2);
    }
  }
  return null;
}

function image(n: JSONContent): Paragraph {
  const src = String(n.attrs?.src ?? "");
  const img = dataUrlBytes(src);
  if (!img) return new Paragraph({ children: [new TextRun({ text: `[image: ${n.attrs?.alt || src.slice(0, 80)}]`, italics: true })] });
  const size = imageSize(img.type, img.data) ?? { width: 400, height: 300 };
  const scale = Math.min(1, MAX_IMAGE_WIDTH / Math.max(1, size.width));
  return new Paragraph({
    children: [
      new ImageRun({
        type: img.type,
        data: img.data,
        transformation: { width: Math.round(size.width * scale), height: Math.round(size.height * scale) },
      }),
    ],
  });
}

function paragraph(n: JSONContent, ctx: Ctx, extra: { heading?: number; prefix?: string; font?: string } = {}): Paragraph {
  const children = runs(n.content, extra.font ? { font: extra.font } : {});
  if (extra.prefix) children.unshift(new TextRun({ text: extra.prefix }));
  return new Paragraph({
    children,
    heading: extra.heading ? HEADINGS[extra.heading - 1] : undefined,
    alignment: ALIGN[String(n.attrs?.textAlign ?? "")],
    bullet: ctx.list?.kind === "bullet" ? { level: ctx.list.level } : undefined,
    numbering: ctx.list?.kind === "ordered" ? { reference: ORDERED, level: ctx.list.level, instance: ctx.ordered } : undefined,
    indent: ctx.quote ? { left: 720 } : undefined,
    border: ctx.quote ? { left: { style: BorderStyle.SINGLE, size: 12, color: "AAAAAA", space: 8 } } : undefined,
  });
}

function blocks(nodes: JSONContent[] | undefined, ctx: Ctx): Block[] {
  const out: Block[] = [];
  for (const n of nodes ?? []) {
    switch (n.type) {
      case "paragraph":
        out.push(paragraph(n, ctx));
        break;
      case "heading":
        out.push(paragraph(n, ctx, { heading: Number(n.attrs?.level ?? 1) }));
        break;
      case "blockquote":
        out.push(...blocks(n.content, { ...ctx, quote: true }));
        break;
      case "codeBlock": {
        const text = (n.content ?? []).map((c) => c.text ?? "").join("");
        for (const line of text.split("\n"))
          out.push(
            new Paragraph({
              children: [new TextRun({ text: line, font: "Consolas" })],
              shading: { type: ShadingType.CLEAR, fill: "F2F2F2", color: "auto" },
            }),
          );
        break;
      }
      case "bulletList":
      case "orderedList": {
        const kind = n.type === "bulletList" ? "bullet" : "ordered";
        const level = ctx.list ? ctx.list.level + 1 : 0;
        const ordered = kind === "ordered" && !ctx.list ? ctx.ordered + 1 : ctx.ordered;
        if (kind === "ordered" && !ctx.list) ctx.ordered = ordered;
        for (const item of n.content ?? []) out.push(...blocks(item.content, { ...ctx, ordered, list: { kind, level } }));
        break;
      }
      case "taskList":
        for (const item of n.content ?? []) {
          const [first, ...rest] = item.content ?? [];
          const box = item.attrs?.checked ? "☑ " : "☐ ";
          out.push(paragraph(first ?? { type: "paragraph" }, { ...ctx, list: null }, { prefix: box }));
          out.push(...blocks(rest, ctx));
        }
        break;
      case "table":
        out.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: (n.content ?? []).map(
              (row) =>
                new TableRow({
                  children: (row.content ?? []).map((cell) => {
                    const inner = blocks(cell.content, { ...ctx, list: null, quote: false });
                    return new TableCell({
                      columnSpan: Number(cell.attrs?.colspan ?? 1),
                      rowSpan: Number(cell.attrs?.rowspan ?? 1),
                      shading: cell.type === "tableHeader" ? { type: ShadingType.CLEAR, fill: "EFEFEF", color: "auto" } : undefined,
                      children: inner.length ? inner : [new Paragraph("")],
                    });
                  }),
                }),
            ),
          }),
        );
        break;
      case "image":
        out.push(image(n));
        break;
      case "horizontalRule":
        out.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "999999", space: 1 } } }));
        break;
      default:
        if (n.content) out.push(...blocks(n.content, ctx));
    }
  }
  return out;
}

/** The .docx file of a TipTap document. */
export async function toDocx(doc: JSONContent, title = "Document"): Promise<Uint8Array> {
  const levels = Array.from({ length: 6 }, (_, level) => ({
    level,
    format: LevelFormat.DECIMAL,
    text: `%${level + 1}.`,
    alignment: AlignmentType.START,
    style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
  }));
  const file = new Document({
    title,
    creator: "Writer",
    numbering: { config: [{ reference: ORDERED, levels }] },
    sections: [{ children: blocks(doc.content, { list: null, quote: false, ordered: 0 }) }],
  });
  const blob = await Packer.toBlob(file);
  return new Uint8Array(await blob.arrayBuffer());
}
