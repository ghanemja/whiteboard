// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
import path from "node:path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { runsMiddleware, stopAllRuns } from "./server/runs.js";

// Serves /api/runs from the dev (and preview) server: Claude Agent SDK sessions
// working in a local repo. The Anthropic key never reaches the browser.
const agentRuns = () => {
  const defaultRepo = process.env.AGENT_REPO || path.resolve("sandbox/linkshort");
  return {
    name: "agent-runs",
    configureServer(server) {
      server.middlewares.use("/api/runs", runsMiddleware({ defaultRepo }));
      server.httpServer?.once("close", stopAllRuns);
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/runs", runsMiddleware({ defaultRepo }));
      server.httpServer?.once("close", stopAllRuns);
    },
  };
};

export default defineConfig(({ mode }) => {
  // Pick up the agent's settings from .env / .env.local for the server side only (not
  // VITE_-prefixed, so none of it reaches client code): ANTHROPIC_* and AGENT_*, what the cloud
  // providers read (CLAUDE_CODE_USE_BEDROCK, AWS_*, CLOUD_ML_REGION, GOOGLE_*), Codex's
  // (CODEX_BIN, CODEX_HOME, OPENAI_API_KEY) and Gemini CLI's (GEMINI_API_KEY).
  for (const [k, v] of Object.entries(loadEnv(mode, process.cwd(), ["ANTHROPIC_", "AGENT_", "CLAUDE_CODE_", "AWS_", "CLOUD_ML_", "GOOGLE_", "CODEX_", "OPENAI_", "GEMINI_"]))) process.env[k] ??= v;

  return {
    plugins: [react(), agentRuns()],
    // Found on first use, these would make the dev server reload the page, and stop a run with it.
    optimizeDeps: { include: ["react", "react-dom/client", "pptxgenjs", "docx", "jspdf", "svg2pdf.js", "jszip"] },
    server: { port: 5199, watch: { ignored: ["**/sandbox/**"] } },
  };
});
