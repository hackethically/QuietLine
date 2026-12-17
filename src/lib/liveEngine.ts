/**
 * QuietLine live engine.
 *
 * A small, dependency-free, browser-side event loop that emits synthetic call
 * attempts at a 1× clock and re-scores risk on every tick. It exists so the
 * portfolio demo can show real streaming behaviour (sliding-window features,
 * auto-escalation, human gate, mitigation decay) without a carrier feed or a
 * backend. In a production build this class is replaced by an adapter over
 * WebSocket/SSE call-detail-record and abuse-report streams.
 */

export const LIVE_TICK_MS = 250;
export const LIVE_BIN_SECONDS = 2;
export const LIVE_BIN_COUNT = 12;
export const LIVE_BASELINE_PER_SEC = 0.35;
export const LIVE_BASELINE_PER_BIN = LIVE_BASELINE_PER_SEC * LIVE_BIN_SECONDS;
export const LIVE_GATE_RISK = 0.8;
export const LIVE_FEATURE_WINDOW_SEC = 7;
export const LIVE_SCREENING_TTL_SEC = 30;

const ATTACK_START_SEC = 4;
const REPORT_SCHEDULE = [1.6, 2.8, 4.0, 5.2, 6.6, 8.0] as const;
const INCIDENT_ID = "QL-LIVE-0418";

export type LiveAgent =
  | "LISTENER"
  | "DETECTIVE"
  | "STRATEGIST"
  | "GATE"
  | "HUMAN"
  | "DISPATCHER"
  | "SCRIBE";

export type LiveStatus =
  | "idle"
  | "streaming"
  | "awaiting"
  | "mitigating"
  | "closed-approved"
  | "closed-declined";

export type LiveTone = "signal" | "calm";
export type LiveDecision = "approved" | "declined";

export interface LiveTraceEntry {
  id: number;
  at: number;
  agent: LiveAgent;
  text: string;
}

export interface LiveEvidenceItem {
  label: string;
  detail: string;
  points: number;
}

export interface RecentCall {
  at: number;
  caller: string;
  durationSec: number | null;
  status: string;
  handling: "dialed" | "challenged" | "rang";
  known: boolean;
  verified: boolean;
}

export interface LiveSnapshot {
  status: LiveStatus;
  paused: boolean;
  clock: number;
  risk: number;
  peakRisk: number;
  ringRatePerMin: number;
  peakRatePerMin: number;
  callsOnLine: number;
  callerIdsSeen: number;
  challenged: number;
  evidence: LiveEvidenceItem[];
  trace: LiveTraceEntry[];
  bins: number[];
  binTones: LiveTone[];
  binSeconds: number;
  binCount: number;
  baselinePerBin: number;
  gateAt: number | null;
  mitigationAt: number | null;
  detectionSeconds: number | null;
  closedAt: number | null;
  decision: LiveDecision | null;
  outcome: string | null;
  finalRingRatePerMin: number | null;
  finalRisk: number | null;
  incidentId: string | null;
  markerIndex: number | null;
  screeningTtlSeconds: number;
  recentCalls: RecentCall[];
  /* Optional fields: the in-browser synthetic engine omits them; the backend fills them. */
  source?: "synthetic" | "backend";
  provider?: "browser" | "demo" | "twilio";
  screeningRemainingSeconds?: number | null;
  canLiftScreening?: boolean;
  protectedDestinationConfigured?: boolean;
  threshold?: number;
}

export const LIVE_INCIDENT_PLAN = [
  {
    tone: "primary",
    label: "Recommended",
    title: "Challenge first-time callers",
    detail:
      "At the network edge, ask unrecognized caller IDs to tap a callback prompt before the call rings. Verified callers bypass.",
  },
  {
    tone: "included",
    label: "Included",
    title: "Preserve and report",
    detail:
      "Seal 20 minutes of metadata and open a carrier abuse case. No call content is recorded.",
  },
  {
    tone: "deferred",
    label: "Auto-expire",
    title: "Re-check in 15 minutes",
    detail: "Screening lifts automatically unless a human extends it.",
  },
] as const;

