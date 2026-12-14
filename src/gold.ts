/**
 * Hand-labelled answers for two saved rules pages, used only by the bench to score accuracy.
 * Labels follow the checklist rule: PASS only when the page clearly shows the answer is "no",
 * FAIL when it shows "yes", UNSURE when the page does not settle the line.
 * The AI assistant read each page and wrote these labels before the live run. Lines where a careful reader could
 * reasonably pick a different label are marked firm: false and are left out of the accuracy score.
 * Only labelled pages appear here, so the bench scores accuracy on those pages only.
 */
import type { Verdict } from "./judge.js";

export interface GoldLine {
  verdict: Verdict;
  firm: boolean;
}

const f = (verdict: Verdict): GoldLine => ({ verdict, firm: true });
const a = (verdict: Verdict): GoldLine => ({ verdict, firm: false });

export const GOLD: Record<string, Record<number, GoldLine>> = {
  // https://dev.to/page/sentry-2026-12-02-contest-rules
  "dev-sentry-rules.html": {
    1: f("PASS"), // "NO ENTRY FEE. NO PURCHASE NECESSARY TO ENTER OR WIN."
    2: f("UNSURE"), // nothing about ID, KYC or phone verification
    3: f("PASS"), // "A demo, either a video or a working link"
    4: a("UNSURE"),
    5: a("UNSURE"),
    6: a("UNSURE"),
    7: f("UNSURE"), // no API key or approval is mentioned
    8: f("UNSURE"), // no tax form is mentioned on this page
    9: a("UNSURE"),
  },
  // https://dev.to/challenges/sentry-2026-12-02
  "dev-sentry-challenge.html": {
    1: f("PASS"), // "No. The free Developer plan includes Agent Tracing"
    2: a("UNSURE"),
    3: f("PASS"), // "Include a demo: a video or a working link"
    4: a("UNSURE"),
    5: a("PASS"),
    6: a("UNSURE"),
    7: a("PASS"),
    8: f("PASS"), // affidavit and W-9 only "following the date of your first email notification"
    9: a("UNSURE"),
  },
};
