import { Fragment } from "react";
import { ArrowRight, Ear, Network, Send, UserCheck, Waypoints, type LucideIcon } from "lucide-react";
import { SectionLabel } from "@/components/ui";

interface Agent {
  id: string;
  name: string;
  icon: LucideIcon;
  headline: string;
  body: string;
  tools: string[];
  handoff: string;
}

const AGENTS: Agent[] = [
  {
    id: "01",
    name: "Listener",
    icon: Ear,
    headline: "Hear the shape.",
    body: "Normalizes masked call events and abuse reports into short time windows, then extracts velocity, identity dispersion, answer behavior and duration.",
    tools: ["masked CDRs", "report intake", "short windows"],
    handoff: "Evidence bundle",
  },
  {
    id: "02",
    name: "Detective",
    icon: Network,
    headline: "Connect the dots.",
    body: "Scores the session against hard negatives, builds a caller-ID and prefix graph, and returns calibrated risk plus the signals that moved it.",
    tools: ["graph features", "calibrated score", "reason codes"],
    handoff: "Explainable risk",
  },
  {
    id: "03",
    name: "Strategist",
    icon: Waypoints,
    headline: "Choose the smallest move.",
    body: "Retrieves carrier and privacy policy, ranks responses by impact and interference, and drafts a scoped plan. It has no keys to act.",
    tools: ["policy retrieval", "least intervention", "plan diff"],
    handoff: "Ranked plan",
  },
  {
    id: "04",
    name: "Dispatcher",
    icon: Send,
    headline: "Act only on a signature.",
    body: "Re-checks the plan against hard constraints, waits for a human decision, then calls the carrier abuse desk and seals the incident record.",
    tools: ["human gate", "scope + TTL", "audit log"],
    handoff: "Signed record",
  },
];

export default function Pipeline() {
  return (
    <section
      id="pipeline"
      aria-labelledby="pipeline-title"
      className="relative scroll-mt-24 overflow-hidden border-y border-ink/10 bg-paper-2 py-20 md:py-28 lg:py-32"
    >
      <div className="shell relative">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-8">
          <div className="lg:col-span-7">
            <SectionLabel index="02">The pipeline</SectionLabel>
            <h2
              id="pipeline-title"
              className="mt-6 font-serif text-[clamp(2.6rem,5vw,4.35rem)] leading-[0.96] tracking-[-0.025em] text-ink"
            >
              A relay, <em className="italic text-flame">not a robot.</em>
            </h2>
          </div>
          <p className="max-w-[46ch] text-[15px] leading-[1.8] text-ink/65 lg:col-span-5 lg:justify-self-end">
            Four agents share one job: turning noise into a decision a person can defend. Each has
            a narrow brief, typed hand-offs and no permission beyond its step. The only one that
            can touch the outside world is the one that never decides alone.
          </p>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-2 xl:flex xl:items-stretch xl:gap-0">
          {AGENTS.map((agent, index) => (
            <Fragment key={agent.id}>
              <AgentCard agent={agent} />
              {index < AGENTS.length - 1 ? (
                <div
                  aria-hidden="true"
                  className="hidden w-10 shrink-0 items-center justify-center xl:flex"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-full border border-ink/15 bg-paper-2 text-ink/63">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              ) : null}
            </Fragment>
          ))}
        </div>

        <div className="mt-5 flex flex-col gap-5 rounded-[22px] bg-ink px-5 py-6 text-paper sm:flex-row sm:items-center sm:justify-between sm:gap-8 md:px-7 md:py-7">
          <div className="flex items-start gap-4">
            <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-lime/40 text-lime">
              <UserCheck className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div>
              <p className="eyebrow text-lime">The human gate · between plans and phones</p>
              <p className="mt-2 font-serif text-[2rem] leading-none tracking-[-0.015em] text-paper">
                No signature, no action.
              </p>
            </div>
          </div>
          <p className="max-w-[34ch] text-[13.5px] leading-relaxed text-paper/60 sm:text-right">
            An operator can approve, edit or decline any plan. If nobody answers, the timeout
            means <span className="text-paper/90">keep monitoring</span> — never auto-contain.
          </p>
        </div>

        <p className="mt-5 font-mono text-[10px] uppercase leading-relaxed tracking-[0.14em] text-ink/63">
          This page is a deterministic simulation. Agent steps are typed demo logic; no live LLM,
          telephony or carrier API is called.
        </p>
      </div>
    </section>
  );
}

function AgentCard({ agent }: { agent: Agent }) {
  const Icon = agent.icon;

  return (
    <article className="group flex min-w-0 flex-1 flex-col rounded-[22px] border border-ink/12 bg-cream p-5 transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 hover:border-ink/25 hover:shadow-[0_24px_50px_-32px_rgba(16,26,22,0.45)] sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-ink/63">
            {agent.id} / {agent.name}
          </p>
          <h3 className="mt-4 font-serif text-[2rem] leading-[1.02] tracking-[-0.015em] text-ink">
            {agent.headline}
          </h3>
        </div>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-ink/12 bg-paper text-ink">
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
        </span>
      </div>

      <p className="mt-4 text-[13.5px] leading-[1.7] text-ink/65">{agent.body}</p>

      <div className="mt-5 flex flex-wrap gap-1.5">
        {agent.tools.map((tool) => (
          <span
            key={tool}
            className="rounded-full border border-ink/10 bg-paper/70 px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.08em] text-ink/63"
          >
            {tool}
          </span>
        ))}
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-ink/10 pt-4 font-mono text-[9.5px] uppercase tracking-[0.16em]">
        <span className="text-ink/63">Hands off</span>
        <span className="text-right text-ink/75">{agent.handoff}</span>
      </div>
    </article>
  );
}
