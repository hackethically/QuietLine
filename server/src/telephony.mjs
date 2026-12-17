/**
 * Telephony primitives for the QuietLine backend.
 *
 * Provider-specific details live here: Twilio Voice webhook signature
 * validation and TwiML call-control responses. A different provider (Exotel,
 * Plivo, Knowlarity, ...) needs its own adapter for signature verification and
 * call-control instructions, but it can feed the same engine.ingestCall() /
 * ingestStatus() path and reuse the rest of the pipeline.
 *
 * Privacy: this module never touches recordings. No TwiML generated here
 * records audio, and no recording URL parameter is read anywhere in the server.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

/** Show only a country hint and the last two digits. Never expose a full number in snapshots or logs. */
export function maskPhone(value) {
  if (value === undefined || value === null || value === "") return "unknown";
  const raw = String(value).trim();
  if (raw.toLowerCase() === "anonymous") return "anonymous";
  const digits = raw.replace(/[^\d+]/g, "");
  if (digits.length <= 4) return "••••";
  return `${digits.startsWith("+") ? "+" : ""}${digits.replace(/^\+/, "").slice(0, 1)}${"•".repeat(6)}${digits.slice(-2)}`;
}

/** Normalise to E.164-ish input when possible; anonymous or malformed input stays empty. */
export function normalizePhone(value) {
  if (value === undefined || value === null) return "";
  const raw = String(value).trim();
  if (/^\+[1-9]\d{6,14}$/.test(raw)) return raw;
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.length < 7 || digits.length > 15) return "";
  return `+${digits}`;
}

export function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * Validate the X-Twilio-Signature header for a form-encoded webhook request.
 * Twilio's scheme: HMAC-SHA1 (base64) over the full request URL followed by
 * every POST parameter sorted by name, concatenated as name + value.
 */
export function validateTwilioSignature({ authToken, signature, url, params }) {
  if (!authToken || !signature) return false;
  const data = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  const expected = createHmac("sha1", authToken).update(Buffer.from(data, "utf8")).digest("base64");
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(String(signature), "utf8");
  return expectedBuf.length === providedBuf.length && timingSafeEqual(expectedBuf, providedBuf);
}

const wrap = (inner) => `<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`;

function safeDialNumber(value) {
  return /^\+[1-9]\d{6,14}$/.test(String(value || "")) ? String(value) : "";
}

/**
 * Ring the protected destination. Used for known/allowlisted callers and for
 * callers who have just passed the challenge. If no destination is configured
 * the caller hears a short explanation instead of being connected.
 */
export function dialTwiml({ protectedNumber, actionUrl }) {
  const number = safeDialNumber(protectedNumber);
  if (!number) {
    return wrap(
      '<Say voice="alice">This line is protected by QuietLine. No destination is configured for it yet. Goodbye.</Say><Hangup/>',
    );
  }
  const actionAttr = actionUrl
    ? ` action="${escapeXml(actionUrl)}" method="POST"`
    : "";
  return wrap(`<Dial timeout="25"${actionAttr}><Number>${escapeXml(number)}</Number></Dial>`);
}

/**
 * Challenge an unknown caller while screening is armed. This is the concrete
 * "press 1 to continue" instruction sent back to Twilio; it is only returned
 * after a human has approved screening.
 */
export function gatherTwiml({ actionUrl }) {
  return wrap(
    `<Gather input="dtmf" numDigits="1" timeout="6" action="${escapeXml(actionUrl)}" method="POST"><Say voice="alice">This number is screening unusual call volume. Press 1 to continue.</Say></Gather><Say voice="alice">We did not receive a response. Goodbye.</Say><Hangup/>`,
  );
}

export function failedChallengeTwiml() {
  return wrap('<Say voice="alice">Verification failed. Goodbye.</Say><Hangup/>');
}
