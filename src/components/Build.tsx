import { ArrowRight, Ban, Check, ShieldCheck } from "lucide-react";
import { SectionLabel } from "@/components/ui";
import { cn } from "@/utils/cn";

const HARD_BOUNDARIES = [
  { text: "// hard boundaries — outside the model's reach", tone: "comment" },
  { text: "if (!plan.policy_ok) return observe();", tone: "code" },
  { text: "", tone: "code" },
  { text: "if (!human.approved) {", tone: "code" },
  { text: "  return observe();        // timeout = keep monitoring", tone: "code" },
  { text: "}", tone: "code" },
  { text: "", tone: "code" },
  { text: "execute({", tone: "code" },
  { text: '  tools: ["carrier.screening_rule", "carrier.abuse_case"],', tone: "dim" },
  { text: '  scope: scopeOf(plan),      // never "all calls"', tone: "dim" },
  { text: '  ttl: "15m",', tone: "dim" },
  { text: "});", tone: "code" },
] as const;

const IN_BUILD = [
  "A zero-dependency Node backend (server/): SSE snapshots, a server-side risk engine, operator-keyed decisions and a demo source for local testing.",
  "A signature-validated Twilio Voice adapter: a TwiML press-1 challenge for unknown callers after human approval, allowlisted callers bridged to a protected number, and metadata-only status callbacks.",
  "Backend integration tests covering the SSE stream, gate / approval / TTL closure, signed webhooks, signature rejection, allowlist routing and caller verification.",
  "A per-call review table in the console and in the exported record: masked caller, arrival time, duration and handling (dialed, challenged, press-1 verified), with no audio or full number shown.",
  "A browser-side real-time engine: synthetic call attempts arrive on a 250 ms tick, sliding-window features re-score on every tick, and the incident escalates itself at the risk gate.",
  "A live operations console with pause, restart, a human gate, live mitigation decay, and a downloadable incident record.",
  "A typed, timer-driven state machine that runs the full hand-off: listen, correlate, plan, human decision, dispatch.",
  "Three synthetic campaign archetypes with evidence weights, explicit refused actions, and an approve or decline path.",
  "Responsive SVG telemetry and agent trace, hand-rolled and measured at real pixel size — no chart library.",
  "A seeded evaluation workbench with a live threshold explorer for precision, recall, F1 and ROC-AUC.",
  "Portable Markdown: incident decision records and a downloadable project brief.",
  "Reduced-motion mode that skips animation and lands straight at the human gate.",
] as const;

const NEXT_STEPS = [
                  "Harden the backend for production: a managed queue, append-only audit store, auth/SSO on operator routes, rate limiting and alerts, then calibrate the risk model on lawfully collected metadata.",
  "Train a calibrated tabular model on lawfully collected, labelled CDRs. Use an LLM only for planning and explanation over retrieved carrier policy.",
  "Treat abuse-report text as untrusted input. Red-team prompt injection, low-and-slow evasion, and threshold drift before a pilot.",
  "Append-only audit log, short retention windows, no audio. Measure false-positive harm next to latency and detection rate.",
] as const;

const USED_HERE = [
  "Node 22 backend",
  "SSE (EventSource)",
  "Twilio Voice webhooks",
  "TwiML challenge + dial",
  "React 19",
  "TypeScript",
  "Vite",
  "Tailwind CSS v4",
  "SVG + ResizeObserver",
  "Real-time event engine",
  "Seeded PRNG",
];

const BLUEPRINT_ONLY = [
  "FastAPI",
  "Typed agent graph",
  "WebSocket ingestion",
  "Tool-calling LLM",
  "Policy RAG",
  "Exotel / Plivo adapters",
  "Append-only audit log",
];

