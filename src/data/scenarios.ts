export type ScenarioId = "flood" | "drip" | "spoof";

export type AgentName =
  | "LISTENER"
  | "DETECTIVE"
  | "STRATEGIST"
  | "GATE"
  | "HUMAN"
  | "DISPATCHER"
  | "SCRIBE";

export type TraceStage =
  | "listening"
  | "correlating"
  | "planning"
  | "gate"
  | "executing"
  | "closing";

export type PlanTone = "primary" | "included" | "deferred";

export type HumanDecision = "approved" | "declined" | null;

export interface TraceLine {
  time: string;
  agent: AgentName;
  text: string;
  stage: TraceStage;
}

export interface EvidenceItem {
  label: string;
  detail: string;
  points: number;
}

export interface PlanStep {
  tone: PlanTone;
  label: string;
  title: string;
  detail: string;
}

export interface Scenario {
  id: ScenarioId;
  letter: string;
  name: string;
  kicker: string;
  code: string;
  summary: string;
  bucketSeconds: number;
  values: number[];
  baselinePerBucket: number;
  detectMin: number;
  callerIds: number;
  shortShare: number;
  evidence: EvidenceItem[];
  plan: PlanStep[];
  refused: string;
  humanNote: string;
  outcome: string;
  declinedOutcome: string;
  trace: TraceLine[];
  approveTrace: TraceLine[];
  declineTrace: TraceLine[];
}

const line = (
  stage: TraceStage,
  time: string,
  agent: AgentName,
  text: string,
): TraceLine => ({ time, agent, text, stage });

const FLOOD: Scenario = {
  id: "flood",
  letter: "A",
  name: "Weekend flood",
  kicker: "Burst harassment",
  code: "QL-0418",
  summary:
    "One personal line is hit 214 times in eight minutes. The caller ID changes almost every time, and a courier is due.",
  bucketSeconds: 30,
  values: [2, 3, 4, 6, 9, 13, 17, 21, 22, 21, 19, 17, 16, 15, 14, 15],
  baselinePerBucket: 2.5,
  detectMin: 4,
  callerIds: 37,
  shortShare: 94,
  evidence: [
    { label: "Burst", detail: "214 calls in 8 min, roughly 7× expected", points: 32 },
    { label: "Dispersion", detail: "37 caller IDs, 34 used only once", points: 28 },
    { label: "Low engagement", detail: "94% of calls end under 6 s", points: 22 },
    { label: "Corroboration", detail: "6 abuse reports about the same masked line", points: 11 },
  ],
  plan: [
    {
      tone: "primary",
      label: "Recommended",
      title: "Challenge first-time callers",
      detail:
        "At the network edge, ask unrecognized callers to tap a callback prompt before the call rings. Emergency lines and expected callers bypass.",
    },
    {
      tone: "included",
      label: "Included",
      title: "Preserve and report",
      detail:
        "Seal 30 minutes of metadata and open a carrier abuse case. No call content is recorded.",
    },
    {
      tone: "deferred",
      label: "Auto-expire",
      title: "Re-check in 15 minutes",
      detail: "Screening lifts automatically unless a human extends it.",
    },
  ],
  refused: "Blanket block by caller ID. Two expected callers use the same prefixes.",
  humanNote: "The Sunday courier's delivery call still rings through. That is the point.",
  outcome: "Screening is live for 15 minutes. Expected callers keep their lane.",
  declinedOutcome:
    "No action was taken. Monitoring continues and the next window re-scores the line.",
  trace: [
    line("listening", "T+00:00", "LISTENER", "Watching line +1 (masked). Expected 5 calls/min. No audio retained."),
    line("listening", "T+00:12", "LISTENER", "Window 00:00–00:30: 2 calls, 2 caller IDs. Within baseline."),
    line("listening", "T+00:58", "LISTENER", "Window 03:30–04:00: 21 calls, 15 new caller IDs. About 8× baseline."),
    line("correlating", "T+03:30", "DETECTIVE", "Burst confirmed: 75 calls by 04:00 against roughly 20 expected."),
    line("correlating", "T+03:42", "DETECTIVE", "Caller-ID graph: 37 IDs, 34 used once, no prior relationship to the line."),
    line("correlating", "T+03:50", "DETECTIVE", "Short-call share 94% (under 6 s). Six abuse reports corroborate the pattern."),
    line("correlating", "T+04:00", "DETECTIVE", "Risk 0.93, high. Top signals sealed into the evidence bundle."),
    line("planning", "T+04:05", "STRATEGIST", "Retrieved playbook section 4.2 (burst harassment) and carrier abuse policy."),
    line("planning", "T+04:10", "STRATEGIST", "Refused: a blanket caller-ID block would drop two expected callers who share prefixes."),
    line("planning", "T+04:16", "STRATEGIST", "Refused: disabling an upstream range is overbroad and would affect 1,400+ unrelated subscribers."),
    line("planning", "T+04:24", "STRATEGIST", "Drafted a 3-step plan, least intervention first. No execution rights."),
    line("gate", "T+05:00", "GATE", "Plan fits policy. Human approval is required before any external action."),
    line("gate", "T+05:00", "GATE", "Awaiting operator decision. Timeout means keep monitoring."),
  ],
  approveTrace: [
    line("executing", "T+05:40", "HUMAN", "Approved. Scope: edge challenge and an evidence report. TTL 15 min."),
    line("executing", "T+06:00", "DISPATCHER", "Carrier abuse desk acknowledged. Rule is scoped to one masked line."),
    line("executing", "T+06:08", "DISPATCHER", "Challenge applied to first-time caller IDs. Expected callers are exempt."),
    line("executing", "T+06:20", "DISPATCHER", "Evidence hash 9f3a…c21b written to the audit log."),
    line("closing", "T+06:24", "SCRIBE", "Incident QL-0418 sealed. Review in 15 minutes."),
  ],
  declineTrace: [
    line("executing", "T+05:35", "HUMAN", "Declined. No containment in this window."),
    line("executing", "T+05:36", "DISPATCHER", "No external action taken. Rule set unchanged."),
    line("executing", "T+05:44", "SCRIBE", "Operator override QL-0418-O recorded. Monitoring continues."),
  ],
};

