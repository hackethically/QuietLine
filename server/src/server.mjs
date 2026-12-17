/**
 * QuietLine backend server.
 *
 *   GET  /api/health            service + mode information
 *   GET  /api/stream            Server-Sent Events; one `snapshot` event per change
 *   POST /api/decisions         { action: "approve" | "decline" | "lift" }  (x-operator-key)
 *   POST /api/demo/reset        restart the built-in demo source (demo mode only)
 *   POST /telephony/twilio/voice    Twilio Voice webhook: call arrives -> TwiML
 *   POST /telephony/twilio/verify   Twilio Gather action: caller pressed a digit
 *   POST /telephony/twilio/status   Twilio status callback / Dial action: duration + status
 *
 * Zero runtime dependencies. Run with `node src/index.mjs` (see index.mjs).
 * Metadata only: the server never requests or stores recordings. Twilio
 * webhooks are signature-validated whenever Twilio mode is active.
 */
import http from "node:http";
import { timingSafeEqual } from "node:crypto";
import { QuietLineEngine } from "./engine.mjs";
import {
  dialTwiml,
  escapeXml,
  failedChallengeTwiml,
  gatherTwiml,
  maskPhone,
  normalizePhone,
  validateTwilioSignature,
} from "./telephony.mjs";

function numberOr(value, fallback) {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : fallback;
}

