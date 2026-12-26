// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The shapes every diagram is made of, and their SVG. The same list of shapes becomes a picture
// on screen, editable shapes in PowerPoint, and vectors in a PDF, so all of them agree.
import { roundPath } from "../ui/path.js";
import { picture } from "../engine/pictures.js";

export const INK = "#0d2440", MUT = "#475a72", HAIR = "#d3dbe5", CTRL = "#74849a", WHITE = "#ffffff", PALE = "#d5e2f3", GROUND = "#f4f6f9", BLUE = "#1b5fcc", GREEN = "#0a7350", RED = "#b8261a", NEED = "#ffcc33";

// Hanken Grotesk's letters, near enough to lay out by.
export const wide = (t, size) => [...String(t ?? "")].reduce((a, c) => a + (/[ijltfrI.,:;|'!()[\] ]/.test(c) ? 0.31 : /[mwMW@%]/.test(c) ? 0.84 : /[A-Z0-9]/.test(c) ? 0.62 : 0.53), 0) * size;
export function fit(t, w, size) {
  const s = String(t ?? "").replace(/\s+/g, " ").trim();
  if (wide(s, size) <= w) return s;
  let k = s.length;
  while (k > 1 && wide(`${s.slice(0, k).trimEnd()}…`, size) > w) k--;
  return `${s.slice(0, k).trimEnd()}…`;
}

// Text over at most n lines, the last cut to fit.
export function wrap(t, w, size, n = 2) {
  const words = String(t ?? "").replace(/\s+/g, " ").trim().split(" "), out = [""];
  while (words.length) {
    const next = `${out.at(-1)} ${words[0]}`.trim();
    if (wide(next, size) <= w || !out.at(-1)) out[out.length - 1] = next, words.shift();
    else if (out.length < n) out.push("");
    else return [...out.slice(0, -1), fit(`${out.at(-1)} ${words.join(" ")}`, w, size)];
  }
  return out.map((l) => fit(l, w, size));
}

export const text = (x, y, s, { size = 18, bold = false, color = INK, anchor = "start", halo = false, w = null } = {}) => ({ k: "text", x, y, s: w ? fit(s, w, size) : String(s ?? ""), size, bold, color, anchor, halo });
export const rect = (x, y, w, h, { fill = WHITE, stroke = CTRL, sw = 2, rx = 10, dash = false, name = "" } = {}) => ({ k: "rect", x, y, w, h, fill, stroke, sw, rx, dash, name });
export const circle = (x, y, r, { fill = WHITE, stroke = null, label = "", color = WHITE } = {}) => ({ k: "circle", x, y, r, fill, stroke, label, color });
export const poly = (pts, { fill = INK, stroke = null } = {}) => ({ k: "poly", pts, fill, stroke });
// head: "solid" (a call), "open" (points to, or a reply), null; two: a double line.
export const line = (pts, { color = INK, w = 2, dash = false, head = null, two = false, name = "" } = {}) => ({ k: "line", pts, color, w, dash, head, two, name });
export const pic = (key, x, y, w, h) => ({ k: "pic", key, x, y, w, h });
export const image = (src, x, y, w, h, alt) => ({ k: "image", src, x, y, w, h, alt });

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ends = (pts) => {
  const [[a, b], [x, y]] = pts.slice(-2);
  return { x, y, ux: Math.sign(x - a), uy: Math.sign(y - b) };
};
export const headPts = (pts, size = 13, half = 7) => {
  const { x, y, ux, uy } = ends(pts);
  return [[x - ux * size - uy * half, y - uy * size - ux * half], [x, y], [x - ux * size + uy * half, y - uy * size + ux * half]];
};

function draw(p) {
  if (p.k === "rect") return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${p.rx}" fill="${p.fill}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.sw}"` : ""}${p.dash ? ' stroke-dasharray="9 7"' : ""}/>`;
  if (p.k === "circle") return `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${p.fill}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="2"` : ""}/>${p.label ? draw(text(p.x, p.y + p.r * 0.3, p.label, { size: p.r * 0.86, bold: true, color: p.color, anchor: "middle" })) : ""}`;
  if (p.k === "poly") return `<path d="M${p.pts.map((q) => q.join(" ")).join(" L")} Z" fill="${p.fill}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="2"` : ""}/>`;
  if (p.k === "text") {
    const at = `x="${p.x}" y="${p.y}" font-size="${p.size}" font-weight="${p.bold ? 600 : 400}" text-anchor="${p.anchor}"`;
    // The halo is its own copy underneath, so it draws the same in a PDF.
    return `${p.halo ? `<text ${at} fill="#ffffff" stroke="#ffffff" stroke-width="7" stroke-linejoin="round" aria-hidden="true">${esc(p.s)}</text>` : ""}<text ${at} fill="${p.color}">${esc(p.s)}</text>`;
  }
  if (p.k === "pic") return picture(p.key, p.w, p.h, { x: p.x, y: p.y });
  if (p.k === "image") return `<image href="${p.src}" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" preserveAspectRatio="xMidYMin slice"/>`;
  if (p.k === "line") {
    const slant = p.pts.length === 2 && p.pts[0][0] !== p.pts[1][0] && p.pts[0][1] !== p.pts[1][1];
    const d = slant ? `M${p.pts.map((q) => q.join(" ")).join(" L")}` : roundPath(p.pts, 10, p.head === "solid" ? 11 : 0), dash = p.dash ? ' stroke-dasharray="8 6"' : "";
    let o = `<path d="${d}" fill="none" stroke="${p.color}" stroke-width="${p.w}"${dash}/>`;
    if (p.two) o += `<path d="${d}" fill="none" stroke="#ffffff" stroke-width="${Math.max(1.5, p.w - 4)}"/>`;
    if (p.head === "solid") o += draw(poly(headPts(p.pts, p.w > 3 ? 14 : 12, p.w > 3 ? 8 : 6), { fill: p.color }));
    if (p.head === "open") o += `<path d="M${headPts(p.pts).map((q) => q.join(" ")).join(" L")}" fill="none" stroke="${p.color}" stroke-width="${p.w}"/>`;
    return o;
  }
  return "";
}
export const inner = (page) => page.shapes.map(draw).join("");
export const toSvg = (page, attrs = "") => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs} width="${page.w}" height="${page.h}" viewBox="0 0 ${page.w} ${page.h}" font-family="'Hanken Grotesk Variable', 'Hanken Grotesk', sans-serif">${inner(page)}</svg>`;