const DRIP: Scenario = {
  id: "drip",
  letter: "B",
  name: "Slow drip",
  kicker: "Low-and-slow",
  code: "QL-0422",
  summary:
    "A patient campaign stays under the volume alarm for sixteen minutes. Nothing looks urgent, and that is the trick.",
  bucketSeconds: 60,
  values: [4, 5, 6, 5, 7, 6, 8, 7, 9, 8, 10, 9, 11, 10, 9, 8],
  baselinePerBucket: 3,
  detectMin: 12,
  callerIds: 19,
  shortShare: 71,
  evidence: [
    { label: "Persistent probing", detail: "122 calls across 16 min, above the expected 48", points: 24 },
    { label: "Identity rotation", detail: "19 caller IDs, 17 appear only once", points: 22 },
    { label: "Low engagement", detail: "71% of calls end under 6 s", points: 12 },
    { label: "Corroboration", detail: "2 missed-delivery complaints on the masked line", points: 5 },
  ],
  plan: [
    {
      tone: "primary",
      label: "Recommended",
      title: "Extend the watch",
      detail:
        "Widen the observation window by 30 minutes and put a silent callback prompt in front of first-seen caller IDs. Known callers are untouched.",
    },
    {
      tone: "included",
      label: "Included",
      title: "Silent challenge",
      detail: "A new caller ID must tap a callback prompt once; familiar IDs pass normally.",
    },
    {
      tone: "deferred",
      label: "Auto-expire",
      title: "Re-score every 2 minutes",
      detail:
        "The plan escalates only if volume doubles or identity dispersion grows.",
    },
  ],
  refused: "Volume-only alarm. It would have missed this campaign entirely.",
  humanNote: "A taxi confirmation still rings. Nothing is blocked by default.",
  outcome: "The watch window is extended to 30 minutes. First-seen caller IDs face a silent challenge.",
  declinedOutcome:
    "No containment. Standard monitoring continues and the next window re-scores the pattern.",
  trace: [
    line("listening", "T+00:00", "LISTENER", "Watching line +7 (masked). Expected at most 3 calls/min. Window opens."),
    line("listening", "T+02:00", "LISTENER", "Minutes 00–04 show 4–6 calls/min. Above expected, below the alarm."),
    line("listening", "T+10:00", "LISTENER", "Pattern persistent for 10 minutes. 19 caller IDs so far. Handing off."),
    line("correlating", "T+11:40", "DETECTIVE", "No single-minute spike. Persistence and identity rotation drive the score."),
    line("correlating", "T+11:50", "DETECTIVE", "Caller-ID graph: 19 IDs, 17 appear once, none in the contact history."),
    line("correlating", "T+12:00", "DETECTIVE", "Risk 0.63, medium. A volume-only rule would score this 0.18."),
    line("planning", "T+12:05", "STRATEGIST", "Playbook section 4.5 (low-and-slow): extend the watch, add a silent challenge."),
    line("planning", "T+12:10", "STRATEGIST", "Refused: the volume threshold alarm would have missed the campaign entirely."),
    line("planning", "T+12:16", "STRATEGIST", "Refused: carrier block request. Evidence is below the abuse-desk threshold."),
    line("planning", "T+12:24", "STRATEGIST", "Drafted a 2-step plan with reversible actions only. No execution rights."),
    line("gate", "T+13:00", "GATE", "Reversible and in policy. Human approval is required before any external action."),
    line("gate", "T+13:00", "GATE", "Awaiting operator decision. Timeout means keep monitoring."),
  ],
  approveTrace: [
    line("executing", "T+13:40", "HUMAN", "Approved. Scope: extend the watch 30 min and add a silent challenge."),
    line("executing", "T+13:50", "DISPATCHER", "Watch window extended. Re-score every 2 minutes."),
    line("executing", "T+14:00", "DISPATCHER", "Silent challenge armed for a first-seen caller ID. Allowlist untouched."),
    line("executing", "T+14:10", "DISPATCHER", "Evidence bundle sealed. Hash 4b7e…91ad."),
    line("closing", "T+14:20", "SCRIBE", "Incident QL-0422 logged. Reversible and auto-expires in 30 minutes."),
  ],
  declineTrace: [
    line("executing", "T+13:35", "HUMAN", "Declined. Priority is avoiding disruption to expected callers."),
    line("executing", "T+13:40", "DISPATCHER", "No routing or challenge changes applied."),
    line("executing", "T+13:50", "SCRIBE", "Operator override QL-0422-O recorded. Standard monitoring continues."),
  ],
};

