// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// Browser side of the agent runs API (server/runs.js): start a Claude Agent SDK run
// in a repo, follow its event stream, and answer it (plan approval, permissions, chat).

export async function getAgentStatus() {
  try {
    const res = await fetch("/api/runs/status");
    return res.ok ? await res.json() : { live: false };
  } catch {
    return { live: false };
  }
}

async function post(url, body) {
  // keepalive: a stop sent while the tab closes or reloads still reaches the server.
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: true });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// from: a saved run's id, to carry on from its board (with the board as it is now, and any edits that start it).
export const startRun = ({ repo, brief, from, board_state, edits, map }) => post("/api/runs", { repo, brief, from, board_state, edits, map });

// The board saved in a repo (whiteboard.zip, server/board-file.js): { file, saved: { project, goal,
// savedAt, latest, runs } | null }, file null when it's turned off. Opening it makes its runs saved
// runs here: { id } of the latest.
export async function getRepoBoard(repo) {
  const res = await fetch(`/api/runs/repo-board?repo=${encodeURIComponent(repo)}`);
  return res.ok ? res.json() : { file: null, saved: null };
}
export const openRepoBoard = (repo) => post("/api/runs/repo-board", { repo });

// ---- picking the repo (server/repos.js) ----
// A folder's subfolders: { path, parent, repo, crumbs, folders: [{ name, path, repo }], more }. With
// { near: <the repo field> } instead of a path, the folder the picker should open on.
export async function listFolders({ path, near }) {
  const res = await fetch(`/api/runs/folders?${new URLSearchParams(path ? { path } : { near: near ?? "" })}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Couldn't list folders (${res.status})`);
  return data;
}
// git clone into sandbox/<name> -> { path, name }; throws with git's error.
export const cloneRepo = (url) => post("/api/runs/clone", { url });

// ---- saved runs ----
export async function listRecordings() {
  try {
    const res = await fetch("/api/runs/recordings");
    return res.ok ? await res.json() : [];
  } catch {
    return [];
  }
}

export async function loadRecording(id) {
  const res = await fetch(`/api/runs/recordings/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`Couldn't load recording ${id} (${res.status})`);
  return (await res.text())
    .split("\n")
    .filter((l) => l.trim())
    .flatMap((l) => {
      try {
        return [JSON.parse(l)];
      } catch {
        return []; // a line cut off by a crash
      }
    });
}

// A run that carried on from another, and so on back: each run's events, oldest first.
export async function loadChain(id, depth = 50) {
  const chain = [];
  const seen = new Set();
  for (let at = id; at && !seen.has(at) && chain.length < depth; ) {
    seen.add(at);
    const events = await loadRecording(at);
    chain.unshift(events);
    at = events.find((e) => e.type === "meta")?.from;
  }
  return chain;
}

export const decisionsUrl = (id) => `/api/runs/recordings/${encodeURIComponent(id)}/decisions`;
export const controlRun = (id, body) => post(`/api/runs/${id}/control`, body);
// The board as it is now, answering the agent's read_board request (its id from the event stream).
export const replyBoard = (id, body) => post(`/api/runs/${id}/board`, body);

// Calls onEvent for every event of the run, from the beginning, until the run closes or signal aborts.
export async function followRun(id, { onEvent, signal }) {
  const res = await fetch(`/api/runs/${id}/events`, { signal });
  if (!res.ok) throw new Error(`Couldn't follow the run (${res.status})`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buf += decoder.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      if (line.trim()) onEvent(JSON.parse(line));
    }
  }
}
