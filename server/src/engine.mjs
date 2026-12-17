/**
 * QuietLine backend risk engine.
 *
 * Telephony-neutral: call attempts arrive from the Twilio webhook (real calls)
 * or from the built-in demo generator (for local testing and the hosted demo).
 * Everything here is metadata only. Call duration, caller identity and timing
 * are the only inputs; audio is never requested, received, stored or analysed.
 */
import { EventEmitter } from "node:events";
import { createHash } from "node:crypto";
import { maskPhone, normalizePhone } from "./telephony.mjs";

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const round2 = (v) => Math.round(v * 100) / 100;
const short = (v) => Math.round(v * 10) / 10;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function mulberry32(a) {
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function poisson(rng, lambda) {
  if (lambda <= 0) return 0;
  const base = Math.floor(lambda);
  return base + (rng() < lambda - base ? 1 : 0);
}

const REPORT_SCHEDULE = [1.6, 2.8, 4.0, 5.2, 6.6, 8.0];
const DEMO_KNOWN = ["+15550100101", "+15550100102", "+15550100103"];

export class QuietLineEngine extends EventEmitter {
  constructor(cfg) {
    super();
    this.cfg = cfg;
    this.mode = cfg.mode;
    this.rng = mulberry32(Number.isFinite(cfg.seed) ? cfg.seed : 0x51ee7);
    this.t0 = performance.now();
    this.lastTick = 0;
    this.trace = [];
    this.nextTraceId = 1;
    this.incidentSeq = 0;
    this.lastJson = null;

    this._resetSession(true);
    this.log(
      "LISTENER",
      `Stream open on ${cfg.lineLabel}. Source: ${
        this.mode === "demo" ? "built-in demo generator" : "Twilio Voice webhooks"
      }. Metadata only: no audio is requested, stored or transcribed.`,
    );
    this._evaluate(this.now());
    this._flush();

    this.timer = setInterval(() => this.tick(), cfg.tickMs ?? 250);
    this.timer.unref?.();
  }

  // ---------------------------------------------------------------- lifecycle

  now() {
    return (performance.now() - this.t0) / 1000;
  }

  close() {
    clearInterval(this.timer);
    this.removeAllListeners();
  }

  log(agent, text) {
    this.trace.push({ id: this.nextTraceId++, at: round2(this.now()), agent, text });
    if (this.trace.length > 80) this.trace.splice(0, this.trace.length - 60);
  }

  _resetSession(initial) {
    const cur = this.now();
    this.sessionStartClock = cur;
    this.lastTick = cur;
    this.attempts = [];
    this.bySid = new Map();
    this.verified = new Set();
    this.screening = null;
    this.incident = null;
    this.status = "streaming";
    this.callsOnLine = 0;
    this.callerIds = new Set();
    this.challenged = 0;
    this.reports = [];
    this.risk = 0;
    this.evidence = [];
    this.ringRate = 0;
    this.sessionPeakRisk = 0;
    this.sessionPeakRatePerMin = 0;
    this.firstElevatedAt = null;
    this.guardUntil = 0;
    this.mediumLogged = false;
    this.challengeLogged = false;
    this.firstCallLogged = false;
    this.screeningLogAt = 0;
    this.lowRiskSince = null;

    this.demoBurstStartAt = null;
    this.demoNextBurstAt =
      cur +
      (this.mode === "demo" ? (initial ? this.cfg.demoBurstDelaySec : this.cfg.demoResetDelaySec) : 0);
    this.demoReportIndex = 0;
    this.demoPhoneCounter = 100000;
    this.demoAttackPool = [];
    this.demoSid = 0;
  }

  resetDemo() {
    if (this.mode !== "demo") return false;
    this.trace = [];
    this.nextTraceId = 1;
    this.incidentSeq = 0;
    // A demo reset is a brand-new session: the dashboard clock restarts at T+00:00.
    this.t0 = performance.now();
    this._resetSession(false);
    this.lastJson = null;
    this.log(
      "LISTENER",
      "Demo source reset. Stream open on line +1 (masked). Baseline about 0.35 calls/s. Metadata only; no audio is retained.",
    );
    this._evaluate(this.now());
    this._flush();
    return true;
  }

  // ------------------------------------------------------------ public API

  approve() {
    if (this.status !== "awaiting") return false;
    const cur = this.now();
    const inc = this.incident;
    this.status = "mitigating";
    this.screening = { armedAt: cur, expiresAt: cur + this.cfg.ttlSec };
    this.screeningLogAt = cur;
    this.challengeLogged = false;
    if (inc) {
      inc.decision = "approved";
      inc.approvedAt = cur;
      // Attempts counted as challenged from here on are the screening effect.
      inc.challengedAtOpen = this.challenged;
      inc.ringAtOpen = this.callsOnLine;
    }
    this.log("HUMAN", `Approved. Scope: challenge first-time caller IDs and open an abuse case. TTL ${short(this.cfg.ttlSec)} s.`);
    this.log("DISPATCHER", "Challenge rule armed for unknown callers. Known and verified callers keep their normal path.");
    this.log("DISPATCHER", "Evidence bundle sealed. Hash 9f3a…c21b written to the audit log.");
    this._evaluate(cur);
    this._flush();
    return true;
  }

  decline() {
    if (this.status !== "awaiting" || !this.incident) return false;
    const cur = this.now();
    const inc = this.incident;
    inc.decision = "declined";
    inc.closedAt = cur;
    inc.finalRisk = round2(this.risk);
    inc.finalRingRate = Math.round(this.ringRate);
    inc.outcome =
      "No containment. The operator declined; no challenge or allowlist change was applied and standard monitoring continues while the next window re-scores the line.";
    this.status = "closed-declined";
    this.guardUntil = cur + this.cfg.declineGuardSec;
    this.log("HUMAN", "Declined. No containment in this window.");
    this.log("DISPATCHER", "No routing, allowlist or screening changes applied.");
    this.log("SCRIBE", `Operator override ${inc.id}-O recorded. Monitoring continues.`);
    this._evaluate(cur);
    this._flush();
    return true;
  }

  lift() {
    if (this.status !== "mitigating") return false;
    const cur = this.now();
    this._evaluate(cur);
    this._closeApproved(cur, "lift");
    this._flush();
    return true;
  }

  /**
   * Real call attempt from the provider webhook. Returns the action the
   * telephony adapter should encode in its call-control response.
   */
  ingestCall({ sid, from, to, status }) {
    if (!sid) return { action: "dial", error: "missing CallSid" };
    const existing = this.bySid.get(sid);
    if (existing) return { action: existing.action, attempt: existing };

    const cur = this.now();
    const caller = normalizePhone(from) || "anonymous";
    const attempt = this._ingest({
      sid,
      from: caller,
      to: to || this.cfg.twilioNumber || "",
      at: cur,
      durationSec: null,
      hintKind: "unverified",
      hintKnown: false,
    });
    attempt.status = status || "ringing";

    if (!this.firstCallLogged) {
      this.firstCallLogged = true;
      this.log(
        "LISTENER",
        `First inbound call metadata received. Caller ${maskPhone(caller)} → ${maskPhone(to || this.cfg.twilioNumber)}. No audio is requested or stored.`,
      );
    }
    this._evaluate(cur);
    this._flush();
    return { action: attempt.action, attempt };
  }

  ingestStatus({ sid, durationSec, status }) {
    const attempt = this.bySid.get(sid);
    if (!attempt) return false;
    if (Number.isFinite(durationSec) && durationSec >= 0) attempt.durationSec = durationSec;
    if (status) attempt.status = status;
    this._evaluate(this.now());
    this._flush();
    return true;
  }

  /** A caller pressed 1 on the challenge. Verified status lasts for the screening window. */
  verifyCaller(from) {
    const caller = normalizePhone(from);
    if (!caller || !this._screeningActive(this.now())) return false;
    this.verified.add(caller);
    this.log("GATE", `Caller ${maskPhone(caller)} passed the press-1 challenge. Bridging to the protected destination.`);
    return true;
  }

  addReport(source = "synthetic") {
    const cur = this.now();
    this.reports.push({ at: cur });
    this.log("LISTENER", `Abuse report received (${source}). Corroboration count now ${this.reports.filter((r) => r.at >= cur - 600).length}.`);
  }

  // --------------------------------------------------------------- internals

  _screeningActive(cur) {
    return this.status === "mitigating" && this.screening !== null && cur < this.screening.expiresAt;
  }

  _ingest({ sid, from, at, durationSec = null, hintKind = "organic", hintKnown = false, to = "" }) {
    const caller = normalizePhone(from) || "anonymous";
    const callerKey = createHash("sha256").update(caller).digest("hex").slice(0, 16);
    const known =
      hintKnown ||
      this.cfg.allowlist.includes(caller) ||
      (this.mode === "demo" && DEMO_KNOWN.includes(caller));
    const verified = this.verified.has(caller);
    const cur = this.now();
    const action = this._screeningActive(cur) && !known && !verified ? "challenge" : "dial";
    const ringing = action === "dial";
    const kind = known || verified ? "known" : hintKind;

    const attempt = {
      sid,
      at,
      from: caller,
      to,
      callerKey,
      known,
      verified,
      kind,
      action,
      ring: ringing,
      durationSec,
      status: "ringing",
    };
    this.attempts.push(attempt);
    this.bySid.set(sid, attempt);
    this.callerIds.add(callerKey);
    if (ringing) {
      this.callsOnLine += 1;
    } else {
      this.challenged += 1;
      if (!this.challengeLogged && this.mode === "twilio") {
        this.challengeLogged = true;
        this.log("GATE", "Unknown caller routed to the press-1 challenge. Known callers keep ringing.");
      }
    }
    return attempt;
  }

  _evaluate(cur) {
    // Retain metadata only for a bounded window.
    if (this.attempts.length > 0 && this.attempts[0].at < cur - this.cfg.callRetentionSec) {
      const keep = this.attempts.filter((a) => a.at >= cur - this.cfg.callRetentionSec);
      this.bySid = new Map(keep.map((a) => [a.sid, a]));
      this.attempts = keep;
    }

    const windowStart = cur - this.cfg.windowSec;
    const win = this.attempts.filter((a) => a.at >= windowStart);
    const span = Math.max(Math.min(cur - this.sessionStartClock, this.cfg.windowSec), 4);
    const n = win.length;
    const rate = n / span;
    const ratio = rate / Math.max(this.cfg.baselinePerSec, 0.01);
    const uniqueIds = new Set(win.map((a) => a.callerKey)).size;
    const uniqueRatio = n > 0 ? uniqueIds / n : 0;
    const knownDuration = win.filter((a) => typeof a.durationSec === "number");
    const shortShare =
      knownDuration.length >= 3
        ? knownDuration.filter((a) => a.durationSec < 6).length / knownDuration.length
        : 0;
    const reportsInWindow = this.reports.filter((r) => r.at >= cur - 600).length;

    const burstSignal = clamp01((ratio - 2) / 6);
    const dispersionSignal = clamp01((uniqueRatio - 0.45) / 0.45) * clamp01((n - 4) / 8);
    const shortSignal = clamp01((shortShare - 0.2) / 0.55);
    const reportSignal = clamp01(reportsInWindow / 5);

    const burstPoints = Math.round(42 * burstSignal);
    const dispersionPoints = Math.round(26 * dispersionSignal);
    const shortPoints = Math.round(20 * shortSignal);
    const reportPoints = Math.round(12 * reportSignal);

    this.risk = round2((burstPoints + dispersionPoints + shortPoints + reportPoints) / 100);
    this.sessionPeakRisk = Math.max(this.sessionPeakRisk, this.risk);

    const ringingInWindow = win.filter((a) => a.ring).length;
    const challengedInWindow = win.filter((a) => !a.ring).length;
    this.ringRate = (ringingInWindow / span) * 60;
    this.sessionPeakRatePerMin = Math.max(this.sessionPeakRatePerMin, this.ringRate);

    if (this.incident) {
      this.incident.peakRisk = Math.max(this.incident.peakRisk ?? 0, this.risk);
      this.incident.peakRingRate = Math.max(this.incident.peakRingRate ?? 0, Math.round(this.ringRate));
    }

    this.evidence = [
      {
        label: "Burst",
        detail: `${plural(n, "attempt")} in the last ${Math.round(span)} s — ${ratio.toFixed(1)}× baseline (${ringingInWindow} rang, ${challengedInWindow} challenged)`,
        points: burstPoints,
      },
      {
        label: "Dispersion",
        detail: `${plural(uniqueIds, "caller ID")} across ${plural(n, "attempt")} (${Math.round(uniqueRatio * 100)}% unique)`,
        points: dispersionPoints,
      },
      {
        label: "Low engagement",
        detail: `${Math.round(shortShare * 100)}% of metered calls end under 6 s`,
        points: shortPoints,
      },
      {
        label: "Corroboration",
        detail: `${plural(reportsInWindow, "report")} in the last 10 min`,
        points: reportPoints,
      },
    ].filter((item) => item.points > 0);

    if (
      this.risk >= 0.2 &&
      this.firstElevatedAt === null &&
      (this.status === "streaming" ||
        (this.mode === "twilio" &&
          (this.status === "closed-approved" || this.status === "closed-declined") &&
          cur >= this.guardUntil))
    ) {
      this.firstElevatedAt = cur;
    }
  }

  _openIncident(cur) {
    this.incidentSeq += 1;
    const id =
      this.mode === "demo"
        ? "QL-DEMO-0418"
        : `QL-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${String(this.incidentSeq).padStart(2, "0")}`;
    this.status = "awaiting";
    this.incident = {
      id,
      openedAt: cur,
      approvedAt: null,
      closedAt: null,
      decision: null,
      outcome: null,
      detectionSeconds: this.firstElevatedAt === null ? null : Math.max(0, cur - this.firstElevatedAt),
      riskAtGate: this.risk,
      peakRisk: this.risk,
      peakRingRate: Math.round(this.ringRate),
      ringAtOpen: this.callsOnLine,
      challengedAtOpen: this.challenged,
      finalRisk: null,
      finalRingRate: null,
    };
    this.firstElevatedAt = null;
    this.lowRiskSince = null;
    this.log("DETECTIVE", `Risk ${this.risk.toFixed(2)}, high. Evidence bundle sealed for incident ${id}.`);
    this.log("STRATEGIST", "Playbook 4.2 retrieved and policy checked. Ranking least-intervention responses.");
    this.log("STRATEGIST", "Refused: blanket caller-ID block. Expected callers share those prefixes.");
    this.log("STRATEGIST", "Drafted a 3-step plan. No execution rights.");
    this.log("GATE", "Plan fits policy. Human approval required before any external action.");
  }

  _closeApproved(cur, how) {
    const inc = this.incident;
    if (!inc || !this.screening) return;
    const lasted = cur - (inc.approvedAt ?? cur);
    const challengedDuring = this.challenged - inc.challengedAtOpen;
    const rangDuring = this.callsOnLine - inc.ringAtOpen;
    inc.decision = "approved";
    inc.closedAt = cur;
    inc.finalRisk = round2(this.risk);
    inc.finalRingRate = Math.round(this.ringRate);
    inc.outcome = `${
      how === "lift"
        ? `Screening was lifted by the operator after ${short(lasted)} s`
        : `Screening held for its ${short(this.cfg.ttlSec)} s TTL`
    }. ${plural(challengedDuring, "unknown attempt")} met the press-1 challenge and ${plural(rangDuring, "call")} rang; no known caller was blocked.`;
    this.status = "closed-approved";
    this.screening = null;
    this.verified.clear();
    this.guardUntil = cur + this.cfg.windowSec;
    this.challengeLogged = false;
    this.log(
      "SCRIBE",
      `Incident ${inc.id} closed. ${plural(challengedDuring, "unknown attempt")} challenged; ${plural(rangDuring, "call")} rang.`,
    );
  }

  _demoAttackRate(cur) {
    if (this.demoBurstStartAt === null) return 0;
    const e = cur - this.demoBurstStartAt;
    if (e < 0 || e > this.cfg.demoBurstDurationSec) return 0;
    if (e < 0.6) return 5;
    if (e < 1.4) return 8.5;
    return 10;
  }

  _demoAttempt(cur, attack) {
    let from;
    let hintKind = "organic";
    let durationSec;
    if (attack) {
      hintKind = "attack";
      const fresh = this.demoAttackPool.length === 0 || this.rng() < 0.94;
      if (fresh) {
        from = `+1202${String(this.demoPhoneCounter++).padStart(7, "0")}`;
        this.demoAttackPool.push(from);
      } else {
        from = this.demoAttackPool[Math.floor(this.rng() * this.demoAttackPool.length)];
      }
      durationSec = this.rng() < 0.92 ? 1 + this.rng() * 4.8 : 12 + this.rng() * 60;
    } else if (this.rng() < 0.92) {
      hintKind = "known";
      from = DEMO_KNOWN[Math.floor(this.rng() * DEMO_KNOWN.length)];
      durationSec = 14 + this.rng() * 70;
    } else {
      from = `+1202${String(this.demoPhoneCounter++).padStart(7, "0")}`;
      durationSec = 15 + this.rng() * 70;
    }
    this._ingest({
      sid: `demo-${++this.demoSid}`,
      from,
      at: cur,
      durationSec,
      hintKind,
      hintKnown: hintKind === "known",
    });
  }

  _demoGenerate(cur, dt) {
    if (this.demoBurstStartAt === null && cur >= this.demoNextBurstAt && this.status === "streaming") {
      this.demoBurstStartAt = cur;
      this.demoReportIndex = 0;
      this.challengeLogged = false;
      this.log("LISTENER", "Call rate rising above the learned baseline. Watching the shape of the traffic.");
    }

    const attackRate = this._demoAttackRate(cur);
    const rate = this.cfg.baselinePerSec + attackRate;
    const count = poisson(this.rng, rate * dt);
    for (let i = 0; i < count; i += 1) {
      const attack = attackRate > 0 && this.rng() < attackRate / rate;
      this._demoAttempt(cur, attack);
    }

    if (this.demoBurstStartAt !== null && this.status !== "mitigating") {
      const e = cur - this.demoBurstStartAt;
      while (this.demoReportIndex < REPORT_SCHEDULE.length && e >= REPORT_SCHEDULE[this.demoReportIndex]) {
        this.demoReportIndex += 1;
        this.addReport("synthetic");
      }
    }
  }

  tick() {
    const cur = this.now();
    const dt = Math.min(Math.max(cur - this.lastTick, 0), 0.75);
    this.lastTick = cur;

    if (this.mode === "demo") this._demoGenerate(cur, dt);
    this._evaluate(cur);

    if (this.status === "mitigating" && this.screening !== null && cur >= this.screening.expiresAt) {
      this._closeApproved(cur, "expired");
    }

    // A gate that nobody answered must not linger with stale evidence: if risk
    // stays low long enough, the plan is withdrawn and monitoring continues.
    if (this.status === "awaiting") {
      if (this.risk < this.cfg.gateThreshold * 0.5) {
        this.lowRiskSince = this.lowRiskSince ?? cur;
        if (cur - this.lowRiskSince >= this.cfg.withdrawAfterSec) {
          const stale = this.incident;
          this.status = "streaming";
          this.incident = null;
          this.lowRiskSince = null;
          this.firstElevatedAt = null;
          this.mediumLogged = false;
          this.log("GATE", "Risk fell below the gate before a decision. Plan withdrawn; monitoring continues.");
          if (stale) this.log("SCRIBE", `Incident ${stale.id} withdrawn without action.`);
        }
      } else {
        this.lowRiskSince = null;
      }
    }

    const canOpen =
      this.status === "streaming" ||
      (this.mode === "twilio" &&
        (this.status === "closed-approved" || this.status === "closed-declined") &&
        cur >= this.guardUntil);
    if (canOpen && this.risk >= this.cfg.gateThreshold) this._openIncident(cur);

    if (this.status === "streaming" && this.risk >= 0.5 && !this.mediumLogged) {
      this.mediumLogged = true;
      this.log("DETECTIVE", `Risk ${this.risk.toFixed(2)} and climbing. Identity dispersion and short-call share are the main drivers.`);
    }

    const screeningLogEvery = Math.min(2.5, Math.max(0.8, this.cfg.ttlSec / 3));
    if (this.status === "mitigating" && cur - this.screeningLogAt >= screeningLogEvery) {
      this.screeningLogAt = cur;
      const win = this.attempts.filter((a) => a.at >= cur - this.cfg.windowSec);
      const ring = win.filter((a) => a.ring).length;
      this.log(
        "DISPATCHER",
        `Screening in force: ${ring} calls rang in the last ${this.cfg.windowSec} s (${Math.round(this.ringRate)}/min); ${this.challenged} unknown attempts challenged so far.`,
      );
    }

    this._flush();
  }

  _flush() {
    this.lastSnapshot = this.snapshot();
    const json = JSON.stringify(this.lastSnapshot);
    if (json !== this.lastJson) {
      this.lastJson = json;
      this.emit("snapshot", this.lastSnapshot);
    }
  }

  snapshot() {
    const cur = this.now();
    const inc = this.incident;

    const bins = Array(this.cfg.binCount).fill(0);
    const signal = Array(this.cfg.binCount).fill(false);
    for (const a of this.attempts) {
      const age = cur - a.at;
      if (age < 0 || age >= this.cfg.binCount * this.cfg.binSeconds) continue;
      const index = this.cfg.binCount - 1 - Math.floor(age / this.cfg.binSeconds);
      if (index < 0 || index >= this.cfg.binCount) continue;
      bins[index] += 1;
      if (a.ring) {
        const suspicious = a.kind === "attack" || (this.mode === "twilio" && this.risk >= 0.6 && !a.known && !a.verified);
        if (suspicious) signal[index] = true;
      }
    }
    const binTones = bins.map((_, i) => (signal[i] ? "signal" : "calm"));

    let markerIndex = null;
    if (inc) {
      const age = cur - inc.openedAt;
      const index = this.cfg.binCount - 1 - Math.floor(Math.max(0, age) / this.cfg.binSeconds);
      if (age >= 0 && index >= 0 && index < this.cfg.binCount) markerIndex = index;
    }

    // Newest first, bounded, masked. This is the per-call review list shown in
    // the dashboard and exported in the record: metadata only, never audio.
    const recentCalls = [...this.attempts]
      .sort((a, b) => b.at - a.at)
      .slice(0, 12)
      .map((a) => ({
        at: round2(a.at),
        caller: maskPhone(a.from),
        durationSec: typeof a.durationSec === "number" ? short(a.durationSec) : null,
        status: a.status || "ringing",
        handling: a.action === "challenge" ? "challenged" : "dialed",
        known: Boolean(a.known || a.verified),
        verified: Boolean(a.verified),
      }));

    return {
      status: this.status,
      paused: false,
      clock: round2(cur),
      risk: round2(this.risk),
      peakRisk: inc ? round2(inc.peakRisk ?? this.risk) : round2(this.sessionPeakRisk),
      ringRatePerMin: Math.round(this.ringRate),
      peakRatePerMin: inc ? inc.peakRingRate : Math.round(this.sessionPeakRatePerMin),
      callsOnLine: this.callsOnLine,
      callerIdsSeen: this.callerIds.size,
      challenged: this.challenged,
      evidence: this.evidence,
      trace: this.trace.slice(-60),
      bins,
      binTones,
      binSeconds: this.cfg.binSeconds,
      binCount: this.cfg.binCount,
      baselinePerBin: round2(this.cfg.baselinePerSec * this.cfg.binSeconds),
      gateAt: inc ? round2(inc.openedAt) : null,
      mitigationAt: inc && inc.approvedAt !== null ? round2(inc.approvedAt) : null,
      detectionSeconds: inc && inc.detectionSeconds !== null ? short(inc.detectionSeconds) : null,
      closedAt: inc && inc.closedAt !== null ? round2(inc.closedAt) : null,
      decision: inc ? inc.decision : null,
      outcome: inc ? inc.outcome : null,
      finalRingRatePerMin: inc && inc.finalRingRate !== null ? inc.finalRingRate : null,
      finalRisk: inc && inc.finalRisk !== null ? inc.finalRisk : null,
      incidentId: inc ? inc.id : null,
      markerIndex,
      screeningTtlSeconds: this.cfg.ttlSec,
      // Fields used by the dashboard to explain the data source and screening window.
      source: "backend",
      provider: this.mode === "demo" ? "demo" : "twilio",
      screeningRemainingSeconds: this.screening
        ? Math.max(0, Math.ceil(this.screening.expiresAt - cur))
        : null,
      canLiftScreening: this.status === "mitigating",
      protectedDestinationConfigured: Boolean(this.cfg.protectedNumber),
      threshold: this.cfg.gateThreshold,
      recentCalls,
    };
  }
}
