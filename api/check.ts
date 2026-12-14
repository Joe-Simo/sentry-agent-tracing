/** Vercel function: POST /api/check runs the agent; GET lists the saved fixtures. */
import "../src/instrument.js";
import * as Sentry from "@sentry/node";
import { fixtureMenu, handleCheck } from "../src/api.js";

export const config = { maxDuration: 60 };

export function GET(): Response {
  return Response.json({ fixtures: fixtureMenu() });
}

export async function POST(request: Request): Promise<Response> {
  const text = await request.text();
  if (text.length > 64_000) return Response.json({ error: "Body too large." }, { status: 413 });
  const res = await handleCheck(text);
  await Sentry.flush(2000);
  return Response.json(res.body, { status: res.status });
}
