/**
 * Load before anything else: `node --import ./src/instrument.ts` (tsx --import).
 * With no SENTRY_DSN the SDK stays initialized but sends nothing, so the app runs offline.
 */
import * as Sentry from "@sentry/node";

// Guarded so `tsx --import ./src/instrument.ts` plus the import in server.ts init once.
if (!Sentry.isInitialized()) Sentry.init({
  dsn: process.env.SENTRY_DSN || undefined,
  environment: process.env.SENTRY_ENVIRONMENT ?? "development",
  // Tracing must be on for Agent Tracing; vercelAIIntegration is then on by default.
  tracesSampleRate: 1.0,
  debug: process.env.SENTRY_DEBUG === "1",
});
