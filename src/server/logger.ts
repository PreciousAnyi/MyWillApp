import pino from "pino";

/**
 * Structured logger. Never pass PII, tokens, answers, decrypted notes or message
 * bodies. The redact list is a safety net, not a licence.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "test" ? "silent" : "info"),
  base: { app: "mywillapp" },
  redact: {
    paths: [
      "password",
      "*.password",
      "token",
      "*.token",
      "answer",
      "*.answer",
      "answers",
      "*.answers",
      "notes",
      "*.notes",
      "email",
      "*.email",
      "phone",
      "*.phone",
      "to",
      "*.to",
      "body",
      "*.body",
      "html",
      "*.html",
    ],
    censor: "[redacted]",
  },
});