const SPOOF: Scenario = {
  id: "spoof",
  letter: "C",
  name: "On-call spoof",
  kicker: "Protected roster",
  code: "QL-0431",
  summary:
    "A clinic's on-call line takes 168 calls in six minutes while a covering doctor is expected to ring.",
  bucketSeconds: 30,
  values: [3, 5, 8, 12, 18, 25, 31, 27, 20, 11, 5, 3],
  baselinePerBucket: 2,
  detectMin: 3.5,
  callerIds: 41,
  shortShare: 92,
  evidence: [
    { label: "Burst", detail: "168 calls in 6 min, six times the busiest rota hour", points: 34 },
    { label: "Not on the rota", detail: "41 caller IDs, none matches the six verified numbers", points: 30 },
    { label: "Low engagement", detail: "92% of calls end under 6 s", points: 20 },
    { label: "Staff reports", detail: "3 reports of silence followed by a hang-up", points: 12 },
  ],
  plan: [
    {
      tone: "primary",
      label: "Recommended",
      title: "Verified-caller priority lanes",
      detail:
        "Only the six registered on-call numbers and the emergency roll-over keep ringing. Every other caller gets a one-tap callback prompt.",
    },
    {
      tone: "included",
      label: "Included",
      title: "Trace the spoof",
      detail:
        "Send masked signaling headers and timestamps to the originating carriers' abuse desks. No content leaves the building.",
    },
    {
      tone: "deferred",
      label: "Auto-expire",
      title: "Re-check in 10 minutes",
      detail: "Screening lifts automatically unless someone on the rota extends it.",
    },
  ],
  refused: "Block the upstream carrier range. It could cut off the covering doctor.",
  humanNote: "The covering doctor still gets through. The clinic stays reachable.",
  outcome: "Priority lanes are live for 10 minutes. Unknown callers are on callback verification.",
  declinedOutcome:
    "No routing changes. The rota stays on standard routing while monitoring continues.",
  trace: [
    line("listening", "T+00:00", "LISTENER", "Watching on-call line +9 (masked). Six verified numbers on the rota."),
    line("listening", "T+00:30", "LISTENER", "Window 00:00–00:30: 8 calls, 6 new caller IDs. One verified number rang."),
    line("listening", "T+03:00", "LISTENER", "Peak 31 calls per 30 s, 41 IDs so far. Staff flag three silent calls."),
    line("correlating", "T+03:10", "DETECTIVE", "Burst: 168 calls in 6 min, six times the busiest rota hour."),
    line("correlating", "T+03:20", "DETECTIVE", "Graph: none of the 41 caller IDs matches the six verified on-call numbers."),
    line("correlating", "T+03:30", "DETECTIVE", "Risk 0.96, high. Three staff reports corroborate the pattern."),
    line("planning", "T+03:40", "STRATEGIST", "Retrieved playbook section 4.2 and the clinic on-call policy."),
    line("planning", "T+03:48", "STRATEGIST", "Priority lane sketch: six verified numbers and the emergency roll-over keep ringing."),
    line("planning", "T+03:52", "STRATEGIST", "Refused: blocking the upstream carrier range. The covering doctor calls from it."),
    line("planning", "T+04:00", "STRATEGIST", "Drafted a 3-step plan. Scope is limited to the masked line."),
    line("gate", "T+05:00", "GATE", "Plan fits policy. Human approval is required before any external action."),
    line("gate", "T+05:00", "GATE", "Awaiting operator decision. Timeout means keep monitoring."),
  ],
  approveTrace: [
    line("executing", "T+05:35", "HUMAN", "Approved. Scope: verified-caller lanes and a spoof trace request. TTL 10 min."),
    line("executing", "T+05:50", "DISPATCHER", "Six verified on-call numbers allowlisted. Emergency roll-over untouched."),
    line("executing", "T+06:00", "DISPATCHER", "Unknown callers routed to a one-tap callback prompt."),
    line("executing", "T+06:10", "DISPATCHER", "Masked signaling headers sent to three upstream abuse desks. Case SP-2291."),
    line("closing", "T+06:20", "SCRIBE", "Incident QL-0431 sealed. Review in 10 minutes."),
  ],
  declineTrace: [
    line("executing", "T+05:30", "HUMAN", "Declined. No routing changes this window."),
    line("executing", "T+05:35", "DISPATCHER", "No allowlist or screening rule applied. Rota stays on standard routing."),
    line("executing", "T+05:45", "SCRIBE", "Operator override QL-0431-O recorded. Monitoring continues."),
  ],
};

export const SCENARIOS: Scenario[] = [FLOOD, DRIP, SPOOF];

export function getScenario(id: ScenarioId): Scenario {
  return SCENARIOS.find((scenario) => scenario.id === id) ?? SCENARIOS[0];
}

export function totalCallsOf(scenario: Scenario): number {
  return scenario.values.reduce((total, value) => total + value, 0);
}

export function durationMinutesOf(scenario: Scenario): number {
  return (scenario.values.length * scenario.bucketSeconds) / 60;
}

export function riskOf(scenario: Scenario): number {
  return scenario.evidence.reduce((total, item) => total + item.points, 0) / 100;
}

export type RiskBand = "Low" | "Medium" | "High";

export function riskBand(risk: number): RiskBand {
  if (risk >= 0.8) return "High";
  if (risk >= 0.5) return "Medium";
  return "Low";
}