export default function Build() {
  return (
    <section
      id="build"
      aria-labelledby="build-title"
      className="relative scroll-mt-24 border-y border-ink/10 bg-paper-2 py-20 md:py-28 lg:py-32"
    >
      <div className="shell">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-8">
          <div className="lg:col-span-7">
            <SectionLabel index="06">Build notes</SectionLabel>
            <h2
              id="build-title"
              className="mt-6 font-serif text-[clamp(2.6rem,5vw,4.35rem)] leading-[0.96] tracking-[-0.025em] text-ink"
            >
              What&rsquo;s real. <em className="italic">What&rsquo;s next.</em>
            </h2>
          </div>
          <p className="max-w-[48ch] text-[15px] leading-[1.8] text-ink/65 lg:col-span-5 lg:justify-self-end">
            QuietLine is a working front-end simulation plus an optional, tested telephony backend,
            not a production carrier product. That line is worth saying out loud: the parts you
            can click run here, the Twilio adapter is real code covered by signed-webhook tests,
            and no production number is registered in this build.
          </p>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-12">
          <div className="flex min-w-0 flex-col rounded-[28px] bg-ink p-5 text-paper sm:p-6 md:p-7 lg:col-span-5">
            <div className="flex items-center justify-between gap-4">
              <p className="eyebrow text-lime">Hard boundaries</p>
              <ShieldCheck className="h-4 w-4 shrink-0 text-lime" aria-hidden="true" />
            </div>
            <p className="mt-3 font-serif text-[1.9rem] leading-[1.05] text-paper">
              The guardrail is not a prompt.
            </p>
            <pre
              tabIndex={0}
              aria-label="Blueprint pseudo-code: hard boundaries the model cannot cross"
              className="mt-5 max-w-full overflow-x-auto font-mono text-[10px] leading-[1.95] text-paper/80 sm:text-[12px]"
            >
              <code>
                {HARD_BOUNDARIES.map((line, index) => (
                  <span
                    key={index}
                    className={cn(
                      "block",
                      line.tone === "comment" && "text-mint/70",
                      line.tone === "dim" && "text-paper/56",
                    )}
                  >
                    {line.text || "\u00A0"}
                  </span>
                ))}
              </code>
            </pre>
            <p className="mt-4 text-[12px] leading-relaxed text-paper/56">
              Blueprint pseudo-code. The model can propose; it cannot grant itself a tool, widen a
              scope, or skip the signature.
            </p>

            <div className="mt-6 border-t border-paper/10 pt-5">
              <p className="eyebrow text-paper/56">Used in this build</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {USED_HERE.map((item) => (
                  <span
                    key={item}
                    className="rounded-full border border-paper/15 px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.08em] text-paper/70"
                  >
                    {item}
                  </span>
                ))}
              </div>
              <p className="eyebrow mt-5 text-paper/56">Blueprint only, not wired</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {BLUEPRINT_ONLY.map((item) => (
                  <span
                    key={item}
                    className="rounded-full border border-dashed border-paper/15 px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.08em] text-paper/56"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-5 lg:col-span-7">
            <div className="min-w-0 rounded-[28px] border border-ink/12 bg-cream p-6 md:p-7">
              <p className="eyebrow text-ink/63">In this build</p>
              <ul className="mt-4 border-t border-ink/10">
                {IN_BUILD.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 border-b border-ink/10 py-3.5 last:border-b-0 last:pb-0"
                  >
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-ink/15 text-ink">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                    <span className="text-[13.5px] leading-[1.7] text-ink/70">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-[28px] border border-ink/12 bg-cream p-6 md:p-7">
              <p className="eyebrow text-ink/63">Next, to earn a production pilot</p>
              <ol className="mt-4 border-t border-ink/10">
                {NEXT_STEPS.map((item, index) => (
                  <li
                    key={item}
                    className="grid grid-cols-[28px_1fr] gap-3 border-b border-ink/10 py-3.5 last:border-b-0 last:pb-0"
                  >
                    <span className="pt-0.5 font-mono text-[10px] text-ember">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[13.5px] leading-[1.7] text-ink/70">{item}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-start gap-3 border-t border-ink/12 pt-6">
          <Ban className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden="true" />
          <p className="max-w-[92ch] text-[13px] leading-relaxed text-ink/63">
            No call-bombing services were visited, scraped or contacted for this project. There is
            no dialer, no number list and no telephony credential in this build — on purpose.
          </p>
          <ArrowRight className="ml-auto hidden h-4 w-4 shrink-0 text-ink/63 md:block" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
