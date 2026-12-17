import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { configFromEnv, createQuietlineServer } from "../src/server.mjs";
import { maskPhone, normalizePhone, validateTwilioSignature } from "../src/telephony.mjs";

const DEMO_ENV = {
  DEMO_MODE: "true",
  PORT: "0",
  HOST: "127.0.0.1",
  OPERATOR_KEY: "demo-secret",
  GATE_THRESHOLD: "0.8",
  BASELINE_CALLS_PER_SEC: "0.35",
  FEATURE_WINDOW_SECONDS: "7",
  DEMO_BURST_DELAY_SECONDS: "0.4",
  DEMO_BURST_DURATION_SECONDS: "7",
  DEMO_RESET_DELAY_SECONDS: "0.2",
  SCREENING_TTL_SECONDS: "2",
  CALL_RETENTION_SECONDS: "60",
  PUBLIC_BASE_URL: "",
};

const TWILIO_ENV = {
  DEMO_MODE: "false",
  PORT: "0",
  HOST: "127.0.0.1",
  OPERATOR_KEY: "op-secret",
  TWILIO_ACCOUNT_SID: "ACtest",
  TWILIO_AUTH_TOKEN: "test-auth-token",
  TWILIO_PHONE_NUMBER: "+15550100000",
  PROTECTED_NUMBER: "+15550100001",
  ALLOWLIST_NUMBERS: "+15550100002, +15550100003",
  GATE_THRESHOLD: "0.8",
  BASELINE_CALLS_PER_SEC: "0.35",
  FEATURE_WINDOW_SECONDS: "7",
  SCREENING_TTL_SECONDS: "2",
  CALL_RETENTION_SECONDS: "600",
  PUBLIC_BASE_URL: "",
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(condition, timeoutMs = 10000, label = "condition") {
  const started = Date.now();
  for (;;) {
    const value = await condition();
    if (value) return value;
    if (Date.now() - started > timeoutMs) throw new Error(`Timed out waiting for ${label}`);
    await sleep(50);
  }
}

function twilioSign(authToken, url, params) {
  const data = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  return createHmac("sha1", authToken).update(Buffer.from(data, "utf8")).digest("base64");
}

function twilioClient(base, env) {
  const token = env.TWILIO_AUTH_TOKEN;
  const call = async (path, params, { signed = true, signature } = {}) => {
    const url = `${base}${path}`;
    const body = new URLSearchParams(params).toString();
    const headers = { "content-type": "application/x-www-form-urlencoded" };
    if (signature !== undefined) headers["x-twilio-signature"] = signature;
    else if (signed) headers["x-twilio-signature"] = twilioSign(token, url, Object.fromEntries(new URLSearchParams(body)));
    return fetch(url, { method: "POST", headers, body });
  };
  return {
    voice: (params, options) => call("/telephony/twilio/voice", params, options),
    status: (params, options) => call("/telephony/twilio/status", params, options),
    verify: (params, options) => call("/telephony/twilio/verify", params, options),
  };
}

/** Minimal SSE reader: collects `data:` payloads from event-stream frames. */
async function openSse(url) {
  const controller = new AbortController();
  const res = await fetch(url, { signal: controller.signal });
  const events = [];
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const pump = (async () => {
    let buffer = "";
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let index;
        while ((index = buffer.indexOf("\n\n")) >= 0) {
          const frame = buffer.slice(0, index);
          buffer = buffer.slice(index + 2);
          const data = frame
            .split("\n")
            .filter((line) => line.startsWith("data: "))
            .map((line) => line.slice(6))
            .join("\n");
          if (data) {
            try {
              events.push(JSON.parse(data));
            } catch {
              /* heartbeat or partial frame */
            }
          }
        }
      }
    } catch {
      /* aborted by the test */
    }
  })();
  return { res, events, close: () => controller.abort(), pump };
}

