// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// Downloads: PowerPoint made of real shapes, a Word document with the decision records written
// out, a PDF in vectors, and PNG images. Each library loads only when you ask for its format.
import regular from "./fonts/HankenGrotesk-Regular.ttf?url";
import semibold from "./fonts/HankenGrotesk-SemiBold.ttf?url";
import { headPts, toSvg, wide } from "./shapes.js";
import { picture } from "../engine/pictures.js";

const BY = "Made with Agent Whiteboard by Janelle Ghanem, github.com/ghanemja";
const base64 = (buf) => {
  const u = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
let fonts;
const loadFonts = () => (fonts ??= Promise.all([regular, semibold].map((u) => fetch(u).then((r) => r.arrayBuffer()).then(base64))));

// An SVG as a PNG, with the fonts inside it so it looks the same anywhere.
async function png(svg, w, h, k = 2) {
  const [r, b] = await loadFonts();
  const style = `<style>@font-face{font-family:"Hanken Grotesk";font-weight:400;src:url(data:font/ttf;base64,${r})}@font-face{font-family:"Hanken Grotesk";font-weight:600;src:url(data:font/ttf;base64,${b})}</style>`;
  const img = new Image();
  img.src = `data:image/svg+xml;base64,${base64(new TextEncoder().encode(svg.replace(/(<svg[^>]*>)/, `$1${style}`).replace("'Hanken Grotesk Variable', ", "")))}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0, c.width, c.height);
  await new Promise((ok) => setTimeout(ok, 30)); // the first draw can miss a font that's still decoding
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
async function pagePng(page, k = 2) {
  const pad = 24, c = await png(toSvg(page), page.w, page.h, k), out = document.createElement("canvas");
  out.width = c.width + pad * 2 * k;
  out.height = c.height + pad * 2 * k;
  const g = out.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(c, pad * k, pad * k);
  return out;
}
const blobOf = (canvas) => new Promise((ok) => canvas.toBlob(ok, "image/png"));
const pages = (views) => views.flatMap((v) => v.pages.map((p) => ({ v, p, title: v.pages.length > 1 && p.title !== v.key ? (p.title.startsWith(v.key) ? p.title : `${v.key}: ${p.title}`) : v.key })));

// ---- images: one PNG, or a zip of them ----
export async function toImages(views) {
  const all = pages(views);
  if (all.length === 1) return { blob: await blobOf(await pagePng(all[0].p)), ext: "png" };
  const { default: JSZip } = await import("jszip"), zip = new JSZip();
  for (const [i, { p, title }] of all.entries()) zip.file(`${String(i + 1).padStart(2, "0")} ${title.replace(/[^\p{L}\p{N} -]/gu, "")}.png`, await blobOf(await pagePng(p)));
  return { blob: await zip.generateAsync({ type: "blob" }), ext: "zip" };
}

// ---- PDF: one landscape page each ----
// Letters the PDF's font has. A page with others (Japanese, say) goes in as a sharp picture.
const DRAWN = /^[\u0020-\u024f\u2010-\u2026\u20ac\u2122\u2190-\u2193\u2212\u2248\u2260\u2264\u2265]*$/;
export async function toPdf(views, name) {
  const [{ jsPDF }, { svg2pdf }, [r, b]] = await Promise.all([import("jspdf"), import("svg2pdf.js"), loadFonts()]);
  const W = 960, H = 540, doc = new jsPDF({ orientation: "landscape", unit: "pt", format: [W, H], compress: true });
  doc.addFileToVFS("r.ttf", r);
  doc.addFont("r.ttf", "Hanken Grotesk", "normal", 400);
  doc.addFileToVFS("b.ttf", b);
  doc.addFont("b.ttf", "Hanken Grotesk", "normal", 600);
  doc.setProperties({ title: `${name} plan`, author: "Janelle Ghanem", creator: BY });
  for (const [i, { v, p, title }] of pages(views).entries()) {
    if (i) doc.addPage([W, H], "landscape");
    doc.setFont("Hanken Grotesk", "normal", 600).setFontSize(22).setTextColor("#0d2440").text(title, 40, 46);
    doc.setFont("Hanken Grotesk", "normal", 400).setFontSize(12).setTextColor("#475a72").text(v.about, 40, 66);
    doc.setFontSize(9).text(BY, 40, H - 18).text(String(i + 1), W - 40, H - 18, { align: "right" });
    const k = Math.min((W - 80) / p.w, (H - 124) / p.h, 0.95);
    if (p.shapes.some((q) => (q.s && !DRAWN.test(q.s)) || q.k === "image")) {
      doc.addImage((await png(toSvg(p), p.w, p.h, 3)).toDataURL("image/png"), "PNG", (W - p.w * k) / 2, 82, p.w * k, p.h * k, undefined, "FAST");
      continue;
    }
    const host = document.createElement("div");
    host.style.cssText = "position:absolute;left:-9999px;top:0";
    host.innerHTML = toSvg(p).replace("'Hanken Grotesk Variable', 'Hanken Grotesk', sans-serif", "Hanken Grotesk");
    document.body.append(host);
    try {
      await svg2pdf(host.firstElementChild, doc, { x: (W - p.w * k) / 2, y: 82, width: p.w * k, height: p.h * k });
    } finally {
      host.remove();
    }
  }
  return { blob: doc.output("blob"), ext: "pdf" };
}

// ---- PowerPoint: every shape is a shape, every word is text ----
const DECK = { dk1: "0D2440", lt1: "FFFFFF", dk2: "475A72", lt2: "F4F6F9", accent1: "1B5FCC", accent2: "0A7350", accent3: "D5E2F3", accent4: "FFCC33", accent5: "B8261A", accent6: "74849A", hlink: "1B5FCC", folHlink: "475A72" };
export async function toPowerPoint(views, name, { rows }) {
  const [{ default: Pptx }, { default: JSZip }] = await Promise.all([import("pptxgenjs"), import("jszip")]);
  const p = new Pptx(), S = p.SchemeColor;
  p.layout = "LAYOUT_WIDE";
  p.title = `${name.replace(/&/g, "and")} plan`;
  p.author = "Janelle Ghanem";
  p.company = "janelle.builds";
  p.theme = { headFontFace: "Calibri", bodyFontFace: "Calibri" };
  const named = { "0D2440": S.text1, FFFFFF: S.background1, "475A72": S.text2, F4F6F9: S.background2, "1B5FCC": S.accent1, "0A7350": S.accent2, D5E2F3: S.accent3, FFCC33: S.accent4, B8261A: S.accent5, "74849A": S.accent6 };
  const col = (c) => { const h = c.replace("#", "").toUpperCase(); return named[h] ?? h; };
  p.defineSlideMaster({
    title: "View", background: { color: S.background1 }, slideNumber: { x: 12.3, y: 7.05, w: 0.5, h: 0.3, fontSize: 10, color: S.text2, align: "right" },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.3, w: 12.3, h: 0.5, margin: 0, fontSize: 28, bold: true, color: S.text1, align: "left", valign: "middle" }, text: "" } },
      { placeholder: { options: { name: "about", type: "body", x: 0.5, y: 0.82, w: 12.3, h: 0.32, margin: 0, fontSize: 14, color: S.text2, align: "left", valign: "middle" }, text: "" } },
      { text: { text: BY, options: { x: 0.5, y: 7.05, w: 9, h: 0.3, margin: 0, fontSize: 10, color: S.text2 } } },
    ],
  });
  const art = new Map();
  for (const { p: g } of pages(views)) for (const s of g.shapes) if (s.k === "pic" && !art.has(s.key)) art.set(s.key, (await png(picture(s.key, s.w, s.h), s.w, s.h, 4)).toDataURL("image/png"));
  const X0 = 0.5, Y0 = 1.35, AW = 12.33, AH = 5.6;
  const slide = (title, about) => { const s = p.addSlide({ masterName: "View" }); s.addText(title, { placeholder: "title" }); s.addText(about, { placeholder: "about" }); return s; };
  for (const v of views) {
    if (v.key === "Decisions") {
      for (let i = 0; i < rows.length; i += 6) {
        const s = slide(rows.length > 6 ? `Decisions ${i + 1} to ${Math.min(rows.length, i + 6)}` : "Decisions", v.about), none = { type: "none" };
        const cell = (t, o = {}, under = "D3DBE5", pt = 1) => ({ text: String(t).slice(0, 220), options: { fontSize: 13, color: S.text1, valign: "middle", margin: [0.03, 0.1, 0.03, 0], border: [none, none, { type: "solid", pt, color: under }, none], ...o } });
        s.addTable([["", "Decision", "Choice", "Status", "Check"].map((t) => cell(t, { color: S.text2 }, "0D2440", 1.5)), ...rows.slice(i, i + 6).map((r) => [cell(r.id, { bold: true, color: r.bad ? S.accent5 : S.text1 }), cell(r.what, { bold: true }), cell(r.chose), cell(r.state), cell(r.check, { color: r.bad ? S.accent5 : S.text2 })])], { x: X0, y: Y0, w: AW, colW: [0.6, 3.2, 3.9, 1.1, 3.53], rowH: [0.4, ...rows.slice(i, i + 6).map(() => 0.8)], objectName: "Decision log" });
      }
      continue;
    }
    for (const { p: g, title } of pages([v])) {
      const s = slide(title, v.about), U = Math.min(AW / g.w, AH / g.h, 0.0112), ox = X0 + (AW - g.w * U) / 2, x = (n) => ox + n * U, y = (n) => Y0 + n * U, pt = (n) => Math.max(6, Math.round(n * U * 72 * 0.95 * 2) / 2);
      let n = 0;
      const called = (t, kind) => (t ? String(t).slice(0, 60) : `${kind} ${++n}`);
      const outline = (pts) => { const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), l = Math.min(...xs), t = Math.min(...ys); return { l, t, w: Math.max(...xs) - l, h: Math.max(...ys) - t }; };
      const path = (pts, o, close) => {
        const b = outline(pts);
        s.addShape(p.ShapeType.custGeom, { x: x(b.l), y: y(b.t), w: Math.max(b.w * U, 0.001), h: Math.max(b.h * U, 0.001), points: [...pts.map(([a, c], i) => ({ x: (a - b.l) * U, y: (c - b.t) * U, moveTo: i === 0 })), ...(close ? [{ close: true }] : [])], ...o });
      };
      const words = (q, size, o) => s.addText(q, { isTextBox: true, margin: 0, wrap: false, valign: "middle", fontSize: size, ...o });
      for (const q of g.shapes) {
        if (q.k === "rect") {
          const flat = !q.rx;
          s.addShape(flat ? p.ShapeType.rect : p.ShapeType.roundRect, { x: x(q.x), y: y(q.y), w: q.w * U, h: q.h * U, ...(flat ? {} : { rectRadius: Math.min(q.rx, q.h / 2, q.w / 2) * U }), ...(q.fill === "none" ? {} : { fill: { color: col(q.fill) } }), ...(q.stroke ? { line: { color: col(q.stroke), width: Math.max(0.75, q.sw * U * 72 * 0.8), dashType: q.dash ? "dash" : "solid" } } : {}), objectName: called(q.name, "Box") });
        } else if (q.k === "circle") {
          const o = { x: x(q.x - q.r), y: y(q.y - q.r), w: q.r * 2 * U, h: q.r * 2 * U, fill: { color: col(q.fill) }, ...(q.stroke ? { line: { color: col(q.stroke), width: 1.25 } } : {}), objectName: called(q.label, "Circle") };
          if (q.label) s.addText(q.label, { ...o, shape: p.ShapeType.ellipse, isTextBox: true, margin: 0, align: "center", valign: "middle", bold: true, fontSize: pt(q.r * 0.86), color: col(q.color) });
          else s.addShape(p.ShapeType.ellipse, o);
        } else if (q.k === "poly") path(q.pts, { fill: { color: col(q.fill) }, ...(q.stroke ? { line: { color: col(q.stroke), width: 1.25 } } : {}), objectName: called("", "Mark") }, true);
        else if (q.k === "line") {
          const w = Math.max(0.75, q.w * U * 72 * 0.9), arrow = q.head === "solid" ? "triangle" : q.head === "open" ? "arrow" : null;
          path(q.pts, { line: { color: col(q.color), width: w, dashType: q.dash ? "dash" : "solid", ...(arrow ? { endArrowType: arrow } : {}) }, objectName: called(q.name, "Line") });
          if (q.two) {
            const end = headPts(q.pts, 16, 0)[0]; // stop the white inside short of the arrowhead
            path([...q.pts.slice(0, -1), end], { line: { color: col("#ffffff"), width: Math.max(0.5, (q.w - 4) * U * 72 * 0.9) }, objectName: called("", "Line inside") });
          }
        } else if (q.k === "text") {
          const w = wide(q.s, q.size) * 1.06 + 8, l = q.anchor === "middle" ? q.x - w / 2 : q.anchor === "end" ? q.x - w : q.x;
          words(q.s, pt(q.size), { x: x(l), y: y(q.y - q.size * 1.02), w: w * U, h: q.size * 1.35 * U, bold: q.bold, color: col(q.color), align: { middle: "center", end: "right", start: "left" }[q.anchor], ...(q.halo ? { fill: { color: S.background1 } } : {}), objectName: called(q.s, "Text") });
        } else if (q.k === "pic") s.addImage({ data: art.get(q.key), x: x(q.x), y: y(q.y), w: q.w * U, h: q.h * U, altText: `Picture: ${q.key}`, objectName: called("", "Picture") });
        else if (q.k === "image") s.addImage({ data: q.src, x: x(q.x), y: y(q.y), w: q.w * U, h: q.h * U, altText: q.alt, objectName: q.alt });
      }
    }
  }
  // pptxgenjs can't write its own theme colors, so put ours in, and the deck restyles from one place.
  const zip = await JSZip.loadAsync(await p.write({ outputType: "arraybuffer" }));
  const out = new JSZip(); // without the folder entries pptxgenjs adds, which some cloud editors refuse
  for (const [f, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    if (!/^ppt\/theme\/theme\d+\.xml$/.test(f)) { out.file(f, await entry.async("uint8array"), { createFolders: false }); continue; }
    const xml = (await entry.async("string")).replace(/<a:clrScheme[\s\S]*?<\/a:clrScheme>/, `<a:clrScheme name="Agent Whiteboard">${Object.entries(DECK).map(([k, v]) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`).join("")}</a:clrScheme>`);
    out.file(f, xml, { createFolders: false });
  }
  return { blob: await out.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }), ext: "pptx" };
}

