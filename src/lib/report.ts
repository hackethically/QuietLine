import {
  durationMinutesOf,
  riskBand,
  riskOf,
  totalCallsOf,
  type HumanDecision,
  type Scenario,
  type TraceLine,
} from "@/data/scenarios";
import {
  LIVE_INCIDENT_PLAN,
  formatLiveClock,
  type LiveSnapshot,
} from "@/lib/liveEngine";

function decisionTrace(scenario: Scenario, decision: HumanDecision): TraceLine[] {
  if (decision === "approved") return scenario.approveTrace;
  if (decision === "declined") return scenario.declineTrace;
  return [];
}

/** A portable, auditable record of one synthetic drill. */
export function buildIncidentRecord(
  scenario: Scenario,
  decision: HumanDecision,
  phase: string,
): string {
  const risk = riskOf(scenario);
  const calls = totalCallsOf(scenario);
  const minutes = Math.round(durationMinutesOf(scenario));
  const decisionLabel =
    decision === "approved"
      ? "Approved at the human gate"
      : decision === "declined"
        ? "Declined at the human gate"
        : "Pending at the human gate";

  const evidenceRows = scenario.evidence
    .map((item) => `| ${item.label} | ${item.detail} | +${item.points} |`)
    .join("\n");

  const planRows = scenario.plan
    .map((step, index) => `${index + 1}. **${step.title}** (${step.label}) — ${step.detail}`)
    .join("\n");

  const timeline = [...scenario.trace, ...decisionTrace(scenario, decision)]
    .map((line) => `[${line.time}] ${line.agent.padEnd(10)} ${line.text}`)
    .join("\n");

  return [
    `# QuietLine — incident decision record`,
    ``,
    `> Simulation only. No real calls were placed, routed, screened or reported.`,
    ``,
    `- **Incident:** ${scenario.code} — ${scenario.name} (${scenario.kicker})`,
    `- **Synthetic pattern:** ${calls} calls in ${minutes} minutes, ${scenario.callerIds} distinct caller IDs`,
    `- **Risk:** ${risk.toFixed(2)} / 1.00 (${riskBand(risk)})`,
    `- **Final state:** ${phase}`,
    `- **Human decision:** ${decisionLabel}`,
    ``,
    `## Evidence bundle`,
    ``,
    `| Signal | Detail | Points |`,
    `| --- | --- | --- |`,
    evidenceRows,
    ``,
    `## Plan drafted by the Strategist (before approval)`,
    ``,
    planRows,
    ``,
    `**Refused by policy:** ${scenario.refused}`,
    ``,
    `**Operator note:** ${scenario.humanNote}`,
    ``,
    `## Outcome`,
    ``,
    decision === "declined" ? scenario.declinedOutcome : scenario.outcome,
    ``,
    `## Agent timeline`,
    ``,
    "```text",
    timeline,
    "```",
    ``,
    `## Scope and limits`,
    ``,
    `- The agents, state transitions and scores on this page are deterministic demo logic. No LLM, live telephony or carrier API is called.`,
    `- Only masked metadata is shown. No call audio, real telephone numbers or scraped call-bombing directories are used.`,
    `- Any containment action in this simulator would require human approval, a fixed scope and a short TTL. The default after a timeout is to keep monitoring.`,
    ``,
    `Generated from the QuietLine browser simulation.`,
    ``,
  ].join("\n");
}

const LIVE_STATUS_LABEL: Record<LiveSnapshot["status"], string> = {
  idle: "Idle",
  streaming: "Streaming",
  awaiting: "Awaiting human decision",
  mitigating: "Screening in force",
  "closed-approved": "Closed — action taken",
  "closed-declined": "Closed — monitoring only",
};

