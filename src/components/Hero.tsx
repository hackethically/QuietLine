import { ArrowDown, ArrowRight } from "lucide-react";
import {
  durationMinutesOf,
  getScenario,
  riskOf,
  totalCallsOf,
  type Scenario,
} from "@/data/scenarios";
import { Mark } from "@/components/ui";
import { cn } from "@/utils/cn";

function formatMinute(minutes: number): string {
  const whole = Math.floor(minutes);
  const seconds = Math.round((minutes - whole) * 60);
  return `${whole}:${String(seconds).padStart(2, "0")}`;
}

const TRUTHS = [
  { value: "4 + 1", label: "specialist agents and one human gate" },
  { value: "00", label: "real calls placed, blocked, or reported" },
  { value: "03", label: "synthetic campaigns to drill against" },
  { value: "200", label: "sessions in the transparent benchmark" },
] as const;

export default function Hero() {
  const scenario = getScenario("flood");

  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden bg-paper">
      <div aria-hidden="true" className="paper-grid pointer-events-none absolute inset-0 opacity-70" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-28 top-16 h-[440px] w-[440px] rounded-full bg-signal/10 blur-3xl"
      />

      <div className="shell relative pb-5 pt-10 sm:pt-14 lg:pb-8 lg:pt-20">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-center lg:gap-8">
          <div className="lg:col-span-7">
            <p
              className="hero-rise eyebrow flex flex-wrap items-center gap-x-2.5 gap-y-1 text-ink/63"
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 bg-signal" />
              <span>Agentic AI × cybersecurity</span>
              <span aria-hidden="true" className="text-ink/63">
                /
              </span>
              <span className="text-ink/63">Portfolio project</span>
            </p>

            <h1
              id="hero-title"
              className="hero-rise mt-6 font-serif text-[clamp(3.3rem,9vw,8.2rem)] font-normal leading-[0.86] tracking-[-0.035em] text-ink"
              style={{ animationDelay: "80ms" }}
            >
              The line
              <br />
              goes{" "}
              <span className="relative inline-block italic">
                quiet<span className="not-italic text-ember">.</span>
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 300 14"
                  preserveAspectRatio="none"
                  className="absolute left-0 top-[calc(100%-0.02em)] h-[0.15em] w-full text-signal"
                >
                  <path
                    d="M3 9 C 58 3, 150 2, 297 8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </span>
            </h1>

            <p
              className="hero-rise mt-9 max-w-[35rem] text-[15.5px] leading-[1.8] text-ink/70 sm:text-base"
              style={{ animationDelay: "180ms" }}
            >
              QuietLine is a four-agent defense pipeline that watches masked call telemetry arrive
              in real time, catches a coordinated flood, explains the evidence, and proposes the
              smallest response that protects a person&rsquo;s line &mdash; while a human keeps the
              final say.
            </p>

            <div
              className="hero-rise mt-8 flex flex-wrap items-center gap-3"
              style={{ animationDelay: "260ms" }}
            >
              <a href="#live" className="btn btn-signal">
                Watch the live feed
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </a>
              <a href="#pipeline" className="btn btn-line">
                See how it works
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="lg:col-span-5">
            <HeroBoard scenario={scenario} />
          </div>
        </div>

        <dl className="mt-16 grid grid-cols-2 gap-x-6 gap-y-8 border-y border-ink/12 py-7 md:mt-20 md:grid-cols-4 lg:mt-24">
          {TRUTHS.map((truth, index) => (
            <div
              key={truth.label}
              className={cn(
                "hero-rise",
                index > 0 ? "md:border-l md:border-ink/10 md:pl-6" : undefined,
                index === 2 ? "md:border-l" : undefined,
              )}
              style={{ animationDelay: `${300 + index * 70}ms` }}
            >
              <dt className="sr-only">{truth.label}</dt>
              <dd>
                <span className="block font-serif text-[2.5rem] leading-[0.9] tracking-[-0.02em] text-ink md:text-[2.9rem]">
                  {truth.value}
                </span>
                <span className="mt-2.5 block max-w-[21ch] text-[12.5px] leading-snug text-ink/63">
                  {truth.label}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function HeroBoard({ scenario }: { scenario: Scenario }) {
  const risk = riskOf(scenario);
  const calls = totalCallsOf(scenario);
  const minutes = durationMinutesOf(scenario);
  const max = Math.max(...scenario.values);
  const cutoff = Math.round((scenario.detectMin / minutes) * scenario.values.length);
  const markerPct = (scenario.detectMin / minutes) * 100;

  return (
    <div className="relative w-full">
      <div
        aria-hidden="true"
        className="absolute inset-0 hidden translate-x-3 translate-y-3 rotate-[2.2deg] rounded-[28px] bg-signal sm:block"
      />

      <div className="relative rounded-[28px] bg-ink p-5 text-paper shadow-[0_36px_70px_-38px_rgba(16,26,22,0.65)] motion-safe:transition-transform motion-safe:duration-500 sm:p-6 lg:rotate-[1.1deg] lg:hover:rotate-0">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Mark className="h-6 w-6" />
            <span className="font-serif text-[1.25rem] leading-none">QuietLine</span>
          </div>
          <span className="rounded-full border border-paper/15 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.16em] text-paper/56">
            Preview · SIM-A
          </span>
        </div>

        <p className="mt-7 font-mono text-[10px] uppercase tracking-[0.2em] text-signal">
          Simulated incident
        </p>
        <h2 className="mt-2 font-serif text-[2.75rem] leading-[0.92] tracking-[-0.02em] text-paper">
          At the gate.
        </h2>
        <p className="mt-3 max-w-[330px] text-[13.5px] leading-relaxed text-paper/60">
          The burst is loud enough to act on. The decision is still human.
        </p>

        <div className="mt-6" role="img" aria-label={`Synthetic preview: ${calls} calls over ${Math.round(minutes)} minutes, with risk crossing the alert threshold around minute ${scenario.detectMin}.`}>
          <div className="mb-2 flex items-center justify-between gap-3 font-mono text-[9px] uppercase tracking-[0.14em] text-paper/56">
            <span>Incoming calls / {scenario.bucketSeconds} s</span>
            <span className="text-lime/80">Crossed at {formatMinute(scenario.detectMin)}</span>
          </div>
          <div className="relative flex h-[86px] items-end gap-[3px]">
            {scenario.values.map((value, index) => (
              <span
                key={index}
                aria-hidden="true"
                className={cn(
                  "min-h-[4px] flex-1 rounded-t-[2px]",
                  index < cutoff ? "bg-signal" : "bg-paper/15",
                )}
                style={{ height: `${Math.max(6, (value / max) * 100)}%` }}
              />
            ))}
            <span
              aria-hidden="true"
              className="absolute -bottom-1 top-0 w-px border-l border-dashed border-lime/80"
              style={{ left: `${markerPct}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between font-mono text-[9px] text-paper/56">
            <span>0:00</span>
            <span>{formatMinute(minutes)}</span>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-3 gap-4 border-t border-paper/10 pt-4">
          <div>
            <dt className="font-mono text-[9px] uppercase leading-relaxed tracking-[0.14em] text-paper/56">
              Calls in {Math.round(minutes)} min
            </dt>
            <dd className="mt-1.5 font-serif text-[1.85rem] leading-none text-paper">{calls}</dd>
          </div>
          <div>
            <dt className="font-mono text-[9px] uppercase leading-relaxed tracking-[0.14em] text-paper/56">
              Caller IDs
            </dt>
            <dd className="mt-1.5 font-serif text-[1.85rem] leading-none text-paper">
              {scenario.callerIds}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[9px] uppercase leading-relaxed tracking-[0.14em] text-paper/56">
              Risk / 1.00
            </dt>
            <dd className="mt-1.5 font-serif text-[1.85rem] leading-none text-paper">
              {risk.toFixed(2)}
            </dd>
          </div>
        </dl>

        <div className="mt-4 border-t border-paper/10 pt-4">
          <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-paper/56">
            Smallest useful move, drafted
          </p>
          <p className="mt-1.5 max-w-[360px] text-[13px] leading-snug text-paper/85">
            Challenge first-time callers. Keep expected ones ringing.
          </p>
        </div>
      </div>
    </div>
  );
}