function flag(value) {
  return /^(1|true|yes|on)$/i.test(String(value ?? ""));
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function readJson(req) {
  try {
    const raw = await readBody(req, 64 * 1024);
    if (!raw.trim()) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Resolve the public origin Twilio used, so signatures validate behind proxies too. */
function requestBase(req, config) {
  if (config.publicBaseUrl) return config.publicBaseUrl;
  const forwarded = req.headers["x-forwarded-proto"];
  const proto = (Array.isArray(forwarded) ? forwarded[0] : forwarded || "").split(",")[0].trim() || "http";
  return `${proto}://${req.headers.host}`;
}

export function configFromEnv(env = process.env) {
  const rawDemo = env.DEMO_MODE;
  const hasTwilio = Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN);
  const mode =
    rawDemo !== undefined && rawDemo !== ""
      ? flag(rawDemo)
        ? "demo"
        : "twilio"
      : hasTwilio
        ? "twilio"
        : "demo";
  const demo = mode === "demo";
  const twilioAuthToken = String(env.TWILIO_AUTH_TOKEN || "");

  if (!demo && !twilioAuthToken) {
    throw new Error(
      "TWILIO_AUTH_TOKEN is required when DEMO_MODE=false: the server refuses to expose Twilio webhooks without signature verification.",
    );
  }

  const allowlist = String(env.ALLOWLIST_NUMBERS || "")
    .split(",")
    .map(normalizePhone)
    .filter(Boolean);

  const parsedPort = env.PORT !== undefined && env.PORT !== "" ? Number(env.PORT) : 8080;
  const port = Number.isFinite(parsedPort) && parsedPort >= 0 ? parsedPort : 8080;
  const publicBaseUrl = String(env.PUBLIC_BASE_URL || "").replace(/\/+$/, "");

  return {
    port,
    host: env.HOST || "0.0.0.0",
    mode,
    operatorKey: String(env.OPERATOR_KEY || ""),
    dashboardOrigin: env.DASHBOARD_ORIGIN || "*",
    publicBaseUrl,
    twilioAuthToken,
    twilioNumber: String(env.TWILIO_PHONE_NUMBER || ""),
    protectedNumber: normalizePhone(env.PROTECTED_NUMBER || ""),
    allowlist,
    engine: {
      mode,
      gateThreshold: numberOr(env.GATE_THRESHOLD, 0.8),
      baselinePerSec: numberOr(env.BASELINE_CALLS_PER_SEC, 0.35),
      windowSec: numberOr(env.FEATURE_WINDOW_SECONDS, 7),
      ttlSec: numberOr(env.SCREENING_TTL_SECONDS, demo ? 30 : 900),
      binSeconds: 2,
      binCount: 12,
      tickMs: 250,
      seed: numberOr(env.SEED, undefined),
      demoBurstDelaySec: numberOr(env.DEMO_BURST_DELAY_SECONDS, 3),
      demoBurstDurationSec: numberOr(env.DEMO_BURST_DURATION_SECONDS, 14),
      demoResetDelaySec: numberOr(env.DEMO_RESET_DELAY_SECONDS, 1.5),
      declineGuardSec: numberOr(env.DECLINE_GUARD_SECONDS, 10),
      withdrawAfterSec: numberOr(env.GATE_WITHDRAW_SECONDS, 8),
      callRetentionSec: numberOr(env.CALL_RETENTION_SECONDS, 1800),
      allowlist,
      protectedNumber: normalizePhone(env.PROTECTED_NUMBER || ""),
      twilioNumber: String(env.TWILIO_PHONE_NUMBER || ""),
      lineLabel: demo ? "line +1 (masked, demo)" : `Twilio line ${maskPhone(env.TWILIO_PHONE_NUMBER)}`,
    },
  };
}

export function createQuietlineServer(config) {
  const engine = new QuietLineEngine(config.engine);
  const sseClients = new Set();
  const corsOrigin = config.dashboardOrigin || "*";

  const broadcast = (snap) => {
    if (sseClients.size === 0) return;
    const payload = `event: snapshot\ndata: ${JSON.stringify(snap)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch {
        sseClients.delete(res);
      }
    }
  };
  engine.on("snapshot", broadcast);

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    res.on("finish", () => {
      // Never log query strings or bodies; they can contain the operator key or caller data.
      console.log(`${new Date().toISOString()} ${req.method} ${url.pathname} -> ${res.statusCode}`);
    });
    handle(req, res, url).catch((error) => {
      console.error("Request failed:", error?.message || error);
      if (!res.headersSent) {
        res.writeHead(500, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: "Internal server error." }));
      } else {
        res.end();
      }
    });
  });

  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, {
      "access-control-allow-origin": corsOrigin,
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "content-type, x-operator-key",
      "cache-control": "no-store",
      ...headers,
    });
    res.end(body);
  };
  const json = (res, status, payload) =>
    send(res, status, JSON.stringify(payload), { "content-type": "application/json; charset=utf-8" });

  const operatorAllowed = (req) => {
    if (!config.operatorKey) return true;
    const provided = req.headers["x-operator-key"];
    return typeof provided === "string" && safeEqual(provided, config.operatorKey);
  };

  async function handle(req, res, url) {
    const path = url.pathname;

    if (req.method === "OPTIONS") return send(res, 204, "");

    if (req.method === "GET" && (path === "/" || path === "/api")) {
      return json(res, 200, {
        service: "quietline-backend",
        mode: config.mode,
        endpoints: [
          "GET /api/health",
          "GET /api/stream",
          "POST /api/decisions",
          "POST /api/demo/reset",
          "POST /telephony/twilio/voice",
          "POST /telephony/twilio/verify",
          "POST /telephony/twilio/status",
        ],
      });
    }

    if (req.method === "GET" && path === "/api/health") {
      return json(res, 200, {
        ok: true,
        service: "quietline-backend",
        mode: config.mode,
        provider: config.mode === "demo" ? "demo" : "twilio",
        operatorKeyRequired: Boolean(config.operatorKey),
        twilioWebhooksEnabled: config.mode === "twilio",
        sseClients: sseClients.size,
        uptimeSeconds: Math.round(engine.now()),
        screeningTtlSeconds: config.engine.ttlSec,
        gateThreshold: config.engine.gateThreshold,
        retentionSeconds: config.engine.callRetentionSec,
        audioRecorded: false,
      });
    }

    if (req.method === "GET" && path === "/api/stream") {
      if (config.operatorKey && !safeEqual(url.searchParams.get("key") || "", config.operatorKey)) {
        return json(res, 401, { error: "A valid operator key is required. Add ?key=... to the stream URL." });
      }
      res.writeHead(200, {
        "access-control-allow-origin": corsOrigin,
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
        "x-accel-buffering": "no",
      });
      res.write("retry: 2000\n\n");
      res.write(`event: snapshot\ndata: ${JSON.stringify(engine.snapshot())}\n\n`);
      sseClients.add(res);
      const heartbeat = setInterval(() => {
        try {
          res.write(": ping\n\n");
        } catch {
          /* the close handler cleans up */
        }
      }, 25000);
      heartbeat.unref?.();
      req.on("close", () => {
        clearInterval(heartbeat);
        sseClients.delete(res);
      });
      return undefined;
    }

    if (req.method === "POST" && path === "/api/decisions") {
      const body = await readJson(req);
      if (!body) return json(res, 400, { error: "Expected a JSON body with an action." });
      if (!operatorAllowed(req)) return json(res, 401, { error: "Invalid or missing operator key." });

      const action = String(body.action || "");
      let ok = false;
      if (action === "approve") ok = engine.approve();
      else if (action === "decline") ok = engine.decline();
      else if (action === "lift") ok = engine.lift();
      else return json(res, 400, { error: "action must be approve, decline or lift." });

      if (!ok) {
        return json(res, 409, {
          error: `Action '${action}' is not valid in the current state (${engine.status}).`,
          status: engine.status,
        });
      }
      return json(res, 200, engine.snapshot());
    }

    if (req.method === "POST" && path === "/api/demo/reset") {
      if (!operatorAllowed(req)) return json(res, 401, { error: "Invalid or missing operator key." });
      if (config.mode !== "demo") {
        return json(res, 409, { error: "Demo runs are only available in demo mode." });
      }
      engine.resetDemo();
      return json(res, 200, engine.snapshot());
    }

    if (path.startsWith("/telephony/twilio/")) {
      if (req.method !== "POST") return json(res, 405, { error: "Twilio webhooks are POST only." });
      if (config.mode !== "twilio") {
        return json(res, 409, {
          error: "Twilio ingestion is disabled in demo mode. Set DEMO_MODE=false and configure Twilio credentials.",
        });
      }

      const raw = await readBody(req);
      const params = Object.fromEntries(new URLSearchParams(raw));
      const base = requestBase(req, config);
      const signedUrl = new URL(req.url || "/", base).toString();

      const signature = req.headers["x-twilio-signature"];
      const valid = validateTwilioSignature({
        authToken: config.twilioAuthToken,
        signature: typeof signature === "string" ? signature : "",
        url: signedUrl,
        params,
      });
      if (!valid) return json(res, 403, { error: "Invalid Twilio signature." });

      const reply = (xml) =>
        send(res, 200, xml, { "content-type": "text/xml; charset=utf-8" });
      const actionUrl = `${base}/telephony/twilio/verify`;

      if (path === "/telephony/twilio/voice") {
        const sid = params.CallSid || "";
        if (!sid) return json(res, 400, { error: "Missing CallSid." });
        const result = engine.ingestCall({
          sid,
          from: params.From || "anonymous",
          to: params.To || config.twilioNumber,
          status: params.CallStatus || "ringing",
        });
        return reply(
          result.action === "challenge"
            ? gatherTwiml({ actionUrl })
            : dialTwiml({ protectedNumber: config.protectedNumber, actionUrl }),
        );
      }

      if (path === "/telephony/twilio/verify") {
        const from = normalizePhone(params.From || "");
        if (params.Digits === "1" && from) {
          engine.verifyCaller(from);
          return reply(dialTwiml({ protectedNumber: config.protectedNumber, actionUrl }));
        }
        return reply(failedChallengeTwiml());
      }

      if (path === "/telephony/twilio/status") {
        // Duration + status only. Any recording fields Twilio might include are
        // deliberately ignored: this service is metadata-only.
        const sid = params.CallSid || "";
        const rawDuration = params.DialCallDuration ?? params.CallDuration ?? "";
        const duration = Number.parseFloat(rawDuration);
        engine.ingestStatus({
          sid,
          durationSec: Number.isFinite(duration) ? duration : null,
          status: params.DialCallStatus || params.CallStatus || "status",
        });
        return send(res, 204, "");
      }

      return json(res, 404, { error: "Unknown Twilio webhook path." });
    }

    return json(res, 404, { error: "Not found." });
  }

  const listen = (port = config.port, host = config.host) =>
    new Promise((resolve, reject) => {
      const onError = (error) => reject(error);
      server.once("error", onError);
      server.listen(port, host, () => {
        server.removeListener("error", onError);
        resolve(server.address().port);
      });
    });

  const close = async () => {
    engine.close();
    for (const res of sseClients) {
      try {
        res.end();
      } catch {
        /* ignore */
      }
    }
    sseClients.clear();
    await new Promise((resolve) => server.close(() => resolve()));
    server.closeAllConnections?.();
  };

  return { engine, server, listen, close };
}
