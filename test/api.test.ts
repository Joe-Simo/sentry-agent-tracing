import { describe, expect, it, vi } from "vitest";
import { handleCheck, isPublicHttpUrl, fixtureMenu } from "../src/api.js";
import { createFakeJudge } from "../src/fake-judge.js";
import { fixture } from "./helpers.js";

describe("/api/check handler", () => {
  it("falls back to the fake judge with no key and labels it", async () => {
    const res = await handleCheck(JSON.stringify({ fixture: "kiroween-devpost-rules.html" }), { env: {} });
    expect(res.status).toBe(200);
    if (!("lines" in res.body)) throw new Error("expected a report");
    expect(res.body.judge.fake).toBe(true);
    expect(res.body.judge.label).toMatch(/Fake judge/);
    expect(res.body.lines).toHaveLength(9);
    expect(res.body.source).toBe("https://kiroween.devpost.com/rules");
    expect(res.body.overall).toBe("FAIL");
    for (const l of res.body.lines) {
      if (l.verdict === "UNSURE") expect(l.quote).toBeNull();
      else expect(l.quote).toBeTruthy();
    }
  });

  it("checks a URL through fetch_page", async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(new Response(fixture("dev-sentry-rules.html"), { status: 200 })));
    const res = await handleCheck(JSON.stringify({ url: "https://dev.to/page/sentry-2026-12-02-contest-rules" }), { llm: createFakeJudge(), fetchImpl });
    expect(res.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("returns 502 with the reason when the page cannot be fetched", async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(new Response("no", { status: 404 })));
    const res = await handleCheck(JSON.stringify({ url: "https://example.com/rules" }), { llm: createFakeJudge(), fetchImpl });
    expect(res.status).toBe(502);
    expect(res.body).toEqual({ error: expect.stringMatching(/HTTP 404/) as unknown });
  });

  it.each([
    ["not json", "{"],
    ["empty object", "{}"],
    ["unknown fixture", JSON.stringify({ fixture: "../../package.json" })],
    ["localhost", JSON.stringify({ url: "http://localhost:3000/" })],
    ["private ip", JSON.stringify({ url: "http://169.254.169.254/latest" })],
    ["file url", JSON.stringify({ url: "file:///etc/passwd" })],
  ])("rejects %s with 400", async (_name, body) => {
    const fetchImpl = vi.fn();
    const res = await handleCheck(body, { llm: createFakeJudge(), fetchImpl });
    expect(res.status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("knows public from private hosts", () => {
    expect(isPublicHttpUrl("https://kiroween.devpost.com/rules")).toBe(true);
    expect(isPublicHttpUrl("http://10.0.0.5/")).toBe(false);
    expect(isPublicHttpUrl("http://192.168.1.1/")).toBe(false);
    expect(isPublicHttpUrl("http://[::1]/")).toBe(false);
    expect(isPublicHttpUrl("https://user:pw@example.com/")).toBe(false);
  });

  it("lists the 5 saved fixtures", () => {
    expect(fixtureMenu().map((f) => f.name)).toHaveLength(5);
  });
});
