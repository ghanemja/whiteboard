# Agent Whiteboard: a first tutorial

This takes you through one whole run. You don't need an API key: it uses the built-in sample run, which never touches your files. It takes about 10 minutes.

**Words you'll see**

- **Agent:** a program that uses an AI model to work on code by itself. It reads files, edits them and runs commands.
- **Run:** one task from start to finish: plan, build, verify, ship.
- **Part:** one piece of the system, like the web page, the server or the database.
- **Decision:** a technical choice the agent made, like "use a background worker". They're numbered D1, D2 and so on. Questions are Q1, Q2, and assumptions A1, A2.

## 1. Set it up

You need [Node.js](https://nodejs.org) 20 or newer, and git.

```bash
git clone https://github.com/ghanemja/whiteboard.git
cd whiteboard
npm install
npm run dev
```

Open **http://localhost:5199**. To see three real recorded runs on the first screen, also run `cp fixtures/recordings/* recordings/`.

## 2. Take the tour

Press **Take the tour**. It plays the sample run and stops where you have something to do. A blue ring shows where. **Skip** moves on, and **Leave the tour** lets the run carry on by itself.

The rest of this page covers the same ground in more detail.

## 3. Read the board

![The plan, with one part that needs an answer](../screenshots/board.png)

- **Pictures** are the parts of the app, with what each is built with underneath.
- **Thick lines** are routes: what someone does with the app, from start to finish. Press a route's name at the top to follow it. Its steps are numbered and everything else steps back.
- **Thin lines** are the other connections. A dashed one sends something without waiting for an answer.
- **Labels** above the parts are the decisions behind them. **Yellow** means the agent needs you. **Red** means a check failed. Nothing else uses those two colors.

## 4. Answer what needs you

The button at the bottom right is always the next thing to do. Here it says **Answer 1 question**. Press it.

![The question, joined to its part, with the rest of the board greyed out](../screenshots/question.png)

Pick an answer, or type your own in the box below. If more than one thing needs you, **Next** goes to the next one.

## 5. Look at a decision, and change it

Click **Vector index**.

![A decision: the options, why, and how it will be checked](../screenshots/decision.png)

You can see what the agent picked, the other options, why, and the check that will show whether it was right. Pick another option if you disagree. **Ask why** gets you a short answer with its evidence, and **Drop it** takes the decision out of the plan.

**See inside** shows what's in the part and what it's connected to. From there, **Change this part** lets you rename it, connect it, disconnect it, remove it, tell the agent to leave it alone, add a screenshot, or see what depends on it.

![Changing a part](../screenshots/change.png)

To add a new part, type its name in the box at the bottom and choose **Add**.

Nothing is sent while you do this. **Undo**, at the top right, takes back your last change, and you can keep pressing it.

## 6. Approve

Press **Approve and build**. Your answers and changes go along, and the agent builds with them. If you'd rather see the plan again first, press **Update the plan first**.

## 7. The command prompt

![The prompt: can it run this command?](../screenshots/permission.png)

The agent can edit files in the repo once you've approved the plan, but it asks before every command, because a command can do anything your terminal can. **Allow once** lets this one run, **Allow all in this run** stops it asking until the run ends, and **Don't allow** makes it find another way.

## 8. Check its work

When a check fails, its label turns red, and the agent either fixes the code or changes the decision. Open the decision to see what it was before and why it changed.

At the end, press **Review what changed**.

![The review: a false claim, what's still open, and the files that changed](../screenshots/review.png)

It lists only what needs a look: checks that failed or never ran, things the agent said that git or the tests contradict, questions still open, and changed files that aren't part of the plan. In the sample run, the agent says it documented the README and it didn't. **Copy as a pull request** copies a description you can paste into GitHub.

**Conversation**, at the top, has everything the agent said and did. Each claim is marked Checked, Not true or Can't tell. Click a sentence to go to the part it's about.

## 9. See it as standard diagrams, and download it

**Views and export** has every diagram of the plan. Open one to see it full size with its key, or download them all.

![Every view, with the download buttons](../screenshots/views.png)

| View | What it is |
| --- | --- |
| Architecture | The board, with pictures and routes |
| System | C4 container diagram: the apps, services and data stores, and what's outside |
| Components | C4 component diagram: what's inside each part |
| Data flow | Gane-Sarson: what data moves where |
| Database | Tables, keys and how they relate, in crow's foot notation |
| Sequence | UML: who calls whom, in order, one page for each route |
| Activity | UML: the same routes as actions, in a column for whoever does each |
| Classes | UML: the main classes in the code |
| Decisions | Every choice, its status and its check |
| Timeline | What happened, and when |
| Screens | Screenshots you've added |

A view appears once the agent has described what it needs. **PowerPoint** gives you shapes and text you can edit. **Word** has each diagram, the decision log as a table, and a full record for each decision. **PDF** stays sharp at any size. **Copy for GitHub** copies a diagram as Mermaid.

## 10. Saved runs

Every run is saved. On the first screen, click a saved board to open it as it ended, or press **Replay** to watch it. Drag the slider to any moment. Yellow marks are what you did, red ones are failed tests. **Carry on from here** keeps the board so you can ask for something new.

## 11. Your own task (needs an API key)

1. Copy `.env.example` to `.env.local` and put your key in it as `AGENT_KEY=...`.
2. Restart `npm run dev`.
3. Say what you want, choose a repo with **Browse** or **Clone**, and press **Plan it**. To see the code first, press **Just map the code**.

Start with the sample repo and one of the suggested tasks. The agent never pushes or deploys. A repo's own settings and hooks run when the agent starts there, so only use repos you trust.

## Keys

| Key | What it does |
| --- | --- |
| ⌘K or Ctrl K | Go to the box to find or ask something |
| ↓ then Enter | Go to a result |
| ↑ | Bring back what you typed before |
| Esc | Close what's open |
