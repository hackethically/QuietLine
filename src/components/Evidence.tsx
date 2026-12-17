import { useMemo, useState, type CSSProperties } from "react";
import { SectionLabel } from "@/components/ui";
import { useMeasureWidth } from "@/hooks/useMeasureWidth";
import {
  BENCHMARK_META,
  DEFAULT_THRESHOLD,
  PR_CURVE,
  ROC_AUC,
  THRESHOLD_DOMAIN,
  metricsAt,
  type Metrics,
} from "@/lib/benchmark";
import { cn } from "@/utils/cn";

type MetricKey = "precision" | "recall" | "f1";
type RangeStyle = CSSProperties & { "--pct"?: string };

const METRIC_CELLS: Array<{ label: string; key: MetricKey }> = [
  { label: "Precision", key: "precision" },
  { label: "Recall", key: "recall" },
  { label: "F1", key: "f1" },
];

const PRESETS: Array<{ label: string; value: number }> = [
  { label: "High recall", value: 0.6 },
  { label: "Balanced", value: DEFAULT_THRESHOLD },
  { label: "High precision", value: 0.85 },
];

export default function Evidence() {
  const [threshold, setThreshold] = useState<number>(DEFAULT_THRESHOLD);
  const current = useMemo(() => metricsAt(threshold), [threshold]);

  const pct =
    ((threshold - THRESHOLD_DOMAIN.min) / (THRESHOLD_DOMAIN.max - THRESHOLD_DOMAIN.min)) * 100;
  const rangeStyle: RangeStyle = { "--pct": `${pct}%` };

  return (
    <section
      id="evidence"
      aria-labelledby="evidence-title"
      className="relative scroll-mt-24 bg-paper py-20 md:py-28 lg:py-32"
    >
      <div className="shell">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-8">
          <div className="lg:col-span-7">
            <SectionLabel index="05">Evidence</SectionLabel>
            <h2
              id="evidence-title"
              className="mt-6 font-serif text-[clamp(2.6rem,5vw,4.35rem)] leading-[0.96] tracking-[-0.025em] text-ink"
            >
              Measure the trade-off, <em className="italic">not the magic.</em>
            </h2>
          </div>
          <p className="max-w-[48ch] text-[15px] leading-[1.8] text-ink/65 lg:col-span-5 lg:justify-self-end">
            Every alert costs a reviewer minutes; every missed campaign can cost someone their line.
            The useful question is not &ldquo;what is the accuracy?&rdquo; but &ldquo;where do we set
            the gate, and who pays for being wrong?&rdquo;
          </p>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-12">
          <div className="rounded-[28px] border border-ink/12 bg-cream p-5 sm:p-7 lg:col-span-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="eyebrow text-ink/63">Threshold explorer</p>
                <h3 className="mt-2 font-serif text-[2rem] leading-none tracking-[-0.015em] text-ink">
                  Who pays for the error?
                </h3>
              </div>
              <span className="w-fit rounded-full border border-ink/12 bg-paper px-2.5 py-1 font-mono text-[9px] uppercase leading-relaxed tracking-[0.12em] text-ink/63">
                Synthetic · n = {BENCHMARK_META.total}
              </span>
            </div>

            <dl className="mt-6 grid grid-cols-3 gap-4 border-y border-ink/10 py-5">
              {METRIC_CELLS.map((cell) => (
                <div key={cell.key}>
                  <dt className="eyebrow text-ink/63">{cell.label}</dt>
                  <dd className="tnum mt-2 font-serif text-[2.5rem] leading-none tracking-[-0.02em] text-ink sm:text-[2.9rem]">
                    {current[cell.key].toFixed(2)}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[9.5px] uppercase tracking-[0.11em] text-ink/63">
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-ink" />
                Precision
              </span>
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-signal" />
                Recall
              </span>
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="w-4 border-t border-dashed border-ink/35" />
                F1
              </span>
            </div>

            <div className="mt-2">
              <ThresholdChart threshold={threshold} current={current} />
            </div>

            <div className="mt-5">
              <div className="flex items-baseline justify-between gap-4">
                <label htmlFor="alert-threshold" className="eyebrow text-ink/63">
                  Alert threshold
                </label>
                <span className="font-mono text-[13px] font-medium tracking-[0.04em] text-ink">
                  {threshold.toFixed(2)}
                </span>
              </div>
              <input
                id="alert-threshold"
                type="range"
                className="range mt-1"
                min={THRESHOLD_DOMAIN.min}
                max={THRESHOLD_DOMAIN.max}
                step={THRESHOLD_DOMAIN.step}
                value={threshold}
                style={rangeStyle}
                aria-valuetext={`Threshold ${threshold.toFixed(2)}: precision ${current.precision.toFixed(2)}, recall ${current.recall.toFixed(2)}`}
                onChange={(event) => setThreshold(Number(event.target.value))}
              />
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Threshold presets">
                  {PRESETS.map((preset) => {
                    const active = Math.abs(preset.value - threshold) < 0.001;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setThreshold(preset.value)}
                        className={cn(
                          "rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] transition-colors duration-200",
                          active
                            ? "border-ink bg-ink text-paper"
                            : "border-ink/12 text-ink/63 hover:border-ink/35 hover:text-ink",
                        )}
                      >
                        {preset.label}
                        <span className={cn("ml-1.5", active ? "text-paper/56" : "text-ink/63")}>
                          {preset.value.toFixed(2)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink/63">
                  {THRESHOLD_DOMAIN.min.toFixed(2)} → {THRESHOLD_DOMAIN.max.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="mt-5 border-t border-ink/10 pt-4">
              <p className="text-[13.5px] leading-relaxed text-ink/65">
                At this setting you review <strong className="font-semibold text-ink">{current.alerts}</strong>{" "}
                sessions to catch{" "}
                <strong className="font-semibold text-ink">
                  {current.tp} of {BENCHMARK_META.campaigns}
                </strong>{" "}
                campaigns. <strong className="font-semibold text-ink">{current.fn}</strong> stay
                below the gate;{" "}
                <strong className="font-semibold text-ink">{current.fp}</strong> benign sessions
                are flagged.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-ink/12 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-ink/63">
                  ROC-AUC {ROC_AUC.toFixed(2)} · synthetic
                </span>
                <span className="text-[11.5px] leading-relaxed text-ink/63">
                  Overall ranking is strong; the slider decides where the harm lands.
                </span>
              </div>
            </div>
          </div>

          <aside className="flex flex-col gap-5 lg:col-span-5">
            <div className="rounded-[28px] border border-ink/12 bg-paper-2/70 p-6 md:p-7">
              <p className="eyebrow text-ink/63">Read this first</p>
              <h3 className="mt-3 font-serif text-[2.2rem] leading-none tracking-[-0.015em] text-ink">
                The honest version.
              </h3>
              <p className="mt-4 text-[14px] leading-[1.75] text-ink/65">
                There is no trained model behind these numbers. Scores come from a seeded
                distribution so the explorer behaves the same on every visit. It is a demonstration
                of evaluation design, not evidence of field accuracy.
              </p>
              <dl className="mt-6 space-y-4 border-t border-ink/10 pt-5">
                <div>
                  <dt className="eyebrow text-ink/63">What is in it</dt>
                  <dd className="mt-1.5 text-[13.5px] leading-relaxed text-ink/65">
                    {BENCHMARK_META.total} sessions: {BENCHMARK_META.campaigns} campaigns,{" "}
                    {BENCHMARK_META.benign} benign sessions, including{" "}
                    {BENCHMARK_META.hardNegatives} hard negatives that look bursty but are entirely
                    legitimate.
                  </dd>
                </div>
                <div>
                  <dt className="eyebrow text-ink/63">What it shows</dt>
                  <dd className="mt-1.5 text-[13.5px] leading-relaxed text-ink/65">
                    How precision, recall and F1 move as the alert threshold moves, and why ROC-AUC
                    on its own does not choose an operating point for you.
                  </dd>
                </div>
                <div>
                  <dt className="eyebrow text-ink/63">What it cannot tell you</dt>
                  <dd className="mt-1.5 text-[13.5px] leading-relaxed text-ink/65">
                    Real-world detection rates, the human cost of a false positive, or how the
                    pipeline holds up against an adaptive adversary.
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-[28px] bg-ink p-6 text-paper md:p-7">
              <p className="eyebrow text-lime">To make it real</p>
              <ol className="mt-4 border-t border-paper/10">
                {[
                  "Collect lawfully obtained, labelled call detail records, then freeze a holdout split before tuning anything.",
                  "Train a calibrated tabular risk model; keep the LLM for planning and explanations grounded in retrieved policy.",
                  "Run a carrier or UC-provider pilot. Red-team prompt injection through abuse reports, threshold drift, and low-and-slow evasion. Report false-positive harm next to accuracy.",
                ].map((item, index) => (
                  <li
                    key={item}
                    className="grid grid-cols-[28px_1fr] gap-3 border-b border-paper/10 py-4 last:border-b-0 last:pb-0"
                  >
                    <span className="pt-0.5 font-mono text-[10px] text-lime/80">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <p className="text-[13px] leading-[1.7] text-paper/65">{item}</p>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

function ThresholdChart({
  threshold,
  current,
}: {
  threshold: number;
  current: Metrics;
}) {
  const [ref, width] = useMeasureWidth<HTMLDivElement>();
  const height = width > 0 && width < 480 ? 220 : 268;
  const padLeft = width > 0 && width < 420 ? 36 : 42;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 28;

  const plotLeft = padLeft;
  const plotTop = padTop;
  const plotWidth = Math.max(0, width - padLeft - padRight);
  const plotHeight = Math.max(0, height - padTop - padBottom);
  const baselineY = plotTop + plotHeight;

  const xFor = (value: number) =>
    plotLeft +
    ((value - THRESHOLD_DOMAIN.min) / (THRESHOLD_DOMAIN.max - THRESHOLD_DOMAIN.min)) * plotWidth;
  const yFor = (value: number) =>
    plotTop + (1 - Math.min(Math.max(value, 0), 1)) * plotHeight;

  const curve = (key: MetricKey) =>
    `M ${PR_CURVE.map(
      (entry) => `${xFor(entry.threshold).toFixed(2)} ${yFor(entry[key]).toFixed(2)}`,
    ).join(" L ")}`;

  const currentX = xFor(threshold);
  const chartLabel = `Synthetic threshold explorer. At ${threshold.toFixed(2)}, precision is ${current.precision.toFixed(2)}, recall is ${current.recall.toFixed(2)}, and F1 is ${current.f1.toFixed(2)}.`;

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 ? (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block font-mono"
          role="img"
          aria-label={chartLabel}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
            <g key={`y-${tick}`}>
              <line
                x1={plotLeft}
                x2={plotLeft + plotWidth}
                y1={yFor(tick)}
                y2={yFor(tick)}
                stroke="rgba(16,26,22,0.08)"
                strokeWidth="1"
              />
              <text
                x={plotLeft - 8}
                y={yFor(tick) + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="rgba(16,26,22,0.42)"
              >
                {tick.toFixed(2)}
              </text>
            </g>
          ))}

          {[0.3, 0.5, 0.7, 0.9].map((tick) => (
            <text
              key={`x-${tick}`}
              x={xFor(tick)}
              y={height - 7}
              textAnchor="middle"
              fontSize="10"
              fill="rgba(16,26,22,0.42)"
            >
              {tick.toFixed(2)}
            </text>
          ))}

          <path
            d={curve("f1")}
            fill="none"
            stroke="rgba(16,26,22,0.32)"
            strokeWidth="1.6"
            strokeDasharray="4 4"
          />
          <path
            d={curve("precision")}
            fill="none"
            stroke="#101A16"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={curve("recall")}
            fill="none"
            stroke="#FF5B2E"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <line
            x1={currentX}
            x2={currentX}
            y1={plotTop}
            y2={baselineY}
            stroke="rgba(16,26,22,0.38)"
            strokeWidth="1"
            strokeDasharray="3 4"
          />

          {(
            [
              { key: "precision", color: "#101A16" },
              { key: "recall", color: "#FF5B2E" },
              { key: "f1", color: "rgba(16,26,22,0.42)" },
            ] as Array<{ key: MetricKey; color: string }>
          ).map(({ key, color }) => (
            <circle
              key={key}
              cx={currentX}
              cy={yFor(current[key])}
              r="4"
              fill="#FBF7EF"
              stroke={color}
              strokeWidth="2.2"
            />
          ))}

          <text
            x={plotLeft + plotWidth}
            y={plotTop + 10}
            textAnchor="end"
            fontSize="9"
            fill="rgba(16,26,22,0.35)"
            letterSpacing="0.1em"
          >
            THRESHOLD
          </text>
        </svg>
      ) : null}
    </div>
  );
}
