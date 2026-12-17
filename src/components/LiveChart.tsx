import { useMeasureWidth } from "@/hooks/useMeasureWidth";
import type { LiveTone } from "@/lib/liveEngine";

interface LiveChartProps {
  bins: number[];
  tones: LiveTone[];
  binSeconds: number;
  baselinePerBin: number;
  markerIndex: number | null;
  ariaLabel: string;
}

function niceTickStep(rough: number): number {
  const candidates = [1, 2, 4, 5, 8, 10, 20, 25, 50, 100, 200, 500];
  return candidates.find((candidate) => candidate >= rough) ?? 1000;
}

/**
 * Rolling bar chart for the live stream. It is intentionally separate from
 * the replay chart: the x axis reads in seconds-ago and every tick redraws the
 * window as it slides. Bars are drawn at measured pixel size (no viewBox
 * scaling), so labels stay crisp from 360 px to 1440 px.
 */
export function LiveChart({
  bins,
  tones,
  binSeconds,
  baselinePerBin,
  markerIndex,
  ariaLabel,
}: LiveChartProps) {
  const [ref, width] = useMeasureWidth<HTMLDivElement>();
  const height = width > 0 && width < 480 ? 214 : 250;
  const padLeft = width > 0 && width < 420 ? 32 : 40;
  const padRight = 12;
  const padTop = 24;
  const padBottom = 28;

  const plotLeft = padLeft;
  const plotTop = padTop;
  const plotWidth = Math.max(0, width - padLeft - padRight);
  const plotHeight = Math.max(0, height - padTop - padBottom);
  const baselineY = plotTop + plotHeight;

  const count = Math.max(bins.length, 1);
  const windowSeconds = count * binSeconds;
  const rawMax = Math.max(...bins, baselinePerBin * 2, 4) * 1.18;
  const tickStep = niceTickStep(rawMax / 4);
  const yMax = Math.ceil(rawMax / tickStep) * tickStep;

  const yTicks: number[] = [];
  for (let tick = 0; tick <= yMax + tickStep * 0.001; tick += tickStep) {
    yTicks.push(Number(tick.toFixed(4)));
  }

  const yFor = (value: number) =>
    plotTop + plotHeight - (Math.min(Math.max(value, 0), yMax) / yMax) * plotHeight;

  const band = plotWidth / count;
  const barWidth = Math.max(4, band - Math.max(2, band * 0.28));
  const xCenter = (index: number) => plotLeft + (index + 0.5) * band;

  const peak = Math.max(...bins);
  const baselineLabelY = Math.max(plotTop + 9, yFor(baselinePerBin) - 6);
  const markerX = markerIndex === null ? null : xCenter(markerIndex);

  return (
    <div
      ref={ref}
      className="relative w-full"
      style={{ height }}
      role="img"
      aria-label={ariaLabel}
    >
      {width > 0 ? (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block overflow-visible"
          aria-hidden="true"
          focusable="false"
        >
          {yTicks.map((tick) => {
            const y = yFor(tick);
            return (
              <g key={`y-${tick}`}>
                <line
                  x1={plotLeft}
                  x2={plotLeft + plotWidth}
                  y1={y}
                  y2={y}
                  stroke="rgba(243,238,228,0.09)"
                  strokeWidth="1"
                />
                <text
                  x={plotLeft - 7}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="rgba(243,238,228,0.56)"
                  className="font-mono"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {bins.map((value, index) => {
            const barHeight = value > 0 ? Math.max(2, (value / yMax) * plotHeight) : 0;
            const tone = tones[index] ?? "calm";
            return (
              <rect
                key={`bar-${index}`}
                x={plotLeft + index * band + (band - barWidth) / 2}
                y={baselineY - barHeight}
                width={barWidth}
                height={barHeight}
                rx={2}
                fill={tone === "signal" ? "#FF6B3D" : "rgba(243,238,228,0.33)"}
              />
            );
          })}

          {baselinePerBin > 0 && baselinePerBin <= yMax ? (
            <g>
              <line
                x1={plotLeft}
                x2={plotLeft + plotWidth}
                y1={yFor(baselinePerBin)}
                y2={yFor(baselinePerBin)}
                stroke="rgba(243,238,228,0.38)"
                strokeWidth="1"
                strokeDasharray="3 5"
              />
              <text
                x={plotLeft + plotWidth}
                y={baselineLabelY}
                textAnchor="end"
                fontSize="9.5"
                fill="rgba(243,238,228,0.56)"
                letterSpacing="0.08em"
                className="font-mono"
              >
                expected
              </text>
            </g>
          ) : null}

          {markerX !== null ? (
            <g>
              <line
                x1={markerX}
                x2={markerX}
                y1={plotTop}
                y2={baselineY}
                stroke="#D9F27A"
                strokeWidth="1"
                strokeDasharray="4 5"
                strokeOpacity="0.8"
              />
              <text
                x={markerX < plotLeft + plotWidth * 0.6 ? markerX + 7 : markerX - 7}
                y={14}
                textAnchor={markerX < plotLeft + plotWidth * 0.6 ? "start" : "end"}
                fontSize="9.5"
                fill="#D9F27A"
                letterSpacing="0.12em"
                className="font-mono"
              >
                alert
              </text>
            </g>
          ) : null}

          <text
            x={plotLeft}
            y={height - 8}
            textAnchor="start"
            fontSize="10"
            fill="rgba(243,238,228,0.56)"
            className="font-mono"
          >
            -{windowSeconds}s
          </text>
          <text
            x={plotLeft + plotWidth / 2}
            y={height - 8}
            textAnchor="middle"
            fontSize="10"
            fill="rgba(243,238,228,0.56)"
            className="font-mono"
          >
            -{(windowSeconds / 2).toFixed(0)}s
          </text>
          <text
            x={plotLeft + plotWidth}
            y={height - 8}
            textAnchor="end"
            fontSize="10"
            fill="rgba(243,238,228,0.56)"
            className="font-mono"
          >
            now
          </text>
        </svg>
      ) : null}

      <span className="sr-only">
        {peak} calls in the busiest {binSeconds}-second bucket of the current window.
      </span>
    </div>
  );
}