test("telephony helpers: masking, normalisation and the Twilio signature scheme", () => {
  assert.equal(normalizePhone(" +1 (555) 010-0001 "), "+15550100001");
  assert.equal(normalizePhone("12345"), "");
  assert.equal(normalizePhone("anonymous"), "");
  assert.equal(maskPhone("+15550100001"), "+1••••••01");
  assert.equal(maskPhone("anonymous"), "anonymous");
  assert.ok(!maskPhone("+15550100001").includes("555"));

  const authToken = "test-auth-token";
  const url = "https://quietline.example/telephony/twilio/voice";
  const params = { CallSid: "CA123", From: "+12025551000", To: "+15550100000", CallStatus: "ringing", AccountSid: "ACtest" };
  const signature = twilioSign(authToken, url, params);
  assert.equal(validateTwilioSignature({ authToken, signature, url, params }), true);
  assert.equal(validateTwilioSignature({ authToken, signature, url, params: { ...params, CallStatus: "completed" } }), false);
  assert.equal(validateTwilioSignature({ authToken, signature: "not-a-signature", url, params }), false);
  assert.equal(validateTwilioSignature({ authToken: "", signature, url, params }), false);
});

test("backend demo mode: risk engine opens the gate server-side, SSE streams snapshots, approval arms screening and TTL closes it", async () => {
  const config = configFromEnv(DEMO_ENV);
  const app = createQuietlineServer(config);
  const port = await app.listen(0, "127.0.0.1");
  const base = `http://127.0.0.1:${port}`;
  let sse;
  try {
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.mode, "demo");
    assert.equal(health.provider, "demo");
    assert.equal(health.audioRecorded, false);
    assert.equal(health.operatorKeyRequired, true);

    // A Twilio webhook must not be exposed while the server runs on the demo source.
    const twilioWhileDemo = await fetch(`${base}/telephony/twilio/voice`, { method: "POST" });
    assert.equal(twilioWhileDemo.status, 409);

    // SSE auth and stream.
    const denied = await fetch(`${base}/api/stream`);
    assert.equal(denied.status, 401);
    sse = await openSse(`${base}/api/stream?key=demo-secret`);
    assert.equal(sse.res.status, 200);
    assert.match(sse.res.headers.get("content-type") || "", /^text\/event-stream/);
    assert.equal(sse.res.headers.get("access-control-allow-origin"), "*");

    await waitFor(() => sse.events.some((event) => event.status === "awaiting"), 12000, "the SSE gate snapshot");
    const gate = [...sse.events].reverse().find((event) => event.status === "awaiting");
    assert.ok(gate.risk >= 0.8, `risk at gate was ${gate.risk}`);
    assert.equal(gate.source, "backend");
    assert.equal(gate.provider, "demo");
    assert.equal(gate.incidentId, "QL-DEMO-0418");
    assert.ok(gate.gateAt !== null && gate.gateAt > 0);
    assert.ok(gate.evidence.length >= 2);
    assert.ok(gate.evidence.some((item) => item.label === "Burst"));
    const points = gate.evidence.reduce((sum, item) => sum + item.points, 0);
    assert.equal(points, Math.round(gate.risk * 100));
    assert.ok(gate.trace.some((line) => line.agent === "GATE"));
    assert.ok(gate.trace.some((line) => line.agent === "STRATEGIST" && /Refused: blanket/.test(line.text)));
    assert.ok(gate.bins.reduce((sum, value) => sum + value, 0) > 5, "rolling bins should contain attempts");
    assert.ok(Array.isArray(gate.recentCalls) && gate.recentCalls.length > 0 && gate.recentCalls.length <= 12);
    assert.ok(gate.recentCalls.some((call) => call.handling === "dialed" && call.durationSec !== null));
    assert.ok(gate.recentCalls.every((call) => !/\d{8,}/.test(call.caller)), "caller IDs in the review list must be masked");
    assert.ok(gate.recentCalls.every((call, index, all) => index === 0 || all[index - 1].at >= call.at), "review list must be newest first");

    // Decisions require the operator key.
    const wrongKey = await fetch(`${base}/api/decisions`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-operator-key": "wrong" },
      body: JSON.stringify({ action: "approve" }),
    });
    assert.equal(wrongKey.status, 401);
    const badAction = await fetch(`${base}/api/decisions`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-operator-key": "demo-secret" },
      body: JSON.stringify({ action: "ignore-everything" }),
    });
    assert.equal(badAction.status, 400);

    // While waiting at the gate nothing is screened yet: known and unknown attempts both ring.
    const beforeApprove = app.engine.snapshot();
    assert.equal(beforeApprove.status, "awaiting");
    assert.equal(beforeApprove.challenged, 0);

    const approved = await fetch(`${base}/api/decisions`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-operator-key": "demo-secret" },
      body: JSON.stringify({ action: "approve" }),
    });
    assert.equal(approved.status, 200);
    const mitigating = await approved.json();
    assert.equal(mitigating.status, "mitigating");
    assert.equal(mitigating.decision, "approved");
    assert.ok(mitigating.mitigationAt !== null);
    assert.ok(mitigating.screeningRemainingSeconds > 0 && mitigating.screeningRemainingSeconds <= 2);
    assert.equal(mitigating.canLiftScreening, true);
    assert.ok(mitigating.trace.some((line) => line.agent === "HUMAN" && /Approved/.test(line.text)));

    // Repeating the decision is rejected while screening is active.
    const again = await fetch(`${base}/api/decisions`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-operator-key": "demo-secret" },
      body: JSON.stringify({ action: "approve" }),
    });
    assert.equal(again.status, 409);

    await waitFor(() => sse.events.some((event) => event.status === "closed-approved"), 9000, "the closed-approved SSE snapshot");
    const closed = [...sse.events].reverse().find((event) => event.status === "closed-approved");
    assert.equal(closed.decision, "approved");
    assert.match(closed.outcome, /Screening held for its 2 s TTL/);
    assert.match(closed.outcome, /press-1 challenge/);
    assert.ok(closed.challenged > 0, "unknown attempts should have been challenged while screening was in force");
    assert.ok(closed.callsOnLine > 0, "known calls should still have rung");
    assert.ok(closed.mitigationAt !== null && closed.closedAt > closed.mitigationAt);
    assert.ok(closed.trace.some((line) => line.agent === "SCRIBE" && /closed/.test(line.text)));
    assert.ok(closed.trace.some((line) => line.agent === "DISPATCHER" && /Screening in force/.test(line.text)));

    // A new demo run restarts the session and resets the incident.
    const reset = await fetch(`${base}/api/demo/reset`, {
      method: "POST",
      headers: { "x-operator-key": "demo-secret" },
    });
    assert.equal(reset.status, 200);
    const fresh = await reset.json();
    assert.equal(fresh.status, "streaming");
    assert.equal(fresh.incidentId, null);
    assert.equal(fresh.clock < closed.clock, true);
    assert.equal(fresh.challenged, 0);
  } finally {
    sse?.close();
    await app.close();
  }
});

