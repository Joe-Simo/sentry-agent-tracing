/**
 * The 9-line Rule 1 checklist from the Hackathons bot playbook.
 * A line PASSES only when the page shows the answer is "no".
 * Any "yes" is FAIL. Anything the page does not settle is UNSURE (fail closed).
 */

export interface ChecklistLine {
  id: number;
  key: string;
  question: string;
  /** Extra context the judge needs (what the bot already has, what is allowed). */
  context?: string;
  /** Regexes used by the find_evidence tool to pull candidate spans from the page (1 point each). */
  evidence: RegExp[];
  /** High-signal regexes (3 points each) so decisive spans are not crowded out by generic hits. */
  strong?: RegExp[];
}

export const CHECKLIST: readonly ChecklistLine[] = [
  {
    id: 1,
    key: "payment",
    strong: [/credit card/i, /entry fee/i, /purchase/i],
    question: "Does any step need Joe's credit card, or any payment or paid plan?",
    evidence: [/purchase/i, /payment/i, /credit card/i, /\bfee\b/i, /entry fee/i, /paid plan/i, /free (developer )?plan/i, /\bcost\b/i, /\bpay\b/i],
  },
  {
    id: 2,
    key: "kyc",
    strong: [/\bkyc\b/i, /passport/i, /phone verification/i, /government[- ]issued/i],
    question: "Does any step need KYC, an ID document, or phone verification (before a win)?",
    evidence: [/\bkyc\b/i, /identity/i, /\bID\b/, /passport/i, /driver'?s licen[cs]e/i, /phone (number|verification)/i, /verif(y|ication)/i],
  },
  {
    id: 3,
    key: "face-voice",
    strong: [/\bface\b/i, /\bvoice\b/i, /on camera/i],
    question: "Does any video need Joe's face or Joe's voice?",
    context:
      "A video the bot produces itself (screen capture, captions, a disclosed synthetic voice) is fine. A video that is optional is fine.",
    evidence: [/video/i, /\bface\b/i, /\bvoice\b/i, /on camera/i, /webcam/i, /record/i, /demo/i],
  },
  {
    id: 4,
    key: "live",
    strong: [/interview/i, /in[- ]person/i, /pitch/i, /demo day/i],
    question:
      "Is there a live pitch, judging call, interview, demo day, or in-person attendance (before or after winning, except payout paperwork)?",
    evidence: [/\blive\b/i, /pitch/i, /interview/i, /demo day/i, /in[- ]person/i, /attend/i, /\bcall\b/i, /judg(e|ed|ing) (by|panel)/i, /\bpanel\b/i],
  },
  {
    id: 5,
    key: "team-matching",
    strong: [/team[- ]?(matching|formation)/i],
    question: "Is there a required team-matching meeting or call?",
    evidence: [/team[- ]?(matching|formation|building)/i, /\bteams?\b/i, /individual/i, /meeting/i],
  },
  {
    id: 6,
    key: "accounts",
    strong: [/youtube/i, /google account/i, /phone/i],
    question:
      "Does it need an account beyond the ones we already use, other than a free account the bot creates and verifies by itself with no card, phone or ID?",
    context:
      "Accounts already in use: Devpost, GitHub, DEV, Gmail, Vercel, OpenRouter. YouTube, Google sign-in, PayPal, Meta and any account that needs a phone are not allowed.",
    evidence: [/account/i, /sign[- ]?up/i, /register/i, /youtube/i, /log ?in/i, /profile/i],
  },
  {
    id: 7,
    key: "keys",
    strong: [/api key/i, /promo code/i],
    question: "Does it need an API key, approval, or access that only Joe can request or grant?",
    evidence: [/api key/i, /\bkey\b/i, /approv/i, /access/i, /credentials?/i, /promo code/i, /request/i],
  },
  {
    id: 8,
    key: "tax",
    strong: [/W-?9/i, /W-?8/i, /affidavit/i],
    question:
      "Is a tax form (W-9, W-8BEN) or identity affidavit required before the deadline? (After a win is fine.)",
    evidence: [/W-?9/i, /W-?8/i, /\btax/i, /affidavit/i, /social security/i],
  },
  {
    id: 9,
    key: "other",
    question:
      "Is there anything else Joe must personally do (click, approve, sign, record, attend, upload, fill a form)?",
    evidence: [/must/i, /required/i, /sign\b/i, /upload/i, /form/i, /submit/i],
  },
];
