// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
export const Close = ({ onClick, label = "Close" }) => (
  <button type="button" className="x" aria-label={label} onClick={onClick}>
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 2l12 12M14 2L2 14" /></svg>
  </button>
);

// Save text or a blob as a file.
export function save(name, data, type = "text/markdown") {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
// A file name anyone can open: letters, digits, spaces, dots and dashes.
export const fileName = (s) => String(s || "Whiteboard").split(/[·:|]/)[0].replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 60) || "Whiteboard";

// **bold** and `code` in what the agent says.
export function Rich({ text }) {
  return String(text ?? "").split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((t, i) => (t.startsWith("**") ? <b key={i}>{t.slice(2, -2)}</b> : t.startsWith("`") ? <code key={i}>{t.slice(1, -1)}</code> : t));
}