// ---- Word: each view as a picture you can read about, the log as a table, the records in full ----
export async function toWord(views, name, { model, rows, chosen }) {
  const D = await import("docx"), { Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, BorderStyle, HeadingLevel, PageOrientation, Footer, PageNumber, TabStopType } = D;
  const kids = [], W = 12960, run = (t, o = {}) => new TextRun({ text: String(t ?? ""), ...o });
  const h1 = (t, first) => kids.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: !first, children: [run(t)] }));
  const say = (t) => kids.push(new Paragraph({ spacing: { after: 160 }, children: [run(t, { color: "475A72" })] }));
  for (const [i, v] of views.entries()) {
    if (v.key === "Decisions") {
      h1("Decisions", !i);
      say(v.about);
      const cw = [800, 3200, 3900, 1300, 3760], no = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
      const row = (r, head) => new TableRow({ tableHeader: head, cantSplit: true, children: r.map((t, j) => new TableCell({ width: { size: cw[j], type: WidthType.DXA }, margins: { top: 90, bottom: 90, left: 0, right: 160 }, borders: { top: no, left: no, right: no, bottom: { style: BorderStyle.SINGLE, size: head ? 12 : 6, color: head ? "0D2440" : "D3DBE5" } }, children: [new Paragraph({ children: [run(t, { size: 22, bold: !head && j < 2, color: head ? "475A72" : "0D2440" })] })] })) });
      kids.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cw, rows: [row(["", "Decision", "Choice", "Status", "Check"], true), ...rows.map((r) => row([r.id, r.what, r.chose, r.state, r.check]))] }));
      for (const d of Object.values(model.decisions).sort((a, b) => a.n - b.n)) {
        const pick = chosen(d), others = [d.chose, ...d.over].filter((o) => o !== pick), names = d.affects.map((a) => model.nodes[a]?.name).filter(Boolean);
        kids.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [run(`D${d.n}. ${d.title}`)] }));
        for (const [k, t] of [["Status", d.state[0].toUpperCase() + d.state.slice(1)], ["Context", d.evidence.join("; ")], ["Options considered", [pick, ...others].join("; ")], ["Decision", pick], ["Why", pick === d.chose ? d.why : "Your choice, not sent to the agent yet."], ["Affects", names.join(", ")], ["Confirmation", d.proof ? `${d.proof === "pass" ? "Passed" : "Failed"}. ${d.proof_by || d.verify}` : d.verify]])
          if (t) kids.push(new Paragraph({ spacing: { after: 80 }, children: [run(`${k}: `, { bold: true }), run(t)] }));
      }
      continue;
    }
    for (const [j, { p, title }] of pages([v]).entries()) {
      h1(title, !i && !j);
      say(v.about);
      const c = await pagePng(p, 2), k = Math.min(864 / c.width, 490 / c.height), data = await (await blobOf(c)).arrayBuffer();
      kids.push(new Paragraph({ children: [new ImageRun({ type: "png", data, transformation: { width: Math.round(c.width * k), height: Math.round(c.height * k) }, altText: { name: title, title, description: `${title}. ${v.about}` } })] }));
    }
  }
  const head = (size, before) => ({ run: { font: "Calibri", size, bold: true, color: "0D2440" }, paragraph: { spacing: { before, after: 80 }, keepNext: true } });
  const doc = new Document({
    title: `${name} plan`, creator: "Janelle Ghanem", description: BY,
    styles: { default: { document: { run: { font: "Calibri", size: 24, color: "0D2440" } }, heading1: head(40, 0), heading2: head(28, 360) } },
    sections: [{ properties: { page: { size: { width: 12240, height: 15840, orientation: PageOrientation.LANDSCAPE }, margin: { top: 1000, bottom: 900, left: 1440, right: 1440 } } }, footers: { default: new Footer({ children: [new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: W }], children: [run(`${BY}\t`, { size: 18, color: "475A72" }), new TextRun({ size: 18, color: "475A72", children: [PageNumber.CURRENT] })] })] }) }, children: kids }],
  });
  return { blob: await Packer.toBlob(doc), ext: "docx" };
}
