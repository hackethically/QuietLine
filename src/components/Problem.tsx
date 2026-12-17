import { SectionLabel } from "@/components/ui";

const PRINCIPLES = [
  {
    title: "One call proves nothing.",
    body: "A caller ID is disposable. Volume over time, identity dispersion, answer behavior and corroborating reports are much harder to fake.",
  },
  {
    title: "Blocking is a blunt instrument.",
    body: "A covering doctor and a spoofed call can share the same prefix. The smallest useful response knows who still needs to ring.",
  },
  {
    title: "Autonomy needs a brake.",
    body: "Agents can listen, reason and draft. Only a person turns a recommendation into an action — and the default when nobody answers is to keep monitoring.",
  },
] as const;

export default function Problem() {
  return (
    <section
      id="overview"
      aria-labelledby="problem-title"
      className="relative scroll-mt-24 bg-paper py-20 md:py-28 lg:py-32"
    >
      <div className="shell">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-6">
            <SectionLabel index="01">Why this exists</SectionLabel>
            <h2
              id="problem-title"
              className="mt-6 font-serif text-[clamp(2.6rem,5vw,4.35rem)] leading-[0.96] tracking-[-0.025em] text-ink"
            >
              A hundred strangers can ring{" "}
              <em className="italic text-flame">one phone.</em>
            </h2>

            <div className="mt-7 max-w-[47ch] space-y-5 text-[15px] leading-[1.8] text-ink/70">
              <p>
                Call-bombing hides harassment in plain sight: a rented crowd of calls, spread
                across numbers that rarely repeat, aimed at making one line impossible to use. The
                capacity is cheap to find online. That is exactly why a defense built on knowing
                &ldquo;bad numbers&rdquo; keeps losing.
              </p>
              <p>
                The victim is left switching their phone off and missing the calls that matter.
                QuietLine starts from a different question: not &ldquo;is this caller bad?&rdquo;
                but &ldquo;does this behavior add up to a campaign?&rdquo; Then it answers with the
                smallest move that protects the person without silencing the rest of their life.
              </p>
              <p className="text-ink/63">
                This is a resume project, not a product claim. Everything below is a simulation on
                synthetic data; the point is the pipeline, the reasons, and the guardrails.
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 lg:col-start-8">
            <p className="eyebrow text-ink/63">Three things the design takes seriously</p>
            <ol className="mt-5 border-t border-ink/12">
              {PRINCIPLES.map((principle, index) => (
                <li
                  key={principle.title}
                  className="grid grid-cols-[34px_1fr] gap-4 border-b border-ink/12 py-6 sm:grid-cols-[48px_1fr] sm:gap-5"
                >
                  <span className="pt-1.5 font-mono text-[11px] tracking-[0.12em] text-ember">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="font-serif text-[1.75rem] leading-tight tracking-[-0.01em] text-ink">
                      {principle.title}
                    </h3>
                    <p className="mt-2.5 text-[14px] leading-[1.75] text-ink/65">{principle.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="mt-14 grid gap-6 border-t border-ink/12 pt-7 sm:grid-cols-3 md:mt-16">
          <div>
            <p className="eyebrow text-ink/63">In scope</p>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink/65">
              Voice-call floods, rotating caller IDs, and lines whose owners still need to receive
              important calls.
            </p>
          </div>
          <div>
            <p className="eyebrow text-ink/63">Out of scope</p>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink/65">
              SMS bombing, call-content analysis, and anything offensive. No dialer, no target
              list, no telephony credential.
            </p>
          </div>
          <div>
            <p className="eyebrow text-ink/63">Non-negotiable</p>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink/65">
              No external action without a human signature. No real calls placed, screened or
              reported by this demo.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
