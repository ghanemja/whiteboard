// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// The picture on each part: small matte 3D objects, drawn as plain SVG so they stay sharp at any
// size and go into every export. pictureOf() picks one from what a part is and what it's built
// with; a part it doesn't recognise gets the plain object for its kind.
const C = 0.866, S = 0.5;
const INK = "#0d2440", MUT = "#51647c", PALE = "#8fa1b8", BLUE = "#1b5fcc", GREEN = "#0a7350";
const P = { w: ["#ffffff", "#dfe7f1", "#c3d0e0"], b: ["#d5e2f3", "#a9c3e4", "#7fa3d0"], n: ["#3b5a86", "#1d3b66", "#0d2440"], g: ["#dde3ea", "#b7c2cf", "#94a2b3"], k: ["#4f86dd", "#1b5fcc", "#103f8a"], t: ["#d8efe5", "#8cc7ae", "#0a7350"] };
const pt = (x, y, z) => [(x - y) * C, (x + y) * S - z];
const f = (v) => String(+v.toFixed(1));

// Every shape reports its corners, so each picture knows its own size.
let seen = [];
const mark = (ps) => (seen.push(...ps), ps);
const poly = (ps, c) => `<path d="M${mark(ps).map(([a, b]) => `${f(a)} ${f(b)}`).join(" L")} Z" fill="${c}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`;
const box = (x, y, z, w, d, h, c = "b") => {
  const [a, b, e] = P[c];
  return (
    poly([pt(x, y, z + h), pt(x + w, y, z + h), pt(x + w, y + d, z + h), pt(x, y + d, z + h)], a) +
    poly([pt(x, y + d, z + h), pt(x + w, y + d, z + h), pt(x + w, y + d, z), pt(x, y + d, z)], b) +
    poly([pt(x + w, y, z + h), pt(x + w, y + d, z + h), pt(x + w, y + d, z), pt(x + w, y, z)], e)
  );
};
// A flat drawing on a box's front face, or its top.
const front = (x, y, z, s) => { const [a, b] = pt(x, y, z); return `<g transform="matrix(${C} ${S} 0 1 ${f(a)} ${f(b)})">${s}</g>`; };
const onTop = (x, y, z, s) => { const [a, b] = pt(x, y, z); return `<g transform="matrix(${C} ${S} ${-C} ${S} ${f(a)} ${f(b)})">${s}</g>`; };
const r = (x, y, w, h, c, q = 0, more = "") => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${q}" fill="${c}"${more}/>`;
const dot = (x, y, R, c, more = "") => `<circle cx="${x}" cy="${y}" r="${R}" fill="${c}"${more}/>`;
const line = (d, c = INK, w = 2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const outline = ` stroke="${INK}" stroke-width="1.2"`;
const disc = (cx, cy, R, h, c) => {
  const [a, b] = P[c], ry = R * 0.5;
  mark([[cx - R, cy - ry], [cx + R, cy + h + ry]]);
  return `<path d="M${cx - R} ${cy} V${cy + h} A${R} ${ry} 0 0 0 ${cx + R} ${cy + h} V${cy} Z" fill="${b}"${outline}/><ellipse cx="${cx}" cy="${cy}" rx="${R}" ry="${ry}" fill="${a}"${outline}/>`;
};
const each = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const page = (x, y, z, w, h, hl = -1) => box(x, y, z, w, 3, h, "w") + front(x, y + 3, z + h, each(Math.floor((h - 12) / 8), (i) => r(6, 8 + i * 8, (w - 12) * (i % 3 ? 1 : 0.8), 3.5, i === hl ? BLUE : PALE, 1.5)));
const server = (n = 3, c = "b") => each(n, (i) => box(0, 0, i * 21, 74, 52, 18, c) + front(0, 52, i * 21 + 18, r(7, 7, 34, 4, INK, 2) + dot(54, 9, 3, GREEN) + dot(64, 9, 3, "#ffffff")));
const screen = (inner) => box(8, 0, 0, 72, 26, 5, "g") + box(0, 10, 5, 90, 6, 66, "w") + front(0, 16, 71, inner);

const DRAW = {
  web: () => screen(r(4, 4, 82, 58, "#f4f6f9", 2) + r(4, 4, 82, 10, INK, 2) + r(40, 19, 42, 10, "#a9c3e4", 4) + r(9, 34, 40, 4, INK, 2) + r(9, 42, 52, 3, PALE, 1.5) + r(9, 49, 22, 8, "#ffffff", 4, ` stroke="${BLUE}" stroke-width="1.5"`)),
  terminal: () => screen(r(4, 4, 82, 58, INK, 2) + line("M12 16 l7 6 l-7 6", "#ffffff", 3) + r(24, 27, 20, 3, "#ffffff", 1) + r(12, 38, 44, 3, PALE, 1) + r(12, 46, 30, 3, PALE, 1)),
  chart: () => screen(r(4, 4, 82, 58, "#f4f6f9", 2) + r(14, 36, 11, 18, "#a9c3e4", 1) + r(32, 26, 11, 28, "#7fa3d0", 1) + r(50, 30, 11, 24, "#a9c3e4", 1) + r(68, 14, 11, 40, INK, 1)),
  phone: () => box(0, 0, 0, 46, 6, 88, "n") + front(0, 6, 88, r(4, 7, 38, 72, "#f4f6f9", 3) + r(8, 14, 30, 16, "#a9c3e4", 3) + r(8, 36, 24, 4, INK, 2) + r(8, 44, 30, 3, PALE, 1.5) + r(8, 51, 26, 3, PALE, 1.5) + r(8, 64, 30, 9, BLUE, 4)),
  api: () => server(),
  module: () => server(2) + onTop(12, 10, 39, r(0, 0, 40, 5, INK, 2) + r(0, 10, 48, 4, MUT, 2) + r(0, 18, 34, 4, MUT, 2)),
  ai: () => box(0, 8, 14, 92, 10, 54, "g") + front(0, 18, 68, r(8, 9, 60, 5, INK, 2.5) + r(8, 20, 74, 4, MUT, 2) + r(8, 28, 66, 4, MUT, 2) + r(8, 38, 26, 9, "#ffffff", 4.5, ` stroke="${BLUE}" stroke-width="1.5"`) + r(38, 38, 26, 9, "#ffffff", 4.5, ` stroke="${BLUE}" stroke-width="1.5"`)) + poly([pt(14, 18, 14), pt(34, 18, 14), pt(14, 18, 0)], P.g[1]),
  files: () => poly([pt(0, 0, 44), pt(84, 0, 44), pt(84, 56, 44), pt(0, 56, 44)], "#16345c") + page(16, 10, 22, 44, 56) + page(20, 24, 16, 44, 52) + page(24, 38, 10, 44, 48) + poly([pt(0, 56, 40), pt(84, 56, 40), pt(84, 56, 0), pt(0, 56, 0)], P.n[1]) + poly([pt(84, 0, 40), pt(84, 56, 40), pt(84, 56, 0), pt(84, 0, 0)], P.n[2]),
  worker: () => box(0, 0, 0, 128, 44, 10, "g") + page(4, 18, 10, 40, 52) + each(3, (i) => box(66 + i * 20, 12, 10, 14, 20, 14, "b") + front(66 + i * 20, 32, 24, r(3, 4, 8, 2, INK, 1) + r(3, 8, 6, 2, INK, 1))),
  db: () => disc(0, 44, 46, 16, "n") + disc(0, 22, 46, 16, "n") + disc(0, 0, 46, 16, "n") + r(-20, -4, 40, 3, "#ffffff", 1.5) + r(-20, 3, 26, 3, "#8fb8f0", 1.5),
  vectors: () => disc(0, 44, 46, 16, "n") + disc(0, 22, 46, 16, "n") + disc(0, 0, 46, 16, "n") + [[-24, -2, "#ffffff"], [-15, 5, "#ffffff"], [-18, -9, "#ffffff"], [16, 7, "#8fb8f0"], [25, 1, "#8fb8f0"], [10, -10, "#8cc7ae"], [18, -8, "#8cc7ae"]].map(([x, y, c]) => dot(x, y, 3.2, c)).join(""),
  cache: () => disc(0, 20, 46, 18, "b") + disc(0, 0, 46, 16, "b") + `<path d="M4 -16 L-14 3 H-2 L-6 16 L14 -4 H2 Z" fill="${INK}"/>`,
  lock: () => {
    const [x, y] = pt(12, 17, 42);
    mark([[x, y - 30]]);
    return box(0, 0, 0, 56, 34, 42, "b") + front(0, 34, 42, dot(28, 18, 6, INK) + r(25.5, 20, 5, 13, INK, 1)) + `<path d="M${f(x)} ${f(y)} v-14 a16 16 0 0 1 32 9 v14" fill="none" stroke="${INK}" stroke-width="5"/>`;
  },
  queue: () => each(3, (i) => box(i * 34, 0, 0, 26, 30, 26, "n") + front(i * 34, 30, 26, r(6, 8, 14, 3, "#ffffff", 1) + r(6, 14, 10, 3, "#ffffff", 1))),
  search: () => page(0, 0, 0, 46, 58) + page(14, 16, 0, 46, 58) + page(28, 32, 0, 46, 58, 2),
  model: () => box(0, 0, 0, 70, 70, 8, "g") + each(3, (i) => each(3, (j) => box(6 + i * 22, 6 + j * 22, 8, 14, 14, [10, 26, 16, 34, 20, 12, 18, 30, 24][i * 3 + j], (i + j) % 2 ? "b" : "w"))),
  test: () => box(0, 8, 0, 62, 8, 72, "w") + front(0, 16, 72, each(3, (i) => r(9, 12 + i * 18, 9, 9, i < 2 ? "#d8efe5" : "#ffffff", 2, outline) + (i < 2 ? line(`M11 ${17 + i * 18} l2.5 2.5 l4 -5`, GREEN) : "") + r(24, 15 + i * 18, 28, 4, MUT, 2))),
  mail: () => box(0, 6, 0, 88, 8, 56, "w") + front(0, 14, 56, line("M3 4 L44 32 L85 4", INK, 2.5) + line("M3 53 L32 24 M85 53 L56 24", PALE, 2)),
  clock: () => box(0, 0, 0, 72, 12, 72, "b") + front(0, 12, 72, dot(36, 36, 28, "#ffffff", outline) + line("M36 18 V36 L48 43", INK, 3.5) + each(4, (i) => `<rect x="34.8" y="10.500" width="2.4" height="6" fill="${INK}" transform="rotate(${i * 90} 36 36)"/>`)),
  pay: () => box(0, 0, 0, 92, 56, 7, "k") + onTop(0, 0, 7, r(0, 11, 92, 11, INK) + r(10, 34, 34, 5, "#ffffff", 2) + r(66, 34, 16, 11, "#ffffff", 3)),
  person: () => {
    mark([[-28, -70], [28, 26]]);
    return `<path d="M-28 12 C-28 -22 28 -22 28 12 V18 C28 28 -28 28 -28 18 Z" fill="${P.b[1]}"${outline}/><path d="M6 -13 C22 -9 28 2 28 12 V18 C28 24 18 26 6 25.500 Z" fill="${P.b[2]}"/><circle cx="0" cy="-42" r="20" fill="#ffffff"${outline}/><path d="M6 -61 A20 20 0 0 1 6 -23 A26 26 0 0 0 6 -61 Z" fill="${P.w[2]}"/>`;
  },
  outside: () => box(0, 0, 0, 78, 44, 50, "g") + front(0, 44, 50, r(8, 8, 62, 34, "#ffffff", 4, outline) + dot(27, 25, 4.5, INK) + dot(51, 25, 4.5, INK) + r(36, 14, 6, 3, INK, 1)) + onTop(18, 12, 50, r(0, 0, 40, 5, INK, 2) + r(0, 11, 26, 5, MUT, 2)),
  deploy: () => box(0, 0, 0, 104, 44, 40, "k") + front(0, 44, 40, each(7, (i) => r(10 + i * 13, 6, 5, 28, i === 6 ? "#ffffff" : "#4f86dd", 1))) + box(12, 8, 40, 60, 30, 24, "b") + front(12, 38, 64, each(4, (i) => r(8 + i * 13, 4, 4, 16, "#7fa3d0", 1))),
  config: () => page(0, 0, 0, 50, 66) + box(18, 22, 0, 54, 8, 40, "b") + front(18, 30, 40, [10, 20, 30].map((y, i) => r(7, y - 1.5, 40, 3, "#ffffff", 1.5) + dot([18, 36, 26][i], y, 4.5, INK)).join("")),
};

const BOX = {};
const ART = {};
for (const k of Object.keys(DRAW)) {
  seen = [];
  ART[k] = DRAW[k]();
  const xs = seen.map((p) => p[0]), ys = seen.map((p) => p[1]);
  BOX[k] = [Math.min(...xs) - 2, Math.min(...ys) - 2, Math.max(...xs) - Math.min(...xs) + 4, Math.max(...ys) - Math.min(...ys) + 4].map(f).join(" ");
}
export const PICTURES = Object.keys(DRAW);

// What a picture is of, by the words in a part's name, then its tools. First match wins, so the
// specific ones come first.
const WORDS = [
  ["person", /\b(users?|customer|visitor|admin|reader|operator|person|people)\b/, "user"],
  ["phone", /\b(mobile|ios|android|iphone|react native|expo|flutter|swiftui|kotlin app)\b/],
  ["lock", /\b(auth\w*|login|sign.?in|sessions?|oauth|sso|identity|permissions?|secrets?|vault|keycloak|clerk|jwt)\b/],
  ["pay", /\b(pay\w*|billing|stripe|checkout|invoices?|paypal|subscriptions?)\b/],
  ["vectors", /\b(vector|pgvector|pinecone|qdrant|weaviate|faiss|chroma|milvus|embeddings? (index|store))\b/],
  ["model", /\b(embed\w*|classif\w+|model|training|inference|pytorch|torch|tensorflow|scikit\S*|xgboost|onnx)\b/],
  ["ai", /\b(claude|anthropic|openai|gpt\S*|gemini|llm|chat ?bot|agent|copilot|assistant)\b/],
  ["test", /\b(tests?|eval\w*|checks?|specs?|pytest|jest|vitest|playwright|cypress|qa|lint\w*)\b/],
  ["mail", /\b(e?mails?|smtp|sendgrid|mailgun|postmark|notif\w+|sms|twilio|slack|webhooks?)\b/],
  ["clock", /\b(cron|schedul\w+|timer|reminders?|expiry|cleanup)\b/],
  ["cache", /\b(cache|redis|memcached|kv)\b/],
  ["queue", /\b(queue|kafka|rabbitmq|sqs|pub\/?sub|events?|stream|broker|nats)\b/],
  ["files", /\b(s3|storage|bucket|blob|uploads?|files?|gcs|minio|cdn|assets?|images?)\b/],
  ["search", /\b(search|retriev\w+|elasticsearch|opensearch|algolia|meilisearch|lookup)\b/],
  ["chart", /\b(analytics|stats|metrics|dashboard|reports?|grafana|monitor\w*|charts?|logs?|logging|tracing)\b/],
  ["terminal", /\b(cli|command.?line|terminal|shell|scripts?)\b/],
  ["deploy", /\b(docker\w*|deploy\w*|kubernetes|k8s|container|terraform|ci|github actions|helm)\b/],
  ["worker", /\b(worker|jobs?|ingest\w*|pipeline|etl|processor|celery|sidekiq|bullmq|import\w*|export\w*|parser?|render\w*|encod\w+)\b/],
  ["config", /\b(config\w*|settings|flags|env|options)\b/],
  ["db", /\b(database|db|postgres\w*|mysql|sqlite|mongo\w*|dynamo\w*|store|repository|tables?|schema)\b/],
  ["web", /\b(web|client|frontend|front.?end|ui|page|site|browser|react|vue|svelte|next\.?js|app)\b/],
  ["api", /\b(api|server|backend|gateway|router?s?|service|fastapi|express|django|flask|rails|http)\b/],
];
const BY_KIND = { client: "web", service: "module", data: "db", external: "outside", queue: "queue", test: "test", user: "person" };
export function pictureOf(node) {
  if (PICTURES.includes(node.picture)) return node.picture;
  if (node.kind === "user" || node.kind === "test" || node.kind === "queue") return BY_KIND[node.kind];
  const name = String(node.name ?? "").toLowerCase(), tools = (node.libs ?? []).join(" ").toLowerCase();
  const hit = (t) => WORDS.find(([k, re, kind]) => re.test(t) && (!kind || kind === node.kind) && fits(k, node.kind));
  return (hit(name) ?? hit(tools))?.[0] ?? BY_KIND[node.kind] ?? "module";
}
// A store named "Search index" is still a store, and a page called "Reports" is still a page.
const STORES = ["vectors", "cache", "files", "db", "queue", "search", "model", "config"];
const fits = (k, kind) => (kind === "data" ? STORES.includes(k) : kind === "client" ? ["phone", "web", "chart", "terminal", "ai", "pay"].includes(k) : kind === "service" ? k !== "db" && k !== "vectors" : true);

// The picture as SVG markup, w by h. at: { x, y } places it inside another SVG.
export const picture = (key, w, h, at = null) => `<svg${at ? ` x="${at.x}" y="${at.y}"` : ""} width="${w}" height="${h}" viewBox="${BOX[key] ?? BOX.module}" aria-hidden="true"${at ? "" : ' xmlns="http://www.w3.org/2000/svg"'}>${ART[key] ?? ART.module}</svg>`;
