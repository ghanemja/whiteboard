// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// Screenshots of the app being built: captured from a browser tab or window you pick, or from an
// image file. They stay in this browser (IndexedDB), under the run they belong to.
const DB = "agent-whiteboard", STORE = "screens";
const db = () => new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" }).createIndex("run", "run");
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const run = async (mode, fn) => {
  const d = await db();
  try {
    return await new Promise((ok, no) => {
      const t = d.transaction(STORE, mode), q = fn(t.objectStore(STORE));
      t.oncomplete = () => ok(q?.result);
      t.onerror = () => no(t.error);
    });
  } finally {
    d.close();
  }
};
export const loadScreens = (id) => run("readonly", (s) => s.index("run").getAll(id)).catch(() => []);
export const keepScreen = (x) => run("readwrite", (s) => s.put(x)).catch(() => {});
export const dropScreen = (id) => run("readwrite", (s) => s.delete(id)).catch(() => {});

// Any image, no wider than a slide needs.
async function shrink(source, w, h) {
  const k = Math.min(1, 1600 / w), c = document.createElement("canvas");
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  c.getContext("2d").drawImage(source, 0, 0, c.width, c.height);
  return { src: c.toDataURL("image/png"), w: c.width, h: c.height };
}
export async function fromFile(file) {
  const img = await createImageBitmap(file);
  return shrink(img, img.width, img.height);
}
export const canCapture = () => !!navigator.mediaDevices?.getDisplayMedia;
export async function fromTab() {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
  try {
    const v = Object.assign(document.createElement("video"), { srcObject: stream, muted: true });
    await v.play();
    await new Promise((ok) => setTimeout(ok, 350)); // the first frames can be blank
    return await shrink(v, v.videoWidth, v.videoHeight);
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}