export function idleLiveSnapshot(): LiveSnapshot {
  return {
    status: "idle",
    paused: false,
    clock: 0,
    risk: 0,
    peakRisk: 0,
    ringRatePerMin: 0,
    peakRatePerMin: 0,
    callsOnLine: 0,
    callerIdsSeen: 0,
    challenged: 0,
    evidence: [],
    trace: [],
    bins: Array<number>(LIVE_BIN_COUNT).fill(0),
    binTones: Array<LiveTone>(LIVE_BIN_COUNT).fill("calm"),
    binSeconds: LIVE_BIN_SECONDS,
    binCount: LIVE_BIN_COUNT,
    baselinePerBin: LIVE_BASELINE_PER_BIN,
    gateAt: null,
    mitigationAt: null,
    detectionSeconds: null,
    closedAt: null,
    decision: null,
    outcome: null,
    finalRingRatePerMin: null,
    finalRisk: null,
    incidentId: null,
    markerIndex: null,
    screeningTtlSeconds: LIVE_SCREENING_TTL_SEC,
    recentCalls: [],
    source: "synthetic",
    provider: "browser",
    screeningRemainingSeconds: null,
    canLiftScreening: false,
    protectedDestinationConfigured: false,
    threshold: LIVE_GATE_RISK,
  };
}

