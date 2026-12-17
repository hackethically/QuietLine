import { useEffect, useRef } from "react";
import {
  ArrowRight,
  Ban,
  Check,
  Download,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { CallChart } from "@/components/CallChart";
import { SectionLabel } from "@/components/ui";
import {
  SCENARIOS,
  durationMinutesOf,
  riskBand,
  riskOf,
  totalCallsOf,
  type PlanTone,
} from "@/data/scenarios";
import { useDrill, type DrillPhase } from "@/hooks/useDrill";
import { downloadText } from "@/lib/browser";
import { buildIncidentRecord } from "@/lib/report";
import { AGENT_CHIP_STYLES } from "@/lib/traceStyles";
import { cn } from "@/utils/cn";

const PHASE_META: Record<
  DrillPhase,
  { label: string; busy: boolean; dot: string }
> = {
  listening: { label: "Listening", busy: true, dot: "bg-signal" },
  correlating: { label: "Correlating", busy: true, dot: "bg-lime" },
  planning: { label: "Drafting plan", busy: true, dot: "bg-lime" },
  awaiting: { label: "Human decision required", busy: false, dot: "bg-lime" },
  executing: { label: "Dispatching approved scope", busy: true, dot: "bg-signal" },
  done: { label: "Closed · action taken", busy: false, dot: "bg-lime" },
  declined: { label: "Closed · monitoring only", busy: false, dot: "bg-mist" },
};

const PLAN_TONE: Record<PlanTone, string> = {
  primary: "border-signal/45 bg-signal/[0.07]",
  included: "border-paper/10 bg-paper/[0.02]",
  deferred: "border-paper/10 bg-transparent",
};

const PLAN_LABEL: Record<PlanTone, string> = {
  primary: "border-signal/40 text-signal",
  included: "border-lime/25 text-lime/90",
  deferred: "border-paper/15 text-paper/56",
};

const RUN_COPY: Partial<Record<DrillPhase, { step: string; line: string }>> = {
  listening: { step: "01 · Listening", line: "Reading the shape of the flood." },
  correlating: { step: "02 · Correlating", line: "Connecting identities and reports." },
  planning: { step: "03 · Planning", line: "Drafting the smallest defensible plan." },
};

export default function Drill() {
  const drill = useDrill();
  const {
    scenario,
    phase,
    decision,
    visibleTrace,
    chartVisibleBins,
    visibleRisk,
    visiblePlan,
    canSkip,
    isDispatching,
  } = drill;

  const traceRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const element = traceRef.current;
    if (!element) return;
    const wantsReduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollTo({
      top: element.scrollHeight,
      behavior: wantsReduced ? "auto" : "smooth",
    });
  }, [visibleTrace.length, phase, scenario.id]);

  const risk = riskOf(scenario);
  const band = riskBand(risk);
  const totalCalls = totalCallsOf(scenario);
  const minutes = Math.round(durationMinutesOf(scenario));
  const totalBins = scenario.values.length;
  const shownBins = Math.min(chartVisibleBins, totalBins);
  const fraction = totalBins > 0 ? shownBins / totalBins : 1;
  const streaming = phase === "listening";
  const liveCalls = scenario.values.slice(0, shownBins).reduce((sum, value) => sum + value, 0);
  const liveCallerIds = streaming
    ? Math.max(1, Math.round(scenario.callerIds * fraction))
    : scenario.callerIds;
  const liveShortShare = streaming
    ? Math.round(scenario.shortShare * Math.max(0.15, fraction))
    : scenario.shortShare;

  const marked = phase !== "listening";
  const screening = phase === "executing" || phase === "done";
  const phaseMeta = PHASE_META[phase];
  const runCopy = RUN_COPY[phase];

  const chartLabel = `Synthetic call volume for ${scenario.name}: ${totalCalls} calls over ${minutes} minutes, peaking at ${Math.max(...scenario.values)} calls per ${scenario.bucketSeconds} seconds. ${
    marked
      ? `Risk crossed the alert threshold around minute ${scenario.detectMin}.`
      : "The signal is still streaming in."
  }${screening ? " A scoped screening action is active in this simulation." : ""}`;

  const stats = [
    { label: "Calls so far", value: liveCalls },
    { label: "Caller IDs", value: liveCallerIds },
    { label: "Under 6 s", value: `${liveShortShare}%` },
  ];

  const handleDownload = () => {
    const filename = `quietline-${scenario.code.toLowerCase()}-decision-record.md`;
    downloadText(filename, buildIncidentRecord(scenario, decision, phase));
  };

  return (
    <section
      id="replay"
      aria-labelledby="drill-title"
      className="relative scroll-mt-24 overflow-hidden bg-paper py-20 md:py-28 lg:py-32"
    >
      <div className="shell relative">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-8">
          <div className="lg:col-span-7">
            <SectionLabel index="04">Incident replay</SectionLabel>
            <h2
              id="drill-title"
              className="mt-6 font-serif text-[clamp(2.6rem,5vw,4.35rem)] leading-[0.96] tracking-[-0.025em] text-ink"
            >
              Replay the incident, <em className="italic text-flame">frame by frame</em>
              <span className="text-ember">.</span>
            </h2>
          </div>
          <p className="max-w-[48ch] text-[15px] leading-[1.8] text-ink/65 lg:col-span-5 lg:justify-self-end">
            The live console above runs on the clock. This is its deterministic cut: pick one of
            three synthetic campaigns, study how each agent reasons, and see the plan waiting at the
            approval gate. Approve, decline, or replay the whole hand-off.
          </p>
        </div>

        <div className="mt-10 rounded-[30px] border border-paper/12 bg-[#0A1310] p-2 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.8)] sm:p-3">
          <div className="rounded-[24px] border border-paper/[0.08] bg-deep/80 p-4 sm:p-5 lg:p-6">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex items-center gap-3 px-0.5">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-signal opacity-50 motion-safe:animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-signal" />
                </span>
                <span className="eyebrow text-paper/56">Replay console</span>
                <span className="hidden font-mono text-[10px] text-paper/56 md:inline">
                  / synthetic telemetry only
                </span>
              </div>

              <div
                role="group"
                aria-label="Synthetic campaign scenarios"
                className="flex flex-wrap gap-1.5"
              >
                {SCENARIOS.map((option) => {
                  const isActive = option.id === scenario.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={isActive}
                      title={`${option.kicker}: ${option.name}`}
                      onClick={() => drill.selectScenario(option.id)}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-full border px-3 py-2 text-left transition-colors duration-200",
                        isActive
                          ? "border-paper bg-paper text-ink"
                          : "border-paper/15 text-paper/60 hover:border-paper/35 hover:text-paper",
                      )}
                    >
                      <span
                        className={cn(
                          "font-mono text-[9.5px] uppercase tracking-[0.14em]",
                          isActive ? "text-ink/63" : "text-paper/56",
                        )}
                      >
                        {option.letter}
                      </span>
                      <span className="text-[12.5px] font-semibold">{option.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
              <div className="flex min-w-0 flex-col">
                <div className="rounded-2xl border border-paper/10 bg-paper/[0.03] p-4 sm:p-5">
                  <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
                    <div>
                      <p className="eyebrow text-signal/90">Signal live</p>
                      <h3 className="mt-1.5 font-serif text-[1.95rem] leading-none tracking-[-0.015em] text-paper">
                        Incoming calls
                      </h3>
                    </div>
                    <dl className="flex flex-wrap items-start gap-x-6 gap-y-3 sm:gap-x-8">
                      {stats.map((stat) => (
                        <div key={stat.label}>
                          <dt className="font-mono text-[9px] uppercase leading-relaxed tracking-[0.14em] text-paper/56">
                            {stat.label}
                          </dt>
                          <dd className="tnum mt-1.5 font-serif text-[1.8rem] leading-none text-paper">
                            {stat.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  <div className="mt-4">
                    <CallChart
                      values={scenario.values}
                      bucketSeconds={scenario.bucketSeconds}
                      baselinePerBucket={scenario.baselinePerBucket}
                      visibleCount={chartVisibleBins}
                      markerMin={scenario.detectMin}
                      showMarker={marked}
                      screening={screening}
                      ariaLabel={chartLabel}
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.12em] text-paper/56">
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-signal" />
                      Synthetic calls
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden="true" className="w-4 border-t border-dashed border-paper/35" />
                      Expected
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden="true" className="w-4 border-t border-dashed border-lime/80" />
                      Alert threshold
                    </span>
                    <span className="ml-auto hidden text-paper/56 sm:inline">
                      1 bin = {scenario.bucketSeconds} s
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-1 flex-col overflow-hidden rounded-2xl border border-paper/10 bg-[#070E0C]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper/10 px-4 py-3 sm:px-5">
                    <span className="eyebrow text-paper/56">Agent trace</span>
                    <span
                      role="status"
                      aria-live="polite"
                      className="inline-flex items-center gap-2 rounded-full border border-paper/10 bg-paper/[0.03] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-paper/60"
                    >
                      {phaseMeta.busy ? (
                        <LoaderCircle
                          className="h-3 w-3 motion-safe:animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className={cn("h-1.5 w-1.5 rounded-full", phaseMeta.dot)}
                        />
                      )}
                      {phaseMeta.label}
                    </span>
                  </div>

                  <div
                    ref={traceRef}
                    role="log"
                    aria-label="Synthetic agent trace"
                    tabIndex={0}
                    className="trace-scroll h-[264px] overflow-y-auto px-4 py-4 sm:h-[300px] sm:px-5 lg:h-auto lg:min-h-[300px] lg:flex-1"
                  >
                    <ol className="space-y-3.5">
                      {visibleTrace.map((entry, index) => (
                        <li
                          key={`${entry.time}-${entry.agent}-${index}`}
                          className="flex flex-col gap-1 sm:flex-row sm:gap-3"
                        >
                          <div className="flex shrink-0 items-center gap-2 sm:w-[142px] sm:items-start">
                            <span className="w-[52px] shrink-0 font-mono text-[9.5px] leading-5 text-paper/56">
                              {entry.time}
                            </span>
                            <span
                              className={cn(
                                "inline-flex rounded border px-1.5 py-0.5 font-mono text-[8.5px] font-medium leading-[1.35] tracking-[0.1em]",
                                AGENT_CHIP_STYLES[entry.agent],
                              )}
                            >
                              {entry.agent}
                            </span>
                          </div>
                          <p className="text-[12px] leading-[1.65] text-paper/75 sm:pt-0.5">
                            {entry.text}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>

              <aside
                aria-label={`Incident file for ${scenario.name}`}
                className="flex min-w-0 flex-col rounded-2xl border border-paper/10 bg-paper/[0.035] p-5 sm:p-6"
              >
                <div className="flex items-start justify-between gap-4 border-b border-paper/10 pb-4">
                  <div>
                    <p className="eyebrow text-paper/56">Incident file</p>
                    <p className="mt-1 font-mono text-[10px] tracking-[0.08em] text-paper/56">
                      {scenario.code}
                    </p>
                  </div>
                  <span className="rounded-full border border-paper/15 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-paper/56">
                    Synthetic
                  </span>
                </div>

                <h3 className="mt-5 font-serif text-[2rem] leading-[0.98] tracking-[-0.015em] text-paper">
                  {scenario.name}
                </h3>
                <p className="mt-2 text-[12.5px] leading-relaxed text-paper/56">
                  {scenario.summary}
                </p>

                {visibleRisk ? (
                  <div className="anim-enter mt-5">
                    <div className="flex items-end justify-between gap-4">
                      <div>
                        <p className="eyebrow text-paper/56">Campaign risk</p>
                        <p className="mt-1 font-serif text-[3.3rem] leading-[0.85] text-paper">
                          {risk.toFixed(2)}
                          <span className="ml-2 font-sans text-[10px] font-medium tracking-normal text-paper/56">
                            / 1.00
                          </span>
                        </p>
                      </div>
                      <span
                        className={cn(
                          "rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em]",
                          risk >= 0.8
                            ? "border-signal/40 bg-signal/10 text-signal"
                            : "border-lime/30 bg-lime/[0.06] text-lime",
                        )}
                      >
                        {band} risk
                      </span>
                    </div>

                    <div className="relative mt-4 h-1.5 rounded-full bg-paper/10">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-signal motion-safe:transition-[width] motion-safe:duration-700"
                        style={{ width: `${risk * 100}%` }}
                      />
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 w-px bg-deep"
                        style={{ left: "50%" }}
                      />
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 w-px bg-deep"
                        style={{ left: "80%" }}
                      />
                    </div>
                    <div className="mt-2 flex justify-between font-mono text-[9px] uppercase tracking-[0.12em] text-paper/56">
                      <span>Watch</span>
                      <span>Challenge</span>
                      <span>Contain</span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 flex items-center gap-2 rounded-xl border border-dashed border-paper/15 p-4 font-mono text-[10.5px] leading-relaxed text-paper/56">
                    <LoaderCircle
                      className="h-3.5 w-3.5 shrink-0 motion-safe:animate-spin"
                      aria-hidden="true"
                    />
                    Correlating identities, timing and reports…
                  </div>
                )}

                {visibleRisk ? (
                  <div className="anim-enter mt-6">
                    <p className="eyebrow text-paper/56">What the evidence says</p>
                    <ul className="mt-2.5 border-t border-paper/10">
                      {scenario.evidence.map((item) => (
                        <li
                          key={item.label}
                          className="flex gap-3 border-b border-paper/10 py-2.5 last:border-b-0"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-[12.5px] font-semibold leading-snug text-paper/90">
                                {item.label}
                              </span>
                              <span className="shrink-0 font-mono text-[10px] text-signal">
                                +{item.points}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11.5px] leading-snug text-paper/56">
                              {item.detail}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {visiblePlan ? (
                  <div className="anim-enter mt-6">
                    <p className="eyebrow text-paper/56">Smallest useful response</p>
                    <div className="mt-3 space-y-2.5">
                      {scenario.plan.map((step) => (
                        <div
                          key={step.title}
                          className={cn("rounded-xl border p-3.5", PLAN_TONE[step.tone])}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-[13px] font-semibold leading-snug text-paper/90">
                              {step.title}
                            </h4>
                            <span
                              className={cn(
                                "rounded-full border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.12em]",
                                PLAN_LABEL[step.tone],
                              )}
                            >
                              {step.label}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[11.5px] leading-[1.65] text-paper/56">
                            {step.detail}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 flex items-start gap-2.5">
                      <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0 text-signal" aria-hidden="true" />
                      <p className="text-[11.5px] leading-relaxed text-paper/56">
                        <span className="font-medium text-paper/75">Refused by policy: </span>
                        {scenario.refused}
                      </p>
                    </div>

                    <figure className="mt-5 border-l border-paper/15 pl-4">
                      <blockquote className="font-serif text-[1.2rem] italic leading-snug text-paper/75">
                        &ldquo;{scenario.humanNote}&rdquo;
                      </blockquote>
                      <figcaption className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-paper/56">
                        Operator note
                      </figcaption>
                    </figure>
                  </div>
                ) : null}

                <div className="mt-6 border-t border-paper/10 pt-5">
                  {phase === "awaiting" ? (
                    <div className="anim-enter">
                      <p className="eyebrow text-lime">Your call</p>
                      <p className="mt-2 font-serif text-[1.6rem] leading-[1.05] text-paper">
                        Nothing moves without a signature.
                      </p>
                      <div className="mt-4 flex flex-col gap-2">
                        <button type="button" className="btn btn-lime w-full" onClick={drill.approve}>
                          <Check className="h-4 w-4" aria-hidden="true" />
                          Approve plan
                        </button>
                        <button
                          type="button"
                          className="btn btn-quiet-dark w-full"
                          onClick={drill.decline}
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                          Decline · keep monitoring
                        </button>
                      </div>
                      <p className="mt-3 text-[11px] leading-relaxed text-paper/56">
                        Timeout means keep monitoring. This is a simulation; no real calls are
                        placed, screened or reported.
                      </p>
                      <button
                        type="button"
                        onClick={drill.replay}
                        className="mt-4 inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-paper/56 underline decoration-paper/25 underline-offset-4 transition-colors hover:text-paper"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Watch from the start
                      </button>
                    </div>
                  ) : null}

                  {runCopy && canSkip ? (
                    <div className="anim-enter rounded-xl border border-paper/10 bg-paper/[0.03] p-4">
                      <p className="eyebrow text-lime">{runCopy.step}</p>
                      <p className="mt-2 flex items-start gap-2.5 font-serif text-[1.5rem] leading-tight text-paper">
                        <LoaderCircle
                          className="mt-1 h-4 w-4 shrink-0 text-lime motion-safe:animate-spin"
                          aria-hidden="true"
                        />
                        {runCopy.line}
                      </p>
                      <p className="mt-3 text-[11.5px] leading-relaxed text-paper/56">
                        Nothing changes on the line while you watch. Approval unlocks once the plan
                        exists.
                      </p>
                      <button
                        type="button"
                        className="btn btn-quiet-dark btn-sm mt-4"
                        onClick={drill.skipToGate}
                      >
                        Skip to the gate
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}

                  {isDispatching ? (
                    <div className="anim-enter rounded-xl border border-paper/10 bg-paper/[0.03] p-4">
                      <p className="eyebrow text-lime">Dispatching</p>
                      <p className="mt-2 flex items-start gap-2.5 font-serif text-[1.5rem] leading-tight text-paper">
                        <LoaderCircle
                          className="mt-1 h-4 w-4 shrink-0 text-lime motion-safe:animate-spin"
                          aria-hidden="true"
                        />
                        Applying the approved scope.
                      </p>
                      <p className="mt-3 text-[11.5px] leading-relaxed text-paper/56">
                        Only the signed scope moves. The rule auto-expires and the record is sealed.
                      </p>
                    </div>
                  ) : null}

                  {phase === "done" ? (
                    <div className="anim-enter">
                      <div className="rounded-xl border border-lime/25 bg-lime/[0.06] p-4">
                        <p className="eyebrow text-lime">Closed · action taken</p>
                        <p className="mt-2 flex items-start gap-2.5 font-serif text-[1.45rem] leading-tight text-paper">
                          <ShieldCheck
                            className="mt-0.5 h-5 w-5 shrink-0 text-lime"
                            aria-hidden="true"
                          />
                          <span>{scenario.outcome}</span>
                        </p>
                        <p className="mt-3 text-[11.5px] leading-relaxed text-paper/56">
                          Human decision recorded at the gate. Every action is scoped to the plan,
                          expires automatically and leaves an audit entry.
                        </p>
                      </div>
                      <div className="mt-4 flex flex-col gap-2.5">
                        <button
                          type="button"
                          className="btn btn-lime w-full"
                          onClick={handleDownload}
                        >
                          <Download className="h-4 w-4" aria-hidden="true" />
                          Download decision record
                        </button>
                        <button
                          type="button"
                          onClick={drill.replay}
                          className="inline-flex items-center justify-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-paper/56 underline decoration-paper/25 underline-offset-4 transition-colors hover:text-paper"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Replay this drill
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {phase === "declined" ? (
                    <div className="anim-enter">
                      <div className="rounded-xl border border-paper/15 bg-paper/[0.03] p-4">
                        <p className="eyebrow text-paper/56">Closed · monitoring only</p>
                        <p className="mt-2 flex items-start gap-2.5 font-serif text-[1.45rem] leading-tight text-paper">
                          <X className="mt-1 h-4 w-4 shrink-0 text-paper/56" aria-hidden="true" />
                          <span>{scenario.declinedOutcome}</span>
                        </p>
                        <p className="mt-3 text-[11.5px] leading-relaxed text-paper/56">
                          The operator declined. No screening, allowlist or carrier action was
                          applied. The decision itself is part of the record.
                        </p>
                      </div>
                      <div className="mt-4 flex flex-col gap-2.5">
                        <button
                          type="button"
                          className="btn btn-quiet-dark w-full"
                          onClick={handleDownload}
                        >
                          <Download className="h-4 w-4" aria-hidden="true" />
                          Download decision record
                        </button>
                        <button
                          type="button"
                          onClick={drill.replay}
                          className="inline-flex items-center justify-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-paper/56 underline decoration-paper/25 underline-offset-4 transition-colors hover:text-paper"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Replay this drill
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </aside>
            </div>
          </div>
        </div>

        <p className="mt-5 font-mono text-[10px] uppercase leading-relaxed tracking-[0.14em] text-ink/63">
          Deterministic replay · synthetic data only · approval is always required before an action.
        </p>
      </div>
    </section>
  );
}