/** A portable record of one real-time synthetic session. */
export function buildLiveRecord(snapshot: LiveSnapshot): string {
  const decisionLabel =
    snapshot.decision === "approved"
      ? "Approved at the human gate"
      : snapshot.decision === "declined"
        ? "Declined at the human gate"
        : "No decision recorded";

  const evidenceRows =
    snapshot.evidence.length > 0
      ? snapshot.evidence
          .map((item) => `| ${item.label} | ${item.detail} | +${item.points} |`)
          .join("\n")
      : "| No signals above threshold | — | 0 |";

  const planRows = LIVE_INCIDENT_PLAN.map(
    (step, index) => `${index + 1}. **${step.title}** (${step.label}) — ${step.detail}`,
  ).join("\n");

  const timeline = snapshot.trace
    .map(
      (line) =>
        `[T+${formatLiveClock(line.at)}] ${line.agent.padEnd(10)} ${line.text}`,
    )
    .join("\n");

  const detection =
    snapshot.detectionSeconds === null ? "—" : `${snapshot.detectionSeconds.toFixed(1)} s after burst onset`;
  const cleared =
    snapshot.closedAt !== null && snapshot.mitigationAt !== null
      ? `${(snapshot.closedAt - snapshot.mitigationAt).toFixed(1)} s after approval`
      : "—";

  return [
    `# QuietLine — live incident record`,
    ``,
    snapshot.source === "backend"
      ? `> QuietLine backend over SSE. ${snapshot.provider === "twilio" ? "Telemetry is metadata from Twilio Voice webhooks (caller number, time, duration, status)." : "Telemetry is synthetic and generated server-side for the demo."} No audio is requested or stored. Screening can only be armed after a human decision.`
      : `> Simulation only. Telemetry is generated in the browser at a 1× clock; no real calls were placed, routed, screened or reported.`,
    ``,
    `- **Incident:** ${snapshot.incidentId ?? "unassigned"}`,
    snapshot.source === "backend"
      ? `- **Source:** QuietLine backend risk engine over SSE (${snapshot.provider === "twilio" ? "Twilio Voice webhooks" : "server-side demo generator"}), metadata only`
      : `- **Source:** synthetic browser-side stream, 250 ms tick`,
    `- **Final state:** ${LIVE_STATUS_LABEL[snapshot.status]} at T+${formatLiveClock(snapshot.clock)}`,
    `- **Human decision:** ${decisionLabel}`,
    `- **Detection:** ${detection}`,
    `- **Screening window cleared:** ${cleared}`,
    `- **Risk at export:** ${snapshot.risk.toFixed(2)} / 1.00 (peak ${snapshot.peakRisk.toFixed(2)})`,
    `- **Ring rate:** peak ${snapshot.peakRatePerMin}/min, final ${snapshot.finalRingRatePerMin ?? "—"}/min`,
    `- **Unknown attempts challenged:** ${snapshot.challenged}`,
    `- **Screening TTL:** ${snapshot.screeningTtlSeconds} s`,
    ``,
    `## Evidence bundle at export`,
    ``,
    `| Signal | Detail | Points |`,
    `| --- | --- | --- |`,
    evidenceRows,
    ``,
    `## Plan drafted by the Strategist (before approval)`,
    ``,
    planRows,
    ``,
    `**Refused by policy:** a blanket caller-ID block; two expected callers share those prefixes.`,
    ``,
    `## Outcome`,
    ``,
    snapshot.outcome ?? "No outcome recorded yet. The stream was still running when this record was exported.",
    ``,
    ...(snapshot.recentCalls.length > 0
      ? [
          `## Recent call metadata (masked, newest first)`,
          ``,
          `| Time | Caller (masked) | Duration | Handling |`,
          `| --- | --- | --- | --- |`,
          ...snapshot.recentCalls.map(
            (call) =>
              `| T+${formatLiveClock(call.at)} | ${call.caller} | ${
                call.durationSec === null ? "—" : `${call.durationSec} s`
              } | ${call.handling}${call.known ? " · known" : ""}${call.verified ? " · press-1 verified" : ""} |`,
          ),
          ``,
        ]
      : []),
    `## Agent timeline`,
    ``,
    "```text",
    timeline || "(no events recorded)",
    "```",
    ``,
    `## Scope and limits`,
    ``,
    snapshot.source === "backend"
      ? `- The risk engine, timings and incident state are computed by the QuietLine backend. ${snapshot.provider === "twilio" ? "Telemetry is metadata only: caller number, time, duration and status from Twilio Voice webhooks. Call audio is never requested, received or stored." : "Telemetry is synthetic and generated server-side for the demo."} No LLM is called.`
      : `- The event loop, risk scores, agent hand-offs and timings come from deterministic, typed demo logic inside the browser. No LLM, carrier API or remote telemetry backend is called.`,
    snapshot.source === "backend"
      ? `- Caller IDs are stored in server memory only, masked in this record and pruned after the retention window. No call audio, real recordings or scraped call-bombing directories are used.`
      : `- Only masked metadata is modeled. No call audio, real telephone numbers or scraped call-bombing directories are used.`,
    `- The human gate is mandatory: a plan may be proposed automatically, but nothing external is executed without an operator decision, a fixed scope and a short TTL.`,
    snapshot.source === "backend"
      ? `- Timings are measured from the backend's receipt of webhook metadata (or demo generation) to the gate and closure. They are not a claim of carrier-grade latency or field detection performance.`
      : `- Latency figures are measured from the browser event loop, not from carrier signaling; they are not a claim of field performance.`,
    ``,
    `Generated from the QuietLine live console.`,
    ``,
  ].join("\n");
}