export function formatLiveClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  return `${String(minutes).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

interface RingEvent {
  at: number;
  callerId: number;
  durationSec: number;
  kind: "known" | "organic" | "attack";
}

type RingKind = RingEvent["kind"];

/** Seeded PRNG so a given run is reproducible while still feeling noisy. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const round2 = (value: number) => Math.round(value * 100) / 100;

function poisson(rng: () => number, lambda: number): number {
  if (lambda <= 0) return 0;
  const base = Math.floor(lambda);
  return base + (rng() < lambda - base ? 1 : 0);
}

export class LiveEngine {
  private readonly rng: () => number;
  private lastMs: number;

  private status: LiveStatus = "streaming";
  private paused = false;
  private clock = 0;

  private ringEvents: RingEvent[] = [];
  private readonly knownCallers = [104, 211, 305];
  private nextCallerId = 5200;
  private attackCallers: number[] = [];
  private allCallerIds = new Set<number>();
  private callsOnLine = 0;
  private challenged = 0;
  private reports = 0;
  private nextReportIndex = 0;

  private trace: LiveTraceEntry[] = [];
  private nextTraceId = 1;

  private risk = 0;
  private peakRisk = 0;
  private evidence: LiveEvidenceItem[] = [];
  private gateAt: number | null = null;
  private mitigationAt: number | null = null;
  private closedAt: number | null = null;
  private detectionSeconds: number | null = null;
  private decision: LiveDecision | null = null;
  private outcome: string | null = null;
  private peakRatePerMin = 0;
  private finalRatePerMin: number | null = null;
  private finalRisk: number | null = null;

  private loggedDetective = false;
  private loggedMediumRisk = false;
  private mitigationLogAt = 0;

  private lastSnapshot: LiveSnapshot;

  constructor(nowMs: number, seed = 0x51ee7) {
    this.rng = mulberry32(seed);
    this.lastMs = nowMs;
    this.log(
      "LISTENER",
      "Stream open on line +1 (masked). Baseline ≈ 0.35 calls/s. Metadata only; no audio is retained.",
    );
    this.evaluate();
    this.lastSnapshot = this.buildSnapshot();
  }

  // --------------------------------------------------------------- controls

  getSnapshot(): LiveSnapshot {
    this.lastSnapshot = this.buildSnapshot();
    return this.lastSnapshot;
  }

  tick(nowMs: number): LiveSnapshot {
    if (this.paused || this.status === "idle") {
      this.lastMs = nowMs;
      return this.lastSnapshot;
    }

    const dt = Math.min(Math.max((nowMs - this.lastMs) / 1000, 0), 0.75);
    this.lastMs = nowMs;

    if (dt <= 0 || this.isClosed()) return this.lastSnapshot;

    this.advance(dt);
    this.lastSnapshot = this.buildSnapshot();
    return this.lastSnapshot;
  }

  pause(): void {
    this.paused = true;
  }

  resume(nowMs: number): void {
    this.paused = false;
    this.lastMs = nowMs;
  }

  approve(): LiveSnapshot {
    if (this.status !== "awaiting") return this.getSnapshot();

    this.paused = false;
    this.decision = "approved";
    this.status = "mitigating";
    this.mitigationAt = this.clock;
    this.mitigationLogAt = this.clock;

    this.log(
      "HUMAN",
      "Approved. Scope: challenge first-time caller IDs and open an abuse case. TTL 30 s.",
    );
    this.log(
      "DISPATCHER",
      "Challenge rule armed for line +1. Verified callers keep their normal path.",
    );
    this.log("DISPATCHER", "Evidence bundle sealed. Hash 9f3a…c21b written to the audit log.");

    return this.getSnapshot();
  }

  decline(): LiveSnapshot {
    if (this.status !== "awaiting") return this.getSnapshot();

    this.decision = "declined";
    this.status = "closed-declined";
    this.closedAt = this.clock;
    this.finalRatePerMin = this.ratePerMinute();
    this.finalRisk = this.risk;
    this.outcome =
      "No containment. The operator declined, no external action was taken, and standard monitoring continues while the next window re-scores the line.";

    this.log("HUMAN", "Declined. No containment in this window.");
    this.log("DISPATCHER", "No routing, allowlist or screening changes applied.");
    this.log("SCRIBE", "Operator override QL-LIVE-0418-O recorded. Monitoring continues.");

    return this.getSnapshot();
  }

  // ---------------------------------------------------------------- internals

  private isClosed(): boolean {
    return this.status === "closed-approved" || this.status === "closed-declined";
  }

  private log(agent: LiveAgent, text: string): void {
    this.trace.push({ id: this.nextTraceId, at: this.clock, agent, text });
    this.nextTraceId += 1;
  }

  private attackRateAt(at: number): number {
    // A steep but non-instant ramp reads as a campaign in a 24 s window.
    if (at < ATTACK_START_SEC) return 0;
    const elapsed = at - ATTACK_START_SEC;
    if (elapsed < 0.6) return 5;
    if (elapsed < 1.4) return 8.5;
    return 10;
  }

  private recentEvents(): RingEvent[] {
    const cutoff = this.clock - LIVE_FEATURE_WINDOW_SEC;
    return this.ringEvents.filter((event) => event.at >= cutoff);
  }

  private ratePerMinute(): number {
    const span = Math.max(Math.min(this.clock, LIVE_FEATURE_WINDOW_SEC), 4);
    return (this.recentEvents().length / span) * 60;
  }

  private emitRingEvent(at: number, kind: RingKind): void {
    let callerId: number;
    let durationSec: number;

    if (kind === "attack") {
      const fresh = this.attackCallers.length === 0 || this.rng() < 0.94;
      callerId = fresh
        ? this.nextCallerId++
        : this.attackCallers[Math.floor(this.rng() * this.attackCallers.length)];
      if (fresh) this.attackCallers.push(callerId);
      durationSec =
        this.rng() < 0.92 ? 1 + this.rng() * 4.8 : 12 + this.rng() * 60;
    } else if (kind === "known") {
      callerId =
        this.rng() < 0.84
          ? this.knownCallers[0]
          : this.knownCallers[1 + Math.floor(this.rng() * 2)];
      durationSec = 14 + this.rng() * 70;
    } else {
      callerId = this.nextCallerId++;
      durationSec = 15 + this.rng() * 70;
    }

    this.ringEvents.push({ at, callerId, durationSec, kind });
    this.callsOnLine += 1;
    this.allCallerIds.add(callerId);
  }

  private advance(dt: number): void {
    const startClock = this.clock;
    this.clock += dt;

    const screening = this.mitigationAt !== null;

    // Corroborating abuse reports arrive while the flood is unchallenged.
    if (!screening) {
      while (
        this.nextReportIndex < REPORT_SCHEDULE.length &&
        this.clock - ATTACK_START_SEC >= REPORT_SCHEDULE[this.nextReportIndex]
      ) {
        this.reports += 1;
        this.nextReportIndex += 1;
        this.log(
          "LISTENER",
          `Abuse report ${this.reports} received for the masked line (synthetic). Corroboration count now ${this.reports}.`,
        );
      }
    }

    // Ringing calls. Before mitigation this mixes baseline and attack traffic;
    // after mitigation only verified / already-known callers still ring.
    const ringRate = screening
      ? LIVE_BASELINE_PER_SEC * 0.95
      : LIVE_BASELINE_PER_SEC + this.attackRateAt(this.clock);
    const ringing = poisson(this.rng, ringRate * dt);

    for (let i = 0; i < ringing; i += 1) {
      const at = startClock + this.rng() * dt;
      let kind: RingKind;

      if (screening) {
        kind = this.rng() < 0.94 ? "known" : "organic";
      } else if (at >= ATTACK_START_SEC) {
        const attackRate = this.attackRateAt(at);
        const attackShare = attackRate / (attackRate + LIVE_BASELINE_PER_SEC);
        kind = this.rng() < attackShare ? "attack" : this.rng() < 0.92 ? "known" : "organic";
      } else {
        kind = this.rng() < 0.92 ? "known" : "organic";
      }

      this.emitRingEvent(at, kind);
    }

    // Unknown attempts still arrive while screening is on; the challenge keeps
    // them from reaching the handset. Count them as challenged, not as rings.
    if (screening) {
      this.challenged += poisson(this.rng, this.attackRateAt(this.clock) * dt);
    }

    this.evaluate();

    if (this.status === "streaming") {
      if (!this.loggedDetective && this.clock - ATTACK_START_SEC >= 0.75) {
        this.loggedDetective = true;
        this.log(
          "DETECTIVE",
          "Correlating caller-ID dispersion, call durations and abuse reports across the live window.",
        );
      }

      if (!this.loggedMediumRisk && this.risk >= 0.5) {
        this.loggedMediumRisk = true;
        this.log(
          "DETECTIVE",
          `Risk ${this.risk.toFixed(2)} and climbing. Identity dispersion and short-call share are the main drivers.`,
        );
      }

      if (this.risk >= LIVE_GATE_RISK && this.clock - ATTACK_START_SEC >= 2) {
        this.escalate();
      }
    }

    if (this.status === "mitigating" && this.mitigationAt !== null) {
      if (this.clock - this.mitigationLogAt >= 2.4) {
        this.mitigationLogAt = this.clock;
        this.log(
          "DISPATCHER",
          `Screening in force: ${this.recentEvents().length} calls rang in the last ${LIVE_FEATURE_WINDOW_SEC} s (${Math.round(this.ratePerMinute())}/min); ${this.challenged} unknown attempts challenged so far.`,
        );
      }

      if (this.clock - this.mitigationAt >= 4 && this.risk < 0.45) {
        this.closeApproved();
      }
    }

    // Keep only events that can still appear in the rolling chart window.
    const keepFrom = this.clock - (LIVE_BIN_COUNT * LIVE_BIN_SECONDS + 2);
    if (this.ringEvents.length > 0 && this.ringEvents[0].at < keepFrom) {
      this.ringEvents = this.ringEvents.filter((event) => event.at >= keepFrom);
    }
  }

  private evaluate(): void {
    const recent = this.recentEvents();
    const span = Math.max(Math.min(this.clock, LIVE_FEATURE_WINDOW_SEC), 4);
    const rate = recent.length / span;
    const ratio = rate / LIVE_BASELINE_PER_SEC;
    const uniqueIds = new Set(recent.map((event) => event.callerId)).size;
    const uniqueRatio = recent.length > 0 ? uniqueIds / recent.length : 0;
    const shortShare =
      recent.length > 0
        ? recent.filter((event) => event.durationSec < 6).length / recent.length
        : 0;

    const burstSignal = clamp01((ratio - 2) / 6);
    const dispersionSignal =
      clamp01((uniqueRatio - 0.45) / 0.45) * clamp01((recent.length - 4) / 8);
    const shortSignal = clamp01((shortShare - 0.2) / 0.55);
    const reportSignal = clamp01(this.reports / 5);

    const burstPoints = Math.round(42 * burstSignal);
    const dispersionPoints = Math.round(26 * dispersionSignal);
    const shortPoints = Math.round(20 * shortSignal);
    const reportPoints = Math.round(12 * reportSignal);

    this.risk = (burstPoints + dispersionPoints + shortPoints + reportPoints) / 100;
    this.peakRisk = Math.max(this.peakRisk, this.risk);

    if (this.mitigationAt === null) {
      this.peakRatePerMin = Math.max(this.peakRatePerMin, rate * 60);
    }

    // Displayed points always sum to risk × 100, so the card explains its score.
    this.evidence = [
      {
        label: "Burst",
        detail: `${recent.length} calls in the last ${Math.round(span)} s — ${ratio.toFixed(1)}× baseline`,
        points: burstPoints,
      },
      {
        label: "Dispersion",
        detail: `${uniqueIds} caller IDs across ${recent.length} calls (${Math.round(uniqueRatio * 100)}% unique)`,
        points: dispersionPoints,
      },
      {
        label: "Low engagement",
        detail: `${Math.round(shortShare * 100)}% of calls end under 6 s`,
        points: shortPoints,
      },
      {
        label: "Corroboration",
        detail: `${this.reports} synthetic abuse report${this.reports === 1 ? "" : "s"}`,
        points: reportPoints,
      },
    ].filter((item) => item.points > 0);
  }

  private escalate(): void {
    this.status = "awaiting";
    this.gateAt = this.clock;
    this.detectionSeconds = Math.max(0, this.clock - ATTACK_START_SEC);

    this.log(
      "DETECTIVE",
      `Risk ${this.risk.toFixed(2)}, high. Evidence bundle sealed for incident ${INCIDENT_ID}.`,
    );
    this.log(
      "STRATEGIST",
      "Playbook 4.2 retrieved and policy checked. Ranking least-intervention responses.",
    );
    this.log(
      "STRATEGIST",
      "Refused: blanket caller-ID block. Two expected callers share those prefixes.",
    );
    this.log("STRATEGIST", "Drafted a 3-step plan. No execution rights.");
    this.log("GATE", "Plan fits policy. Human approval required before any external action.");
  }

  private closeApproved(): void {
    if (this.mitigationAt === null || this.isClosed()) return;

    const clearSeconds = this.clock - this.mitigationAt;
    this.status = "closed-approved";
    this.closedAt = this.clock;
    this.finalRatePerMin = this.ratePerMinute();
    this.finalRisk = this.risk;

    const peak = Math.round(this.peakRatePerMin);
    const final = Math.round(this.finalRatePerMin);

    this.outcome = `Screening held. Ring rate fell from ${peak}/min to ${final}/min; the 7 s risk window cleared ${clearSeconds.toFixed(1)} s after approval. ${this.challenged} unknown attempts met the challenge.`;

    this.log(
      "SCRIBE",
      `Incident ${INCIDENT_ID} closed at T+${formatLiveClock(this.clock)}. ${this.challenged} unknown calls challenged; screening TTL ${LIVE_SCREENING_TTL_SEC} s.`,
    );
    this.log(
      "SCRIBE",
      `Detection took ${this.detectionSeconds?.toFixed(1) ?? "?"} s from burst onset; the window cleared ${clearSeconds.toFixed(1)} s after approval.`,
    );
  }

  private buildSnapshot(): LiveSnapshot {
    const bins = Array<number>(LIVE_BIN_COUNT).fill(0);
    const attackCounts = Array<number>(LIVE_BIN_COUNT).fill(0);

    for (const event of this.ringEvents) {
      const age = this.clock - event.at;
      if (age < 0 || age >= LIVE_BIN_COUNT * LIVE_BIN_SECONDS) continue;
      const index = LIVE_BIN_COUNT - 1 - Math.floor(age / LIVE_BIN_SECONDS);
      if (index < 0 || index >= LIVE_BIN_COUNT) continue;
      bins[index] += 1;
      if (event.kind === "attack") attackCounts[index] += 1;
    }

    const binTones = bins.map((total, index) =>
      attackCounts[index] > 0 && attackCounts[index] * 2 > total ? "signal" : "calm",
    ) as LiveTone[];

    let markerIndex: number | null = null;
    if (this.gateAt !== null) {
      const age = this.clock - this.gateAt;
      const index = LIVE_BIN_COUNT - 1 - Math.floor(Math.max(0, age) / LIVE_BIN_SECONDS);
      if (age >= 0 && index >= 0 && index < LIVE_BIN_COUNT) markerIndex = index;
    }

    return {
      status: this.status,
      paused: this.paused,
      clock: round2(this.clock),
      risk: round2(this.risk),
      peakRisk: round2(this.peakRisk),
      ringRatePerMin: Math.round(this.ratePerMinute()),
      peakRatePerMin: Math.round(this.peakRatePerMin),
      callsOnLine: this.callsOnLine,
      callerIdsSeen: this.allCallerIds.size,
      challenged: this.challenged,
      evidence: this.evidence,
      trace: [...this.trace],
      bins,
      binTones,
      binSeconds: LIVE_BIN_SECONDS,
      binCount: LIVE_BIN_COUNT,
      baselinePerBin: LIVE_BASELINE_PER_BIN,
      gateAt: this.gateAt === null ? null : round2(this.gateAt),
      mitigationAt: this.mitigationAt === null ? null : round2(this.mitigationAt),
      detectionSeconds:
        this.detectionSeconds === null ? null : Math.round(this.detectionSeconds * 10) / 10,
      closedAt: this.closedAt === null ? null : round2(this.closedAt),
      decision: this.decision,
      outcome: this.outcome,
      finalRingRatePerMin:
        this.finalRatePerMin === null ? null : Math.round(this.finalRatePerMin),
      finalRisk: this.finalRisk === null ? null : round2(this.finalRisk),
      incidentId: this.gateAt === null ? null : INCIDENT_ID,
      markerIndex,
      screeningTtlSeconds: LIVE_SCREENING_TTL_SEC,
      recentCalls: [...this.ringEvents]
        .sort((a, b) => b.at - a.at)
        .slice(0, 12)
        .map((event): RecentCall => ({
          at: round2(event.at),
          caller: `+1••••••${String(event.callerId).slice(-2).padStart(2, "0")}`,
          durationSec: Math.round(event.durationSec),
          status: "simulated",
          handling: "rang",
          known: event.kind === "known",
          verified: false,
        })),
    };
  }
}