test("backend Twilio mode: signed webhooks feed the slot engine; approval returns press-1 TwiML for unknown callers and still dials allowed ones", async () => {
  const config = configFromEnv(TWILIO_ENV);
  const app = createQuietlineServer(config);
  const port = await app.listen(0, "127.0.0.1");
  const base = `http://127.0.0.1:${port}`;
  try {
    const client = twilioClient(base, TWILIO_ENV);

    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.mode, "twilio");
    assert.equal(health.provider, "twilio");
    assert.equal(health.twilioWebhooksEnabled, true);
    assert.equal(health.audioRecorded, false);

    // Signature enforcement: unsigned and badly signed webhooks are rejected.
    const unsigned = await client.voice({ CallSid: "CA-unsigned", From: "+12025559000", To: "+15550100000" }, { signed: false });
    assert.equal(unsigned.status, 403);
    const badSignature = await client.voice({ CallSid: "CA-bad", From: "+12025559000", To: "+15550100000" }, { signature: "AAAA" });
    assert.equal(badSignature.status, 403);
    assert.equal(app.engine.snapshot().callsOnLine, 0);

    // Real inbound call before any incident: no screening, bridge to the protected destination.
    const first = await client.voice({ CallSid: "CA-first", From: "+12025559000", To: "+15550100000", CallStatus: "ringing" });
    assert.equal(first.status, 200);
    assert.match(first.headers.get("content-type") || "", /xml/);
    const firstXml = await first.text();
    assert.match(firstXml, /<Dial timeout="25"/);
    assert.match(firstXml, /<Number>\+15550100001<\/Number>/);

    // The call is immediately reviewable as masked metadata, before any incident exists.
    const afterFirst = app.engine.snapshot();
    assert.equal(afterFirst.status, "streaming");
    assert.equal(afterFirst.recentCalls.length, 1);
    assert.equal(afterFirst.recentCalls[0].handling, "dialed");
    assert.match(afterFirst.recentCalls[0].caller, /^\+1•+00$/);
    assert.ok(!afterFirst.recentCalls[0].caller.includes("555"), "the review list must not expose the full number");
    assert.equal(afterFirst.recentCalls[0].durationSec, null, "no duration until the provider reports one");
    assert.equal(afterFirst.recentCalls[0].known, false);

    // A burst of 14 unique callers in under a second, then durations for some calls.
    for (let i = 0; i < 14; i += 1) {
      const response = await client.voice({
        CallSid: `CA-burst-${i}`,
        From: `+1202555${String(1000 + i)}`,
        To: "+15550100000",
        CallStatus: "ringing",
      });
      assert.equal(response.status, 200);
      const xml = await response.text();
      assert.match(xml, /<Dial/, `call ${i} should be dialed before approval`);
    }
    for (let i = 0; i < 5; i += 1) {
      const completed = await client.status({
        CallSid: `CA-burst-${i}`,
        CallStatus: "completed",
        DialCallStatus: "completed",
        DialCallDuration: "3",
      });
      assert.equal(completed.status, 204);
    }

    // Duration callbacks enrich the same review rows; they never create new calls.
    const metered = app.engine.snapshot().recentCalls;
    assert.equal(metered.length, 12, "review list is capped at the 12 most recent calls");
    assert.ok(metered.some((call) => call.durationSec === 3), "duration from the status callback should be visible for review");

    // Status callbacks never create phantom calls; recording fields are not needed.
    assert.equal((await client.status({ CallSid: "CA-unknown-to-us", CallDuration: "3" })).status, 204);

    await waitFor(() => app.engine.status === "awaiting", 8000, "the risk gate");
    const gate = app.engine.snapshot();
    assert.ok(gate.risk >= 0.8, `risk at gate was ${gate.risk}`);
    assert.equal(gate.source, "backend");
    assert.equal(gate.provider, "twilio");
    assert.match(gate.incidentId, /^QL-\d{8}-\d{2}$/);
    assert.equal(gate.challenged, 0, "nothing should be challenged before approval");
    assert.ok(gate.evidence.some((item) => item.label === "Low engagement" && /under 6 s/.test(item.detail)));

    // No screening without a valid operator decision.
    assert.equal((await fetch(`${base}/api/decisions`, { method: "POST", headers: { "content-type": "application/json", "x-operator-key": "nope" }, body: JSON.stringify({ action: "approve" }) })).status, 401);

    const approval = await fetch(`${base}/api/decisions`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-operator-key": "op-secret" },
      body: JSON.stringify({ action: "approve" }),
    });
    assert.equal(approval.status, 200);
    const armed = await approval.json();
    assert.equal(armed.status, "mitigating");
    assert.equal(armed.decision, "approved");
    assert.equal(armed.protectedDestinationConfigured, true);

    // Unknown caller -> press 1 to continue, not connected yet.
    const unknownParams = { CallSid: "CA-unknown-1", From: "+12025559001", To: "+15550100000", CallStatus: "ringing" };
    const challenged = await client.voice(unknownParams);
    assert.equal(challenged.status, 200);
    const challengeXml = await challenged.text();
    assert.match(challengeXml, /<Gather input="dtmf" numDigits="1"/);
    assert.match(challengeXml, /Press 1 to continue\./);
    assert.doesNotMatch(challengeXml, /<Dial/);
    assert.match(challengeXml, /action="http:\/\/127\.0\.0\.1:\d+\/telephony\/twilio\/verify"/);

    const afterChallenge = app.engine.snapshot();
    assert.equal(afterChallenge.challenged, 1);
    assert.ok(afterChallenge.status === "mitigating" || afterChallenge.status === "awaiting", "screening may still be within its TTL");

    // Allowlisted caller still rings through the same approved screening.
    if (afterChallenge.status !== "mitigating") throw new Error("screening expired before the allowlist check; increase SCREENING_TTL_SECONDS for this test");
    const allowed = await client.voice({ CallSid: "CA-allowed-1", From: "+15550100002", To: "+15550100000", CallStatus: "ringing" });
    const allowedXml = await allowed.text();
    assert.match(allowedXml, /<Dial timeout="25"/);
    assert.match(allowedXml, /<Number>\+15550100001<\/Number>/);

    // The challenge is completed correctly -> dial; the caller is verified for this screening window.
    const press = await client.verify({ CallSid: "CA-unknown-1", From: "+12025559001", Digits: "1" });
    assert.equal(press.status, 200);
    const pressXml = await press.text();
    assert.match(pressXml, /<Dial timeout="25"/);
    assert.ok(app.engine.verified.has("+12025559001"));
    const knownAgain = await client.voice({ CallSid: "CA-unknown-1b", From: "+12025559001", To: "+15550100000", CallStatus: "ringing" });
    assert.match(await knownAgain.text(), /<Dial timeout="25"/);
    assert.ok((await app.engine.snapshot()).challenged >= 1);

    // What happened to each call is visible and auditable: challenge, allowlist, verified bridge.
    const review = app.engine.snapshot().recentCalls;
    assert.ok(review.length <= 12);
    assert.ok(review.some((call) => call.handling === "challenged" && call.caller.endsWith("01")), "unknown caller should have a challenged row");
    assert.ok(review.some((call) => call.handling === "dialed" && call.verified === true && call.caller.endsWith("01")), "press-1 caller should have a verified dialed row");
    assert.ok(review.some((call) => call.caller.endsWith("02") && call.handling === "dialed" && call.known === true), "allowlisted caller should be marked known");
    assert.ok(review.every((call) => !/\d{8,}/.test(call.caller)), "review rows must stay masked");
    assert.ok(review.every((call, index, all) => index === 0 || all[index - 1].at >= call.at), "review list must be newest first");

    // Wrong digit -> no bridge.
    const wrongDigit = await client.verify({ CallSid: "CA-unknown-9", From: "+12025559009", Digits: "2" });
    const wrongXml = await wrongDigit.text();
    assert.match(wrongXml, /Verification failed/);
    assert.doesNotMatch(wrongXml, /<Dial/);

    // The approved screening is time-boxed; when the TTL expires, unknown callers dial again.
    await waitFor(() => app.engine.status === "closed-approved", 6000, "screening TTL expiry");
    const closed = app.engine.snapshot();
    assert.equal(closed.decision, "approved");
    assert.match(closed.outcome, /TTL/);
    assert.match(closed.outcome, /press-1 challenge/);
    assert.equal(app.engine.verified.size, 0, "verified callers expire with the screening window");
    const afterExpiry = await client.voice({ CallSid: "CA-after-ttl", From: "+12025559002", To: "+15550100000", CallStatus: "ringing" });
    const afterXml = await afterExpiry.text();
    assert.match(afterXml, /<Dial timeout="25"/);
    assert.doesNotMatch(afterXml, /Press 1/);

    // Demo reset is not available when the server is wired to real telephony.
    assert.equal((await fetch(`${base}/api/demo/reset`, { method: "POST", headers: { "x-operator-key": "op-secret" } })).status, 409);
  } finally {
    await app.close();
  }
});

test("config refuses to expose Twilio webhooks without a signature secret", () => {
  assert.throws(
    () => configFromEnv({ DEMO_MODE: "false", TWILIO_ACCOUNT_SID: "ACtest", PORT: "0" }),
    /TWILIO_AUTH_TOKEN is required/,
  );
});
