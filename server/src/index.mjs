#!/usr/bin/env node
/**
 * QuietLine backend entrypoint.
 * Loads server/.env when present, then starts the HTTP + SSE service.
 * Zero runtime dependencies: Node 20.19+ or 22.12+ is enough.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { configFromEnv, createQuietlineServer } from "./server.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(here, "..");

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadDotEnv(path.join(serverRoot, ".env"));

let config;
try {
  config = configFromEnv(process.env);
} catch (error) {
  console.error(`QuietLine backend cannot start: ${error.message}`);
  process.exit(1);
}

const app = createQuietlineServer(config);

app
  .listen(config.port, config.host)
  .then((port) => {
    const lines = [];
    lines.push(`QuietLine backend listening on port ${port} [mode: ${config.mode}]`);
    if (!config.operatorKey) {
      lines.push("WARNING: OPERATOR_KEY is not set. Anyone who can reach /api/decisions can approve screening. Set it before a public deployment.");
    } else {
      lines.push("Operator key: required for /api/stream, /api/decisions and /api/demo/reset.");
    }
    if (config.mode === "demo") {
      lines.push(`Demo source: synthetic call bursts into the server-side risk engine. A burst starts about ${config.engine.demoBurstDelaySec} s after boot; screening TTL ${config.engine.ttlSec} s.`);
      lines.push(`Connect the dashboard at http://localhost:${port} and choose the Backend source.`);
    } else {
      const base = config.publicBaseUrl || "https://<public-host-of-this-service>";
      lines.push("Twilio webhooks to configure on your number (Voice, HTTP POST):");
      lines.push(`  A call comes in : ${base}/telephony/twilio/voice`);
      lines.push(`  Status callback : ${base}/telephony/twilio/status`);
      lines.push(`Twilio line: ${"x" && config.twilioNumber ? `set (${config.twilioNumber.slice(0, 2)}…${config.twilioNumber.slice(-2)})` : "NOT SET (TWILIO_PHONE_NUMBER)"}`);
      lines.push(`Protected destination: ${config.protectedNumber ? "configured" : "NOT SET (PROTECTED_NUMBER); verified callers will hear a short message instead of being bridged"}`);
      lines.push(`Allowlisted callers: ${config.allowlist.length}`);
      if (!config.publicBaseUrl) lines.push("Set PUBLIC_BASE_URL to this service's public HTTPS origin so webhook signatures validate behind proxies.");
    }
    console.log(lines.join("\n"));
  })
  .catch((error) => {
    console.error(`QuietLine backend failed to bind port ${config.port}: ${error.message}`);
    process.exit(1);
  });

const shutdown = async () => {
  try {
    await app.close();
  } finally {
    process.exit(0);
  }
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
