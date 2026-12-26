# Agent Whiteboard: the full reference

Everything about the app in one place. The [README](../README.md) is the short version.

A coding agent works in a repo while a board shows what it's doing: its plan, the parts of the system it's touching, and how far along it is. You steer it by changing the board.

**New here?** Read the [step-by-step tutorial](TUTORIAL.md) (no API key needed), or open the app and press **Take the tour**.

![The plan for a chat-with-your-PDFs app on the board](../screenshots/board.png)

The board is pictures first: each part has one, with a short name, and the words are a click away.

## The screen

- **Top:** the project, its stage (Planning, Building, Verifying, Shipping, Finished), and **New board**, **Conversation**, **Views and export**.
- **Board:** a picture for each part, lines for connections, and a label above each part for the decisions behind it. The routes are listed at the top left; what the agent is doing now is at the top right, along with **Undo**.
- **Bottom:** one box to ask, change or find anything, and one main button that is always the next thing to do. There is at most one quieter button beside it.

Yellow only ever means "needs you" and red only ever means "a check failed". The browser tab says when it needs you.

**Layout.** The agent's 3 by 3 grid is used as it is. A bigger plan gets a wider grid, with connected parts placed next to each other, and smaller cards as it grows. Lines are straight with right angles, go round the parts, and never share an end point. Under 720 px wide, the parts become a list and pop-ups open from the bottom.

**Pictures.** `src/engine/pictures.js` has 24, chosen from the part's name, then its tools, then its kind. A part with a screenshot shows that instead.

## Views and exports

| View | Notation | From |
| --- | --- | --- |
| Architecture | The board, with its two main routes | `node`, `edge`, `flow` |
| Screens | Screenshots you add from **Change this part**: capture a tab, choose an image, or paste one. They stay in this browser | you |
| System | C4 container diagram | `node`, `edge` |
| Components | C4 component diagram | `part` |
| Data flow | Gane-Sarson | `node`, `edge` |
| Database | Entity relationships, crow's foot | `table` |
| Sequence, Activity | UML, one page for each route | `flow` |
| Classes | UML | `class` |
| Decisions | The log, and in Word a full record each (status, context, options, decision, why, confirmation) | `decision`, `question`, `assumption` |
| Timeline | Stages, your moves, test runs, one line per decision | the run's events |

Each is drawn once as a list of shapes (`src/files/diagrams.js`), and every format is made from those same shapes: SVG on screen, editable shapes and text in PowerPoint, vectors in PDF, PNG for images and Word. In PowerPoint the lines aren't glued to the boxes, so moving a box leaves its lines behind. A PDF page with letters its font lacks (Japanese, say) goes in as a picture.

**Copy for GitHub** copies Mermaid for the views that have a form of it. **Copy as a pull request** and **Decision records** are in the review.

## Setup

Needs Node 20+ and git.

```bash
git clone https://github.com/ghanemja/whiteboard.git
cd whiteboard
npm install
cp .env.example .env.local   # optional, to run a real agent: put your Anthropic API key in it as AGENT_KEY
npm run dev                  # http://localhost:5199; makes the sample repo (sandbox/linkshort) the first time
```

