// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// End-to-end check in headless Chromium, with real clicks and keys: the whole tour; every kind of
// change, and undoing it; finding, routes and what depends on what; every view and every download;
// a real recorded run replayed, and the same run fed through the live-agent path, checking what the
// app sends back; 50 decisions; and small windows. Pictures of each step land in the out folder.
//
//   npm run dev     # in another terminal
//   NODE_PATH=$(npm root -g) node scripts/check.cjs [out-dir]
//
// CHROMIUM=/path uses that browser; AXE=/path/to/axe.min.js adds an accessibility check.
const { chromium } = (() => { try { return require("playwright"); } catch { return require("playwright-core"); } })();
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const URL = process.env.WB_URL || "http://localhost:5199/", out = process.argv[2] || "check-shots", root = path.join(__dirname, "..");
const REC = "6e0ae61d", events = fs.readFileSync(path.join(root, `fixtures/recordings/${REC}.jsonl`), "utf8").trim().split("\n").map((l) => JSON.parse(l));
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const errors = [];
  const open = async (init, arg) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && !/404/.test(m.text()) && errors.push(m.text()));
    if (init) await page.addInitScript(init, arg);
    await page.goto(URL);
    await page.waitForSelector("h1");
    return page;
  };
  const shot = (page, name) => page.screenshot({ path: path.join(out, `${name}.png`) });
  const fast = (page, n = 60) => page.evaluate((x) => (window.__wb.player.speed = x), n);
  const main = '[data-tour="main"]', settle = (page) => page.waitForTimeout(250);
  const axe = async (page, where) => {
    if (!process.env.AXE) return;
    await page.evaluate(fs.readFileSync(process.env.AXE, "utf8"));
    const bad = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }).then((r) => r.violations.map((v) => `${v.id}: ${v.nodes[0].target}`)));
    assert.deepEqual(bad, [], `accessibility, ${where}`);
  };
  const step = async (name, fn) => { await fn(); console.log(`✓ ${name}`); };

  await step("the tour, start to finish", async () => {
    const p = await open(), title = (t) => p.waitForSelector(`.tour h2:has-text("${t}")`, { timeout: 90000 });
    await shot(p, "start");
    await axe(p, "start");
    await p.click("text=Take the tour");
    await p.click(".tour .main");
    await fast(p);
    await title("question for you");
    await shot(p, "tour-answer");
    await p.click(main);
    await p.click('.choices button:has-text("50 MB")');
    await title("Change one of its choices");
    await p.click("[data-part=vdb]");
    await p.click('.choices button:has-text("Pinecone")');
    await title("Approve it");
    await p.click(main);
    await fast(p);
    await p.waitForSelector("[data-tour=permit]", { timeout: 90000 });
    await axe(p, "permission");
    await shot(p, "permission");
    await p.click("text=Allow once");
    await title("A check failed");
    await p.waitForSelector(".ring");
    await p.click("[data-part=worker]");
    assert.match(await p.innerText(".popup"), /Changed because a check failed/);
    await p.keyboard.press("Escape");
    await p.waitForSelector("text=Review what changed", { timeout: 90000 });
    await p.click(main);
    assert.match(await p.innerText(".side"), /False claim\s+README\.md/i);
    await settle(p);
    await shot(p, "review");
    await axe(p, "review");
    await p.click("text=Copy as a pull request");
    assert.match(await p.evaluate(() => navigator.clipboard.readText()), /Pinecone/);
    await p.click("[data-tour=views]");
    await title("all of it");
    await p.click(".tour .main");

    const keys = await p.locator("[data-view]").evaluateAll((l) => l.map((x) => x.dataset.view));
    assert.deepEqual(keys, ["Architecture", "System", "Components", "Data flow", "Database", "Sequence", "Activity", "Classes", "Decisions", "Timeline"]);
    await shot(p, "views");
    await axe(p, "views");
    for (const [label, ext] of [["PowerPoint", "pptx"], ["Word", "docx"], ["PDF", "pdf"], ["Image", "zip"]]) {
      const [d] = await Promise.all([p.waitForEvent("download", { timeout: 90000 }), p.click(`.bar button:text-is("${label}")`)]);
      assert.equal(d.suggestedFilename(), `DocQA plan.${ext}`);
      await d.saveAs(path.join(out, d.suggestedFilename()));
      assert.ok(fs.statSync(path.join(out, d.suggestedFilename())).size > 20000, `${label} is empty`);
      await p.waitForSelector("text=Downloaded");
      await settle(p);
    }
    for (const k of keys) {
      await p.click(`[data-view="${k}"]`);
      await settle(p);
      await shot(p, `view-${k.toLowerCase().replace(" ", "-")}`);
      await p.keyboard.press("Escape");
    }
    await p.context().close();
  });

  await step("changing the plan, and taking changes back", async () => {
    const p = await open();
    await p.click("text=Watch the demo");
    await fast(p);
    await p.waitForSelector("text=Answer 1 question", { timeout: 90000 });
    await settle(p);
    await shot(p, "board");
    await axe(p, "board");
    const diff = () => p.evaluate(() => window.__wb.board.diff().map((d) => d.kind));
    await p.click(main);
    await settle(p);
    await shot(p, "question");
    await axe(p, "question");
    await p.fill("[data-say]", "75 MB");
    await p.keyboard.press("Enter");
    assert.deepEqual(await diff(), ["answer"], "a typed answer");
    const vdb = await p.locator("[data-part=vdb]").boundingBox();
    await p.mouse.click(vdb.x + 60, vdb.y + 120); // through the greyed-out board, straight to another part
    await settle(p);
    await shot(p, "decision");
    await p.click("text=See inside");
    await p.click("text=Change this part");
    await p.fill("#part-name", "Search index");
    await p.click('button:text-is("Rename")');
    await p.selectOption("#part-to", "llm");
    await p.click('button:text-is("Connect")');
    await p.click("text=Disconnect Ingest worker");
    await settle(p);
    await shot(p, "change");
    await p.keyboard.press("Escape");
    await p.click("[data-part=s3]");
    await p.click("text=Change this part");
    await p.click("text=Remove it");
    await p.fill("[data-say]", "Sign in");
    await p.click('[role=option]:has-text("Add")');
    assert.deepEqual(await diff(), ["answer", "rename", "link", "unlink", "remove", "add"]);
    assert.equal(await p.locator("[data-part]").count(), 7);
    await shot(p, "changed");
    for (let n = 5; n >= 0; n--) {
      await p.click(".undo");
      assert.equal((await diff()).length, n);
    }
    assert.equal(await p.locator("[data-edge]").count(), 7, "the board is back as the agent drew it");
    await p.click(".routes button:first-child");
    assert.equal(await p.locator(".step").count(), 4);
    await shot(p, "route");
    await p.keyboard.press("Escape");
    await p.keyboard.press("Control+k");
    await p.keyboard.type("pinecone");
    await settle(p);
    await shot(p, "find");
    await p.keyboard.press("ArrowDown");
    await p.keyboard.press("Enter");
    assert.equal(await p.innerText(".popup h2"), "Where embeddings live");
    await p.click("text=See inside");
    await p.click("text=Change this part");
    await p.click("text=See what depends on it");
    assert.match(await p.innerText(".now"), /could affect/);
    await p.click("text=Show everything");
    await p.click("[data-part=s3]");
    await p.click("text=Change this part");
    await p.click("text=Remove it");
    await p.click("text=Approve as it is");
    await fast(p);
    await p.waitForSelector("text=Review what changed", { timeout: 90000 });
    assert.equal(await p.locator("[data-part=s3]").count(), 0, "the agent took it out");
    assert.equal(await p.locator(".chip.need").count(), 0, "nothing still asks");
    await p.click("text=Conversation");
    await settle(p);
    await shot(p, "conversation");
    await axe(p, "conversation");
    await p.context().close();
  });

  // A server in the page: it plays the recording like a live run, stops where the agent waits
  // for you, and keeps what the app sends.
  const server = ({ events, saved }) => {
    const real = window.fetch.bind(window), json = (x) => Promise.resolve(new Response(JSON.stringify(x), { headers: { "content-type": "application/json" } }));
    window.__sent = [];
    let resume = null;
    window.fetch = (url, opt) => {
      const u = String(url);
      if (!u.includes("/api/runs")) return real(url, opt);
      if (u.endsWith("/status")) return json({ live: !saved, defaultRepo: "/repo/linkshort", model: "test" });
      if (u.endsWith("/recordings")) return json(saved ? [{ id: "r1", project: "linkshort expiry", repo: "/repo/linkshort", startedAt: "2026-10-25T03:01:40Z", phase: "complete" }] : []);
      if (u.includes("/recordings/")) return Promise.resolve(new Response(events.map((e) => JSON.stringify(e)).join("\n")));
      if (u.includes("repo-board")) return json({ file: null, saved: null });
      if (u.endsWith("/control")) { const b = JSON.parse(opt.body); window.__sent.push(b); if (b.type !== "stop") { resume?.(); resume = null; } return json({ ok: true }); }
      if (u.endsWith("/events")) {
        const enc = new TextEncoder();
        return Promise.resolve(new Response(new ReadableStream({
          async start(c) {
            for (const e of events) {
              if (["meta", "meta-update", "decision", "user"].includes(e.type)) continue;
              c.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
              if (e.type === "gate" || e.type === "permission") await new Promise((ok) => (resume = ok));
              else if (e.type === "op") await new Promise((ok) => setTimeout(ok, 5));
            }
          },
        })));
      }
      window.__sent.push(JSON.parse(opt.body));
      return json({ id: "r1" });
    };
  };

  await step("a live run: the task, a correction, approval, permissions, the review", async () => {
    const p = await open(server, { events }), sent = () => p.evaluate(() => window.__sent);
    await p.waitForSelector("#ask");
    await shot(p, "start-live");
    await axe(p, "start, live");
    await p.fill("#ask", "Let links expire after a given number of days");
    await p.click("text=Plan it");
    await p.waitForSelector("text=Approve and build", { timeout: 30000 });
    await settle(p);
    await shot(p, "live-plan");
    const id = await p.evaluate(() => window.__wb.board.homes().d4);
    await p.click(`[data-part="${id}"]`);
    for (let i = 0; i < 5 && (await p.innerText(".popup h2")) !== "expiresInDays validation"; i++) await p.click('.popup .rowlink:has-text("expiresInDays")');
    await p.fill("[data-say]", "cap it at 365 days");
    await p.keyboard.press("Enter");
    await p.waitForSelector("text=Approve and build", { timeout: 30000 });
    await p.keyboard.press("Escape");
    await p.click(main);
    for (let i = 0; i < 3; i++) {
      await p.waitForSelector("[data-tour=permit]", { timeout: 30000 });
      await p.click("text=Allow once");
      await settle(p);
    }
    await p.waitForSelector("text=Review what changed", { timeout: 30000 });
    const s = await sent();
    assert.deepEqual(s.map((x) => x.type ?? "start"), ["start", "chat", "approve", "permission", "permission", "permission"]);
    assert.match(s[1].text, /^About D4 \(expiresInDays validation\): cap it at 365 days$/);
    assert.equal(s[0].repo, "/repo/linkshort");
    await shot(p, "live-done");
    await p.context().close();
  });

  await step("a saved run: replay, scrub, skip to the end, carry on", async () => {
    const p = await open(server, { events, saved: true });
    await p.click('[aria-label^="Replay"]');
    await p.waitForSelector("[data-part]", { timeout: 30000 });
    await p.locator(".scrub input").fill(String(40000));
    await p.waitForFunction(() => window.__wb.replayT >= 39000);
    assert.equal(await p.evaluate(() => window.__wb.board.model.phase), "planning");
    await shot(p, "replay");
    await axe(p, "replay");
    await p.click("text=Skip to the end");
    await p.waitForSelector("text=Carry on from here");
    await p.click(main);
    assert.equal(await p.evaluate(() => window.__wb.mode), "demo");
    await p.context().close();
  });

  await step("12 parts and 50 decisions, at five window sizes", async () => {
    const p = await open();
    await p.click("text=Watch the demo");
    await p.waitForSelector("[data-part]");
    await p.evaluate(() => {
      const s = window.__wb, b = s.board;
      s.player.stop();
      b.reset();
      const names = ["Web client", "Mobile app", "API gateway", "Sign in", "Search service", "Payments", "Email sender", "Job queue", "Image storage", "Orders database", "Analytics", "Claude API"], kinds = ["client", "client", "service", "service", "service", "external", "service", "queue", "data", "data", "service", "external"];
      const all = [{ op: "project", name: "Shop" }, { op: "phase", name: "planning" }, ...names.map((n, i) => ({ op: "node", id: `n${i}`, name: n, kind: kinds[i], col: i % 3, row: 0 })),
        ...[[0, 2], [1, 2], [2, 3], [2, 4], [2, 5], [2, 7], [7, 6], [7, 8], [2, 9], [4, 9], [4, 11], [9, 10], [3, 9]].map(([a, c]) => ({ op: "edge", from: `n${a}`, to: `n${c}` })),
        ...Array.from({ length: 50 }, (_, i) => ({ op: "decision", id: `d${i}`, title: `Decision ${i + 1}`, chose: "Option A", over: "Option B, Option C", why: "It fits the data we have.", affects: `n${i % 12}`, needs: i % 13 === 4 ? "Hard to change later" : "" }))];
      for (const a of all) b.apply(a);
      s.stage = "planning";
      s.notify();
    });
    await p.waitForSelector("text=Review 4 that need you");
    await shot(p, "fifty");
    for (const [w, h] of [[1920, 1080], [1440, 900], [1100, 760], [820, 1100], [390, 844]]) {
      await p.setViewportSize({ width: w, height: h });
      await settle(p);
      await shot(p, `size-${w}`);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}: the page scrolls sideways`);
      await p.click(main);
      await settle(p);
      const box = await p.locator(".popup").boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= w && box.y >= 0 && box.y + box.height <= h, `${w}: the pop-up runs off the window`);
      await shot(p, `size-${w}-open`);
      await axe(p, `${w} wide`);
      await p.keyboard.press("Escape");
    }
    await p.context().close();
  });

  assert.deepEqual(errors, [], "errors in the page");
  await browser.close();
  console.log(`All good. Pictures in ${out}/`);
})().catch((e) => {
  console.error("FAILED:", e.message);
  process.exit(1);
});
