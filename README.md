# Agent Whiteboard

A coding agent works in your repo and **draws** what it's doing on a whiteboard: its plan, the parts of the system, the decisions it makes and why, and its progress as it builds and tests. You read it at a glance, and you steer it by editing the board.

![The plan for a chat-with-your-PDFs app: six parts with pictures, two routes through them, and a yellow label on the one that needs an answer](screenshots/board.png)

**Why:** agents explain themselves in walls of text, so we stop following what they do, and every new session has to be briefed again from a HANDOFF.md. A board you can glance at teaches you the system as the agent builds it, and it stays in the repo as the project's living record.

## What it does

- **Plans in pictures.** Each part of the app gets a picture, the main routes through it are drawn as thick lines, and every decision sits on the part it shapes. Nothing is built until you approve.
- **Shows you what needs you.** Yellow means the agent wants your answer. One button walks you through those, so a plan with 50 decisions still asks for only the few that matter.
- **Change it on the board.** Open a part, pick another option, rename it, connect it, remove it. Every change can be undone, and they go to the agent together.
- **Proof, not promises.** Each decision names a check, and the test output decides whether it passed. What the agent says is compared with git and the tests, and a false claim is marked.
- **One box for everything.** Ask a question, ask for a change, or type a name to find it (⌘K).
- **Standard diagrams.** C4 system and component diagrams, data flow, database, UML sequence, activity and class diagrams, a decision log and a timeline, each with a key.
- **Take it with you.** Download one view or all of them as PowerPoint with editable shapes, Word with full decision records, PDF, or images. Copy a diagram for GitHub, or the whole run as a pull request description.
- **A living document.** Every run is recorded and can be replayed. The board is saved in the repo as `whiteboard.zip`, and the next person or agent starts from it.
- **Any agent.** Claude (the default), Codex, or any agent that speaks ACP: Gemini CLI, OpenCode, Cursor, Copilot, goose and more.

![Every view of the plan, with one bar to download them all](screenshots/views.png)

## Quick start

Needs Node 20+ and git.

```bash
git clone https://github.com/ghanemja/whiteboard.git
cd whiteboard
npm install
npm run dev      # http://localhost:5199
```

With no key set, press **Take the tour** for a guided walk through a sample run. To run a real agent, put your Anthropic API key in `.env.local` as `AGENT_KEY=…` (see `.env.example`) and restart. Then pick a repo (the sample one is ready), and describe a task or ask a question.

| To use | Set in `.env.local` |
| --- | --- |
| Claude through Anthropic's API | `AGENT_KEY` |
| Another model (Ollama, LiteLLM, OpenRouter…) | `AGENT_URL`, `AGENT_KEY`, `AGENT_MODEL` |
| Codex | `AGENT_ENGINE=codex` |
| An ACP agent | `AGENT_ENGINE=gemini` (or `opencode`, `cursor`, `copilot`…), or `AGENT_COMMAND` |

The agent asks before every shell command and never pushes or deploys. A repo's own settings and hooks run when the agent starts in it, so only use repos you trust.

## Learn more

- [Tutorial](docs/TUTORIAL.md): a first run, step by step, no key needed.
- [Reference](docs/REFERENCE.md): every feature, setting, model and agent, and how the code fits together.
- [Token study](docs/TOKEN_STUDY.md): what the board costs, and shorthand mode.
- [HANDOFF.md](HANDOFF.md): for contributors and agents working on the code.

## License

MITNC-1.0, see [LICENSE](LICENSE).