- **Nothing set:** a scripted demo plays, and its intro says how to run a real agent.
- **Sample repo:** `npm run sandbox` resets `sandbox/linkshort` to how it started.
- **With a model** ([Models](#models): a key for Anthropic's API, or a URL for anything else): the repo field starts at the sandbox (or `AGENT_REPO`); type any local folder, **Browse** for one (git repos are marked), or **Clone** a git URL into `sandbox/`; then describe a task and start. A [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk) session works in that folder and asks before every shell command.
- **Saved runs:** `cp fixtures/recordings/* recordings/` adds three real runs under "Saved boards".
- **Tests:** `npm test`.
- **Settings** (`.env.local`): `AGENT_URL`, `AGENT_KEY`, `AGENT_MODEL` ([Models](#models)), `AGENT_EFFORT` (default `low`), `AGENT_REPO` (default repo), `AGENT_ENGINE` to run another coding agent instead of Claude ([Codex](#codex), or `gemini`, `opencode`, `cursor`, `copilot` and other [ACP agents](#other-agents)), `AGENT_COMMAND` for any other ACP agent, `AGENT_SHORTHAND` ([Shorthand mode](#shorthand-mode), on by default), `AGENT_BOARD_FILE` (the board saved in the repo, default `whiteboard.zip`, or `off`; [Saved boards](#saved-boards-and-decision-logs)).

## Models

Three settings in `.env.local`. Leave them all empty and the scripted demo plays.

| Setting | What it is |
| --- | --- |
| `AGENT_URL` | Where the model is. Leave it empty for Anthropic's API. Anything that speaks the Anthropic Messages API works. |
| `AGENT_KEY` | Its key. Leave it empty for a local server. |
| `AGENT_MODEL` | The model's name there (default `claude-opus-5-5`). |

| To use | `AGENT_URL` | `AGENT_KEY` | `AGENT_MODEL` |
| --- | --- | --- | --- |
| Anthropic's API | | your API key | |
| A local model with [Ollama](https://docs.ollama.com/api/anthropic-compatibility) 0.14+ | `http://localhost:11434` | | `qwen3-coder` |
| OpenAI, Gemini and others through [LiteLLM](https://docs.litellm.ai/docs/proxy/client_setup/claude_code) | `http://localhost:4000` | its key | a `model_name` from its config |
| Many models through [OpenRouter](https://openrouter.ai/docs/guides/guides/claude-code-integration) | `https://openrouter.ai/api` | your OpenRouter key | e.g. `moonshotai/kimi-k2` |

Restart `npm run dev` after changing them; the **Agent** badge at the top of the panel shows where the agent is running (hover it). For Ollama, first run `ollama pull qwen3-coder` and start the server with enough context: `OLLAMA_CONTEXT_LENGTH=64000 ollama serve`.

- **How it works:** the agent is the [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk) (the engine behind Claude Code): its file and shell tools, permission prompts, plan mode and the board's `update_board` and `read_board` tools. The server passes these three settings to it as the variables it reads. For a URL other than Anthropic's, the same model also does the SDK's background work.
- **Non-Claude models are unofficial.** The board needs a model that calls tools reliably, because it draws only through `update_board`. A weaker model may write the code but draw little on the board. Use the strongest coding model you can run, with at least 64K of context. Only Anthropic's API has been tested with this app so far.
- **Claude on Bedrock, Vertex AI or Foundry:** set Claude Code's own variables instead (`CLAUDE_CODE_USE_BEDROCK=1` and AWS credentials, `CLAUDE_CODE_USE_VERTEX=1` with `CLOUD_ML_REGION` and `ANTHROPIC_VERTEX_PROJECT_ID`, `CLAUDE_CODE_USE_FOUNDRY=1` with `ANTHROPIC_FOUNDRY_RESOURCE`); see the [Bedrock](https://code.claude.com/docs/en/amazon-bedrock), [Vertex AI](https://code.claude.com/docs/en/google-vertex-ai) and [Foundry](https://code.claude.com/docs/en/microsoft-foundry) guides. The `ANTHROPIC_*` variables Claude Code reads also work.
- **Other coding agents:** [Codex](#codex), and any agent that speaks ACP: Gemini CLI, OpenCode, Cursor, GitHub Copilot, goose, Cline and more ([Other agents](#other-agents)). Through those, any model they can use.

### Codex

To run [OpenAI's Codex](https://developers.openai.com/codex) instead of Claude: install it and sign in (`npm i -g @openai/codex`, then `codex login`, or set `OPENAI_API_KEY`), and put `AGENT_ENGINE=codex` in `.env.local`. `AGENT_MODEL` and `AGENT_EFFORT` pick its model and effort (leave them empty for Codex's defaults); `CODEX_BIN` points at a `codex` that isn't on your PATH. Restart `npm run dev`: hovering the **Agent** badge says Codex.

It's the same board and the same steps. The differences:

- **Planning:** Codex has no plan mode, so it plans in a read-only first turn, and the end of that turn is the plan you approve. Approving gives it write access to the repo.
- **Commands:** it runs in Codex's sandbox and asks you only for commands that need more than that (network, files outside the repo). **Allow all** lets the rest through.
- **Cost:** Codex reports tokens, not dollars, so the end of a run shows no price. Billing is your ChatGPT plan or your OpenAI key.
- Each run starts its own `codex app-server` and gives it the run's board as an MCP server (`/api/runs/<id>/mcp`, with a per-run token). Your own `~/.codex/config.toml` still applies.
- If Codex can't connect to the board, the run stops before planning and says why.

### Other agents

Any coding agent that speaks the [Agent Client Protocol](https://agentclientprotocol.com) (ACP), the protocol editors such as Zed and JetBrains use to drive agents, can work the board: Gemini CLI, OpenCode, Cursor, GitHub Copilot, goose, Cline, Qwen Code and [the rest of the ACP registry](https://agentclientprotocol.com/overview/agents), plus Claude and Codex through their ACP adapters. Install the agent, sign in to it once in a terminal as you normally would, then name it in `.env.local` and restart `npm run dev`:

| Agent | `AGENT_ENGINE` | Install |
| --- | --- | --- |
| [Gemini CLI](https://github.com/google-gemini/gemini-cli) | `gemini` | `npm i -g @google/gemini-cli` |
| [OpenCode](https://opencode.ai) | `opencode` | `npm i -g opencode-ai` |
| [Cursor](https://cursor.com/docs/cli/acp) | `cursor` | `curl https://cursor.com/install -fsS \| bash` |
| [GitHub Copilot](https://github.com/features/copilot/cli/) | `copilot` | `npm i -g @github/copilot` |
| [goose](https://block.github.io/goose) | `goose` | its [install guide](https://block.github.io/goose/docs/getting-started/installation) |
| [Cline](https://cline.bot/cli) | `cline` | `npm i -g cline` |
| [Qwen Code](https://github.com/QwenLM/qwen-code) | `qwen` | `npm i -g @qwen-code/qwen-code` |
| [Kimi CLI](https://github.com/MoonshotAI/kimi-cli) | `kimi` | `uv tool install kimi-cli` |
| [Auggie](https://github.com/augmentcode/auggie) | `auggie` | `npm i -g @augmentcode/auggie` |
| [Kilo](https://kilo.ai/) | `kilo` | `npm i -g @kilocode/cli` |
| [Factory Droid](https://factory.ai/product/cli) | `droid` | `npm i -g droid` |
| [Mistral Vibe](https://github.com/mistralai/mistral-vibe) | `vibe` | `uv tool install mistral-vibe` |
| pi, through its [ACP adapter](https://github.com/svkozak/pi-acp) | `pi` | `npm i -g pi-acp`, and pi itself |
| Claude, through its [ACP adapter](https://github.com/agentclientprotocol/claude-agent-acp) | `claude-acp` | `npm i -g @agentclientprotocol/claude-agent-acp` |

Any other ACP agent: set `AGENT_COMMAND` to the command that starts it in ACP mode, such as `AGENT_COMMAND=npx -y @google/gemini-cli --acp` (nothing to install first) or `AGENT_COMMAND=/path/to/my-agent --acp`. `AGENT_ENGINE` then names it on the **Agent** badge. A command for a named agent replaces the one in the table (`server/acp-agents.js`).

- **Any model:** the agent uses whatever model its own settings say. OpenCode, goose, Cline, Kilo and others take OpenAI, Gemini, OpenRouter, local models and many more there. If the agent offers a choice of models (or thinking levels) over ACP, `AGENT_MODEL` (or `AGENT_EFFORT`) picks one by its id or name.
- **Planning:** ACP has no plan approval of its own. An agent with a plan mode (Claude's adapter, OpenCode) plans in it, and its asking to leave plan mode is the gate; otherwise, as with Codex, the end of its planning turn is the plan. While it plans, the whiteboard turns down every edit it asks to make.
- **Building:** once you approve, edits inside the repo go ahead, and commands (and edits outside the repo) ask you: **Allow once**, **Allow all** or **Deny**. An agent that its own settings let run commands without asking won't ask.
- **The board** reaches it as an MCP server: over HTTP with the run's token, or, for an agent that takes MCP servers only as commands, through `server/board-stdio.js`. ACP has no system prompt, so the board's instructions open the first message.
- **Signing in:** an agent that isn't signed in stops the run before planning and says so. Run it once in a terminal and sign in, or set `AGENT_AUTH` to one of the ways in that the message lists.
- **Cost** shows at the end of a run when the agent reports it in dollars.
- **Your agent's own settings apply**, unlike Claude's run, which loads only the repo's: its config, its hooks, its permission rules.
- **Tested:** Claude's ACP adapter, live in the app on the sample task (plan, a correction, approve, build): both gates came up (its asking to leave plan mode, then the end of a planning turn), 8 of 8 tests passed, every decision was proven, $0.55. OpenCode as far as its first model call (the test machine has no key it can use): it took the board over HTTP, and its model, effort and plan mode were set over ACP. A scripted ACP agent covers the rest in `test/acp-run.test.js`. The other agents in the table speak the same protocol but haven't been run with the whiteboard yet.

### Shorthand mode

On by default; `AGENT_SHORTHAND=off` in `.env.local` turns it off. It changes how the agent talks to the board, not what it draws:

- **Board ops as lines.** The agent sends `update_board` one op per line instead of JSON: `edge web>api via=HTTP api="POST /ask"` rather than `{"op":"edge","from":"web","to":"api",…}`. The server parses each line into the same op and checks it; a line it can't read comes back with its number and the reason, and the rest are drawn. `read_board` answers in the same lines.
- **Only the tools it uses.** A Claude run gets Read, Glob, Grep, Edit, Write, Bash and ExitPlanMode (the plan gate), not all of Claude Code's built-in tools. That's most of the saving: its first request drops from about 41,800 tokens to 15,200 here (a cloud container ships extra tools, so a local install saves less). It can't search the web or start subagents.
- **Terse chat.** Results first, file:line and numbers, no filler; names, errors, questions for you and the final summary stay whole.

Measured live on the same task and correction, a run cost $0.39 instead of $0.67 with a cold cache, and $0.27 instead of $0.38 with a warm one, with the same tests passing and every decision proven ([the numbers](TOKEN_STUDY.md#shorthand-mode)). Codex and ACP agents get the lines and the terse chat; they keep their own tools.

**What the board costs in tokens:** [docs/TOKEN_STUDY.md](TOKEN_STUDY.md) compares it with a chat assistant and with the same agent without the board (counted with `scripts/token-study.mjs`; set `ANTHROPIC_API_KEY` for exact Claude counts).

## What happens in a run

Not everything you type is a change. The agent's first step for each request is to classify it, and the board records which (its `request` op): a **question** ("How does a short link get resolved?") gets an answer in the Conversation, with the parts it's about drawn on the board, and nothing to approve: no plan, no files changed. A **change** goes through the steps below. Ask either at any point, in the same box. After a build, a new request puts the agent back in read-only mode: a change gets planned and approved again before anything is built. In a live check, a question was answered in 20 s with no gate and no files touched, and a change asked next in the same box came back as a plan at the gate.

1. **Plan.** The agent starts in plan mode: it can read the repo but not change it. It draws the parts the task involves and their connections, then asks to go on. That request waits for you.
2. **Review.** Answer what needs you, change what you like (see [Steering from the board](#steering-from-the-board)), then approve.
3. **Build and verify.** The agent edits files, which is allowed inside the repo once the plan is approved, and each part says whether it's being built, built, checked, failed or live. It asks before every shell command: **Allow once**, **Allow all in this run**, or **Don't allow**.
4. **Afterwards** the session stays open: changes, questions and new tasks become new turns. **Stop building** stops the agent, and **New board** starts over. Closing the tab stops it, and an idle agent stops after 15 minutes (an hour while it waits on you).

## Steering from the board

Your changes are held until you send them, and shown on the board as if they'd happened. **Undo** takes back the last one.

| Change | Where |
| --- | --- |
| Pick another option for a decision | its pop-up; typing in the box with it open sends "About D2 (…)" |
| Drop a decision | **Drop it**, while the plan waits for you |
| Answer a question, correct an assumption | its pop-up, or type while it's open |
| Rename, connect, disconnect, remove a part | **See inside**, then **Change this part** |
| Leave a part exactly as it is | the same place |
| Add a part | type its name in the box and choose **Add** |

At the plan gate, **Approve and build** sends them with the approval and the agent folds them in. **Update the plan first** sends them back for a new plan. At any other time the main button says **Send 2 changes**. **Ask why** goes straight away, and its answer shows in the pop-up.

Once sent, a change stays drawn as you left it until the agent's turn ends. Then the board shows what the agent did with it.

**What needs you.** Open questions, and decisions the agent marked with `needs`: a few words on why you should weigh in, for choices that are costly to undo or a matter of taste. The main button goes through them in order. **Approve as it is** passes over them; the review lists any question left unanswered.

## Checking what it says

- **Claims.** In the Conversation, a checkable claim is marked Checked, Not true or Can't tell, with the reason on hover. Test claims are compared with the runner's counts, file claims with git, and "I ran X" with the commands run.
- **What it changed.** Taken from git, not the agent's summary: the working tree against how the run found it. A part's changed files are under **See inside**, and the review lists all of them.
- **Review.** When a run ends: failed or missing checks, false or unverified claims, open questions and assumptions, files changed that no part owns, whether it's committed, the last test run, and commands you didn't allow. Each links to where to look.
- **The log.** **Download the log**, at the end of the Conversation, saves everything as Markdown.

## Saved boards and decision logs

Every run is saved in `recordings/` (git-ignored) while it happens:

- `<id>.jsonl`: every event with its time: what the agent drew, said, read, edited and ran, and what you did (approvals, board edits, messages, allowed or denied commands). It's also where the agent's session id is kept.
- `<id>.decisions.md`: a readable log of the development decisions. It's the handoff document for whoever picks the work up next. It opens with the current plan (goal, an architecture table with layers, libraries and interfaces, the diagrams as Mermaid (container view, data flow, data model, and each flow), connections, its questions and assumptions, the files it changed and which component owns each, and each decision with what it beat, why, its evidence, what it replaced and why, its check and its proof), then a timeline: the plan the agent proposed, what you approved, challenged or changed, every decision the agent revised, each decision proven or failed (by the agent or by a test run), every command you allowed, and how the run ended, each with its time.

The first screen lists the five newest. Click one to open it as it ended, press **Replay** to watch it, or **Log** for its decision log.

**A replay has a slider.** Drag it to any moment. Its yellow marks are what you did, the red ones failed test runs.

**The board is a living document.** **Carry on from here** on a saved run keeps its board (played to the end) instead of clearing it. With an API key, whatever you send next (a message, board edits) starts a new session on that board: the server rebuilds the board for itself from the saved run, gives the agent that run's decision log as its handover (plus the board as it is now), and records the new run as carrying on from it (`from` in its recording, "Carries on from" in its decision log). The agent keeps the parts, decisions and ids and changes what the new task needs; new decisions continue the numbering. Replaying or opening the new run starts from the board it carried on from, all the way back. A live run whose agent has stopped (idle, ■, or an error) carries on the same way. ↺ still starts over from an empty board.

**The board lives in the repo, too.** At the end of every turn the server saves the board in the repo it's about, as `whiteboard.zip` at its root: the run and every run it carried on from (the same files as `recordings/`), plus the latest decision log as `decisions.md`, readable without the app. It isn't counted as the agent's change. Commit it, and whoever opens the repo next starts from the same board: when you pick a repo, the start screen says whether it has one. With one, your task carries on from it (**Open it** shows it first); the zip's runs become saved runs on your machine. Without one, the agent first maps the code as it is onto the board (every component that matters, their connections, the parts inside, the main flows, the tables, and the architectural choices already in the code, as accepted decisions with their evidence), then plans your task on that map in the same turn. **Just map it** draws the map with no task: no plan to approve, and the task you type next goes to the same session. `AGENT_BOARD_FILE` names another file, or `off` turns all of this off.

Claude's run loads the repo's project settings and `CLAUDE.md`, not your global Claude Code settings or hooks (Codex and ACP agents run with their own settings). A repo's own settings can run commands (hooks) as soon as the agent starts there, so only run it on, or clone, repos you trust. It's told never to push, publish or deploy; "Ship" means tests pass and docs match.

**Clone** runs `git clone` with no shell and never waits for a password: a private repo works only if git is already signed in (an SSH key, or a saved login). It takes https://, ssh://, git:// and `git@host:path` URLs.

## How it fits together

| File | Role |
| --- | --- |
| `server/runs.js` | One Agent SDK `query()` per run: the in-process `update_board` MCP tool, plan gate and permission prompts via `canUseTool`, activity events, `/api/runs` endpoints |
| `server/recordings.js` | Writes each run to `recordings/` (events + decision log), lists and serves them |
| `server/board-tool.js` | The `update_board` and `read_board` tools: their schemas and replies, shared by both ways of serving them |
| `server/codex-run.js` | `CodexRun`: Codex as the agent, through `codex app-server` (JSON-RPC over stdio). Plans in a read-only turn (the gate), builds in a workspace-write one; its command approvals are the permission prompts |
| `server/acp-run.js` | `AcpRun`: any ACP agent as the agent (JSON-RPC over stdio). Plans in its plan mode or a planning turn (the gate), turns down edits until the plan is approved; its permission requests are the prompts |
| `server/acp-agents.js` | The ACP agents `AGENT_ENGINE` names, how to start and install each, and `AGENT_COMMAND` |
| `server/board-mcp.js` | The same tools as an MCP server over HTTP, for agents other than Claude's in-process run (Codex, ACP agents): each run's board at `/api/runs/<id>/mcp`, behind that run's bearer token |
| `server/board-stdio.js` | That MCP server as a command (stdio), for an ACP agent that takes MCP servers only that way |
| `server/changes.js` | What a run changed in the repo, from git: working-tree snapshots through a throwaway index, and their diff |
| `server/repos.js` | Picking the repo: a folder's subfolders for Browse (names only, git repos marked), and Clone (`git clone` into `sandbox/`) |
| `server/instructions.js` | What the agent is told about the board (appended to the Claude Code system prompt) |
| `src/agent/live.js` | Browser side of `/api/runs`: start, follow the event stream, send approvals and messages, list folders, clone |
| `src/ui/App.jsx` | The screen: what's open, sending changes, the tour, permissions, screenshots |
| `src/ui/Stage.jsx` | The board: cards, lines, labels, following a route |
| `src/ui/Details.jsx` | The pop-up on a part: decision, question, inside, files, change |
| `src/ui/Bar.jsx`, `Side.jsx`, `Start.jsx`, `Tour.jsx`, `RepoPicker.jsx` | The bottom bar with find; the conversation, review and replay slider; the first screen; the tour's card; choosing a repo |
| `src/ui/show.js` | Pure: what the interface says (labels, the main button, the review's inputs) |
| `src/ui/Views.jsx`, `src/files/diagrams.js`, `shapes.js`, `download.js` | Views and export: the screen, each diagram as shapes, shapes as SVG, and the PowerPoint, Word, PDF and image files |
| `src/ui/screens.js` | Screenshots: capture, shrink, keep in IndexedDB |
| `src/styles.css` | The look: Hanken Grotesk, white cards on pale grey, navy ink |
| `src/engine/board.js` | The model of the plan and your unsent changes: applies the agent's ops, `diff()`, `undo()`, what needs you. No drawing |
| `src/engine/layout.js` | Where cards go, and right-angled lines that keep clear of them |
| `src/engine/pictures.js` | The 24 pictures, and which part gets which |
| `src/engine/session.js` | Routes agent events to the board and the transcript; plan gate and permission state; keeps the run's timed events for the Timeline and seeks replays; keeps a finished board and carries on from it |
| `src/engine/timeline.js` | Pure: `buildTimeline(events)` (lanes, marks, causes, the time axis with waits compressed), `timeToX` |
| `src/engine/palette.js` | Phases, and the states of a decision and its check |
| `src/engine/views.js` | The views of one model, shared with the server: C4 labels, layers and what's inside them (parts, links), flows, data-flow roles and numbering, table columns, sentence case, and every Mermaid export |
| `src/engine/claims.js` | Receipts: finds checkable claims in the agent's sentences (and questions or assumptions said in passing) and checks them against the run's record |
| `src/engine/review.js` | What needs a look at the end of a run, and where |
| `src/engine/find.js` | What can be found, and how it's ranked |
| `src/engine/impact.js` | What a change to a part or a decision could reach, along the board's links |
| `src/engine/report.js` | The PR summary and the decision records |
| `src/engine/tour.js` | Pure: the tour's steps, when each is done, where it points, when the sample run waits for you |
| `src/engine/transcript.js` | Sentences and activity rows, each linked to the board items it touched |
| `src/engine/logfile.js`, `caption.js` | The log as Markdown (⇩), and the status line's one-line caption for each board op |
| `src/engine/parser.js`, `player.js`, `src/agent/script.js`, `replies.js` | The scripted demo (inline `<board/>` tags typed out at reading pace) |
| `scripts/make-sandbox.mjs` | Creates the sample repo |
| `scripts/check.cjs` | The whole app end to end in headless Chromium: the tour, every kind of change and undo, find, every view and download, a recorded run replayed and fed through the live path, 50 decisions, five window sizes |
| `test/*.test.js` | `npm test`: the board model and layout, the views, pictures and labels, the timeline over the sample runs, claims, the review, the tour's steps, Mermaid, the decision log, git changes, choosing a repo, carrying on from a saved board, the board's MCP server, and the runs API. The Codex end-to-end tests run only with `CODEX_BIN` set |

Board ops (`update_board` tool and demo tags alike): `project`, `phase`, `task`, `node` (with `layer`), `part`, `edge`, `flow`, `table`, `decision`, `question`, `assumption`, `status`, `rename`, `note`, `remove`, `unlink`, `adopt`, `adopt-edge`, `adopt-note`. See `Board.apply()`. The demo's script also uses `diff` and `run` to stand in for what a live run gets from git and the test runner, and `ask` (a command prompt) and `tour` (a checkpoint) that only do something during the tour.

## License

MIT, see [LICENSE](../LICENSE). The Claude Agent SDK it depends on has its own license (see that package).
