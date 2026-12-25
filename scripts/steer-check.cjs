// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// End-to-end check of getting around and steering, in headless Chromium with real clicks and keys:
// every kind of change undone on its own (the drawing must come back the same), Find, stepping
// through decisions, tracing, the message box, the panel's width, the PR summary, a sticker, a
// replay's scrubber, a recording fed through the live-agent path, and small windows.
//
//   npm run dev     # in another terminal
//   NODE_PATH=$(npm root -g) node scripts/steer-check.cjs [out-dir]
//
// The replay steps use fixtures/recordings/6e0ae61d: copied into recordings/ for the run if it isn't there.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const URL = process.env.WB_URL || "http://localhost:5199/";
const out = process.argv[2] || "steer-shots";
const root = path.join(__dirname, "..");
const REC = "6e0ae61d";
fs.mkdirSync(out, { recursive: true });

const copied = [];
fs.mkdirSync(path.join(root, "recordings"), { recursive: true });
for (const f of [`${REC}.jsonl`, `${REC}.decisions.md`]) {
  const to = path.join(root, "recordings", f);
  if (!fs.existsSync(to)) fs.copyFileSync(path.join(root, "fixtures/recordings", f), to), copied.push(to);
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (width = 1440, height = 900) => {
    const ctx = await browser.newContext({ viewport: { width, height }, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem("wb-tour", "done"));
    await page.goto(URL);
    await page.waitForFunction(() => window.__wb?.board?.api, null, { timeout: 30000 });
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
      if (!window.__wb.transcript.messages.length) return window.__wb.startDemo();
    });
    await page.evaluate(() => (window.__wb.player.speed = 30));
    await page.waitForFunction(() => window.__wb.awaitingApproval, null, { timeout: 120000 });
    await page.waitForTimeout(1500);
    return page;
  };
  const page = await open();
  const S = (fn, arg) => page.evaluate(fn, arg);
  const wait = (ms) => page.waitForTimeout(ms);
  const pick = async (lid) => (assert(await S((l) => window.__wb.board.select(l), lid), `no ${lid}`), wait(500));
  const tool = (name) => page.click(`.edit-bar button:has-text("${name}")`);
  const listed = () => page.$$eval(".gate .edit-area li", (l) => l.map((x) => x.querySelector(".edit-what").textContent));

  // ---- undo, one change at a time ----
  await S(() => window.__wb.board.hideTips());
  // Labels of arrows get new ids when they're redrawn, so compare what's drawn, not ids.
  const drawing = () =>
    S(() => window.__wb.board.api.getSceneElements().filter((e) => !/^(hl-|tip-|dec-.*-l\d)/.test(e.id)).map((e) => [e.type, Math.round(e.x), Math.round(e.y), e.text ?? "", e.strokeColor].join()).sort());
  const before = await drawing();
  const undone = async (what, says) => {
    await wait(900);
    const l = await listed();
    assert.equal(l.length, 1, `${what}: ${l}`);
    assert.match(l[0], says);
    await page.click(".gate .edit-undo");
    await S(() => window.__wb.board.api.updateScene({ appState: { selectedElementIds: {}, selectedGroupIds: {} } }));
    await wait(900);
    assert.deepEqual(await listed(), []);
    assert.deepEqual(await drawing(), before, `${what}: the drawing isn't what it was`);
    console.log("undo", what, "ok");
  };
  const type = async (t) => (await page.keyboard.type(t), page.keyboard.press("Escape"));
  await page.click(".walk-d >> nth=2");
  await page.click(".ex-use >> nth=0");
  await undone("a pick", /D3 → Pinecone/);
  await pick("node:vdb");
  await tool("Remove");
  await undone("a removed part", /Remove Vector index/);
  await pick("edge:web>api");
  await tool("Remove");
  await undone("a removed connection", /Disconnect Web client/);
  await pick("decision:d2");
  await page.click(".explain >> text=Reject it");
  await undone("a rejected decision", /Reject D2/);
  await pick("node:api");
  await tool("Rename");
  await wait(400);
  await page.keyboard.press("Control+a");
  await type("Gateway");
  await undone("a rename", /API server → Gateway/);
  await tool("Add part");
  await page.mouse.move(400, 690);
  await page.mouse.down();
  await page.mouse.move(520, 750, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.press("Enter");
  await wait(200);
  await type("Cache");
  await undone("a new part", /Add Cache/);
  await tool("Add note");
  await page.mouse.click(800, 650);
  await wait(200);
  await type("English PDFs only");
  await undone("a note", /English PDFs only/);

  // ---- Find, stepping, tracing ----
  await page.click(".glass-toggle");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("pinecone");
  await page.keyboard.press("Enter");
  await wait(500);
  const step = () => page.textContent(".ex-step span");
  assert.equal(await step(), "Decision 3 of 4");
  await page.keyboard.press("ArrowRight");
  await wait(400);
  assert.equal(await step(), "Decision 4 of 4");
  await pick("node:vdb");
  await page.click("text=Trace it on the board");
  await wait(500);
  const faint = await S(() => window.__wb.board.api.getSceneElements().find((e) => e.id === "node-s3").opacity);
  assert(faint < 50, "a part it can't reach should fade");
  await page.screenshot({ path: path.join(out, "trace.png") });
  await page.keyboard.press("Escape");
  await wait(400);
  assert.equal(await S(() => window.__wb.board.focus), null);
  assert.equal(await S(() => window.__wb.board.api.getSceneElements().find((e) => e.id === "node-s3").opacity), 100);
  await page.keyboard.press("Control+k");
  await page.screenshot({ path: path.join(out, "find.png") });
  await page.keyboard.type("draw as c4");
  await page.keyboard.press("Enter");
  assert.equal(await S(() => window.__wb.board.style), "c4");
  await S(() => localStorage.setItem("wb-diagram", "pictures"));
  await page.click('.lens:text-is("Pictures")');
  console.log("find, step, trace ok");

  // ---- the message box and the panel ----
  const h = () => S(() => document.querySelector("#ask").offsetHeight);
  const one = await h();
  await page.fill("#ask", "a\nb\nc");
  assert((await h()) > one + 20, "the box grows");
  await page.fill("#ask", "");
  assert.equal(await h(), one);
  const edge = await (await page.$(".panel-edge")).boundingBox();
  const width = () => S(() => document.querySelector(".agent").offsetWidth);
  const was = await width();
  await page.mouse.move(edge.x + 5, 450);
  await page.mouse.down();
  await page.mouse.move(edge.x - 95, 450, { steps: 4 });
  await page.mouse.up();
  assert(Math.abs((await width()) - was - 100) < 12, "the panel follows the drag");
  await page.dblclick(".panel-edge");
  assert.equal(await width(), was);
  console.log("message box, panel ok");

  // ---- a sticker, dragged ----
  await S(() => (document.activeElement.blur(), window.__wb.board.api.updateScene({ appState: { selectedElementIds: {}, selectedGroupIds: {} } })));
  await page.keyboard.press("Shift+Digit1"); // stepping may have panned it off the edge
  await wait(900);
  const at = await S(() => {
    const b = window.__wb.board, e = b.api.getSceneElements().find((x) => x.id === "node-web"), st = b.api.getAppState(), r = document.querySelector(".canvas.arch").getBoundingClientRect();
    return { x: (e.x + e.width / 2 + st.scrollX) * st.zoom.value + st.offsetLeft - r.left, y: (e.y + 70 + st.scrollY) * st.zoom.value + st.offsetTop - r.top };
  });
  await page.locator('.sticker:has-text("Why?")').dragTo(page.locator(".canvas.arch"), { targetPosition: at });
  await page.waitForFunction(() => window.__wb.transcript.messages.some((m) => m.decisions?.some((d) => d.kind === "sticker" && d.node === "web")), null, { timeout: 8000 });
  await page.waitForFunction(() => window.__wb.awaitingApproval, null, { timeout: 60000 });
  console.log("sticker ok");

  // ---- the write-up ----
  await page.click(".gate button.primary");
  await page.waitForFunction(() => window.__wb.board.model.phase === "complete" && !window.__wb.player.busy, null, { timeout: 180000 });
  await page.waitForSelector(".review");
  assert.match(await page.title(), /^✓ Done/);
  await page.click(".rv-copy");
  await page.waitForSelector(".rv-copy:has-text('Copied')");
  assert.match(await S(() => navigator.clipboard.readText()), /## Decisions[\s\S]*✓ Proven[\s\S]*```mermaid[\s\S]*## Worth a look/);
  await page.screenshot({ path: path.join(out, "review.png") });
  console.log("PR summary ok");

  // ---- a replay's scrubber ----
  await S((id) => window.__wb.startReplay(id, { instant: true }), REC);
  await page.waitForSelector(".scrub input");
  await page.focus(".scrub input");
  await page.keyboard.press("Home");
  await page.waitForFunction(() => window.__wb.replayT < 1000 && !Object.keys(window.__wb.board.model.nodes).length, null, { timeout: 5000 });
  await page.keyboard.press("End");
  await page.waitForFunction(() => window.__wb.board.model.phase === "complete", null, { timeout: 5000 });
  await page.screenshot({ path: path.join(out, "replay.png") });
  console.log("scrubber ok");

  // ---- the live-agent path: a recording's events as a live run would stream them ----
  const events = fs.readFileSync(path.join(root, "fixtures/recordings", `${REC}.jsonl`), "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((e) => !["meta", "meta-update", "decision"].includes(e.type));
  await S(async (evs) => {
    const s = window.__wb;
    await s.reset();
    s.mode = "agent";
    s.transcript.addUserMessage({ kind: "chat", text: "a task" });
    window.__rest = evs;
    while (window.__rest.length && !s.gate) s.onAgentEvent(window.__rest.shift());
  }, events);
  await page.waitForSelector(".gate .walk-d");
  await wait(500);
  assert.match(await page.title(), /^⏸ Plan ready/);
  await S(() => {
    while (window.__rest.length && !window.__wb.permission) window.__wb.onAgentEvent(window.__rest.shift());
  });
  await page.waitForSelector(".permit");
  assert.match(await page.title(), /Allow a command/);
  await S(() => {
    while (window.__rest.length) window.__wb.onAgentEvent(window.__rest.shift());
  });
  await page.waitForSelector(".review");
  console.log("live-agent path ok");
  await page.close();

  // ---- small windows: nothing wider than the page ----
  for (const [w, hh] of [[1100, 640], [800, 900], [390, 844]]) {
    const p = await open(w, hh);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth);
    assert(wide <= w, `${w}px window scrolls sideways (${wide})`);
    assert((await p.evaluate(() => document.querySelector(".canvases").offsetHeight)) > 240, `${w}px window: the board is too short`);
    await p.screenshot({ path: path.join(out, `w${w}.png`) });
    await p.close();
  }
  console.log("small windows ok");

  assert.deepEqual(errors, []);
  await browser.close();
  console.log("ALL OK");
})()
  .catch((e) => {
    console.error("FAILED:", e.message);
    process.exitCode = 1;
  })
  .finally(() => {
    copied.forEach((f) => fs.unlinkSync(f));
    if (process.exitCode) process.exit(1);
  });
