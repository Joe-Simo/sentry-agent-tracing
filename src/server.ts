/**
 * Minimal local server: GET / serves the page, POST /api/check runs the agent.
 * Start with `npm run dev` (loads src/instrument.ts first).
 */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as Sentry from "@sentry/node";
import { runRulecheck, isUrl } from "./agent.js";
import { llmFromEnv } from "./config.js";

const page = readFileSync(fileURLToPath(new URL("../public/index.html", import.meta.url)), "utf8");
const port = Number(process.env.PORT ?? 3000);

const server = createServer((req, res) => {
  if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page);
    return;
  }
  if (req.method === "POST" && req.url === "/api/check") {
    let body = "";
    req.on("data", (chunk: Buffer) => {
      body += chunk.toString("utf8");
      if (body.length > 64_000) req.destroy();
    });
    req.on("end", () => {
      void (async () => {
        try {
          const { url } = JSON.parse(body) as { url?: string };
          if (!url || !isUrl(url)) {
            res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "Send {\"url\": \"https://...\"}" }));
            return;
          }
          const report = await runRulecheck({ input: url, llm: llmFromEnv() });
          res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(report));
        } catch (err) {
          Sentry.captureException(err);
          res.writeHead(500, { "content-type": "application/json" }).end(JSON.stringify({ error: err instanceof Error ? err.message : "error" }));
        }
      })();
    });
    return;
  }
  res.writeHead(404).end();
});

server.listen(port, () => console.log(`Rulecheck on http://localhost:${port}`));
