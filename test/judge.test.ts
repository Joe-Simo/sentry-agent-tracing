import { describe, expect, it } from "vitest";
import { CHECKLIST } from "../src/checklist.js";
import { overallVerdict, parseJudgeReply, quoteIsOnPage, settleLine, type LineAnswer } from "../src/judge.js";

const line = CHECKLIST[0]!;
const page = "NO ENTRY FEE. NO PURCHASE NECESSARY TO ENTER OR WIN.";

describe("judge fail-closed rules", () => {
  it("keeps a PASS whose quote is on the page", () => {
    const a = settleLine(line, parseJudgeReply('{"verdict":"PASS","quote":"no purchase necessary to enter","reason":"r"}'), page);
    expect(a.verdict).toBe("PASS");
    expect(a.downgraded).toBeNull();
  });

  it("downgrades a PASS with an invented quote to UNSURE", () => {
    const a = settleLine(line, parseJudgeReply('{"verdict":"PASS","quote":"Entry is always free for everyone","reason":"r"}'), page);
    expect(a.verdict).toBe("UNSURE");
    expect(a.downgraded).toBe("quote_not_on_page");
    expect(a.modelVerdict).toBe("PASS");
  });

  it("downgrades a FAIL with no quote to UNSURE", () => {
    const a = settleLine(line, parseJudgeReply('{"verdict":"FAIL","reason":"r"}'), page);
    expect(a.verdict).toBe("UNSURE");
    expect(a.downgraded).toBe("missing_quote");
  });

  it("treats a non-JSON reply as UNSURE", () => {
    expect(parseJudgeReply("Sure! The answer is PASS.")).toBeNull();
    expect(settleLine(line, null, page).verdict).toBe("UNSURE");
  });

  it("parses JSON wrapped in prose or code fences", () => {
    expect(parseJudgeReply('```json\n{"verdict":"FAIL","quote":"x","reason":"y"}\n```')?.verdict).toBe("FAIL");
  });

  it("rejects quotes that are too short to be evidence", () => {
    expect(quoteIsOnPage("NO", page)).toBe(false);
  });

  it("overall is PASS only when every line passes", () => {
    const mk = (v: LineAnswer["verdict"]): LineAnswer => ({ id: 1, key: "k", question: "q", verdict: v, quote: null, reason: "", modelVerdict: v, downgraded: null });
    expect(overallVerdict([mk("PASS"), mk("PASS")])).toBe("PASS");
    expect(overallVerdict([mk("PASS"), mk("UNSURE")])).toBe("UNSURE");
    expect(overallVerdict([mk("UNSURE"), mk("FAIL")])).toBe("FAIL");
    expect(overallVerdict([])).toBe("UNSURE");
  });
});
