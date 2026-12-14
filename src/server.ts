/**
 * Minimal local server: GET / serves the page, GET /api/check lists fixtures,
 * POST /api/check runs the agent. Start with `npm run dev` (loads src/instrument.ts first).
 * Vercel deploys this file as the app's server entrypoint (zero config).
 */
import "./instrument.js";
import * as Sentry from "@sentry/node";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fixtureMenu, handleCheck } from "./api.js";

const page = readFileSync(fileURLToPath(new URL("../public/index.html", import.meta.url)), "utf8");
const recorded = readFileSync(fileURLToPath(new URL("../public/recorded-live-run.json", import.meta.url)), "utf8");
const port = Number(process.env.PORT ?? 3000);

const server = createServer((req, res) => {
  if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page);
    return;
  }
  if (req.method === "GET" && req.url === "/api/check") {
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ fixtures: fixtureMenu() }));
    return;
  }
  if (req.method === "GET" && req.url === "/api/recorded") {
    res.writeHead(200, { "content-type": "application/json" }).end(recorded);
    return;
  }
  if (req.method === "POST" && req.url === "/api/check") {
    let body = "";
    req.on("data", (chunk: Buffer) => {
      body += chunk.toString("utf8");
      if (body.length > 64_000) req.destroy();
    });
    req.on("end", () => {
      handleCheck(body)
        .then(async (out) => {
          // Serverless instances can freeze right after the response, so send the spans first.
          await Sentry.flush(2000);
          res.writeHead(out.status, { "content-type": "application/json" }).end(JSON.stringify(out.body));
        })
        .catch(() => {
          res.writeHead(500, { "content-type": "application/json" }).end(JSON.stringify({ error: "The check failed." }));
        });
    });
    return;
  }
  res.writeHead(404).end();
});

server.listen(port, () => console.log(`Rulecheck on http://localhost:${port}`));
