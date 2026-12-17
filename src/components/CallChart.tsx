import { useId } from "react";
import { useMeasureWidth } from "@/hooks/useMeasureWidth";

interface CallChartProps {
  values: number[];
  bucketSeconds: number;
  baselinePerBucket: number;
  visibleCount: number;
  markerMin: number;
  showMarker: boolean;
  screening: boolean;
  ariaLabel: string;
}

type Point = { x: number; y: number };

function niceTickStep(rough: number): number {
  const candidates = [1, 2, 5, 10, 20, 25, 50, 100, 200];
  return candidates.find((candidate) => candidate >= rough) ?? 250;
}

function formatClock(minutes: number): string {
  const whole = Math.floor(minutes);
  const seconds = Math.round((minutes - whole) * 60);
  return `${whole}:${String(seconds).padStart(2, "0")}`;
}

/** Catmull-Rom style cubic smoothing: easy on the eye, no extra dependencies. */
function smoothPath(points: Point[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  }

  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;

  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    path += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }

  return path;
}

export function CallChart({
  values,
  bucketSeconds,
  baselinePerBucket,
  visibleCount,
  markerMin,
  showMarker,
  screening,
  ariaLabel,
}: CallChartProps) {
  const [ref, width] = useMeasureWidth<HTMLDivElement>();
  const fillId = useId().replace(/:/g, "");

  const height = width > 0 && width < 480 ? 214 : 258;
  const padLeft = width > 0 && width < 420 ? 34 : 42;
  const padRight = 14;
  const padTop = 26;
  const padBottom = 30;

  const plotLeft = padLeft;
  const plotTop = padTop;
  const plotWidth = Math.max(0, width - padLeft - padRight);
  const plotHeight = Math.max(0, height - padTop - padBottom);
  const baselineY = plotTop + plotHeight;

  const durationMin = (values.length * bucketSeconds) / 60;
  const rawMax = Math.max(...values, baselinePerBucket, 1) * 1.16;
  const tickStep = niceTickStep(rawMax / 4);
  const yMax = Math.ceil(rawMax / tickStep) * tickStep;

  const yTicks: number[] = [];
  for (let tick = 0; tick <= yMax + tickStep * 0.001; tick += tickStep) {
    yTicks.push(Number(tick.toFixed(4)));
  }

  const xStep = durationMin <= 8 ? 2 : 4;
  const xTicks: number[] = [];
  for (let minute = 0; minute <= durationMin + 0.001; minute += xStep) {
    xTicks.push(Number(minute.toFixed(3)));
  }

  const xForIndex = (index: number) =>
    plotLeft + (values.length <= 1 ? plotWidth / 2 : (index / (values.length - 1)) * plotWidth);
  const xForMinute = (minute: number) =>
    plotLeft +
    (durationMin > 0 ? Math.min(Math.max(minute, 0), durationMin) / durationMin : 0) * plotWidth;
  const yForValue = (value: number) =>
    plotTop + plotHeight - (Math.min(Math.max(value, 0), yMax) / yMax) * plotHeight;

  const shown = values.slice(0, Math.min(Math.max(visibleCount, 0), values.length));
  const points: Point[] = shown.map((value, index) => ({
    x: xForIndex(index),
    y: yForValue(value),
  }));
  const linePath = smoothPath(points);
  const lastPoint = points[points.length - 1];
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${baselineY} L ${points[0].x.toFixed(2)} ${baselineY} Z`
      : "";

  const markerX = xForMinute(markerMin);
  const markerLabel = `alert ${formatClock(markerMin)}`;
  const markerOnLeftHalf = markerX < plotLeft + plotWidth * 0.56;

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
          className="block overflow-visible font-mono"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FF6B3D" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#FF6B3D" stopOpacity="0.015" />
            </linearGradient>
          </defs>

          {yTicks.map((tick) => {
            const y = yForValue(tick);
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
                <text x={plotLeft - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="#93A39B">
                  {tick}
                </text>
              </g>
            );
          })}

          {xTicks.map((minute) => {
            const x = xForMinute(minute);
            const ratio = durationMin > 0 ? minute / durationMin : 0;
            const anchor = ratio < 0.07 ? "start" : ratio > 0.93 ? "end" : "middle";
            return (
              <text key={`x-${minute}`} x={x} y={height - 8} textAnchor={anchor} fontSize="10" fill="#93A39B">
                {minute}m
              </text>
            );
          })}

          {baselinePerBucket > 0 && baselinePerBucket <= yMax ? (
            <g>
              <line
                x1={plotLeft}
                x2={plotLeft + plotWidth}
                y1={yForValue(baselinePerBucket)}
                y2={yForValue(baselinePerBucket)}
                stroke="rgba(243,238,228,0.28)"
                strokeWidth="1"
                strokeDasharray="3 5"
              />
              <text
                x={plotLeft + plotWidth}
                y={yForValue(baselinePerBucket) - 6}
                textAnchor="end"
                fontSize="9.5"
                fill="rgba(243,238,228,0.4)"
                letterSpacing="0.08em"
              >
                expected
              </text>
            </g>
          ) : null}

          {screening && showMarker ? (
            <g>
              <rect
                x={markerX}
                y={plotTop}
                width={Math.max(0, plotLeft + plotWidth - markerX)}
                height={plotHeight}
                fill="#D9F27A"
                fillOpacity="0.055"
              />
              <text
                x={plotLeft + plotWidth - 8}
                y={baselineY - 10}
                textAnchor="end"
                fontSize="9.5"
                fill="#D9F27A"
                letterSpacing="0.12em"
              >
                SCREENING ON
              </text>
            </g>
          ) : null}

          {points.length > 0 ? (
            <>
              <path d={areaPath} fill={`url(#${fillId})`} />
              <path
                d={linePath}
                fill="none"
                stroke="#FF6B3D"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          ) : null}

          {showMarker ? (
            <g>
              <line
                x1={markerX}
                x2={markerX}
                y1={plotTop}
                y2={baselineY}
                stroke="#D9F27A"
                strokeWidth="1"
                strokeDasharray="4 5"
                strokeOpacity="0.7"
              />
              <text
                x={markerOnLeftHalf ? markerX + 7 : markerX - 7}
                y={16}
                textAnchor={markerOnLeftHalf ? "start" : "end"}
                fontSize="9.5"
                fill="#D9F27A"
                letterSpacing="0.12em"
              >
                {markerLabel}
              </text>
            </g>
          ) : null}

          {lastPoint ? (
            <g>
              <circle cx={lastPoint.x} cy={lastPoint.y} r="6.5" fill="#FF6B3D" fillOpacity="0.18" />
              <circle
                cx={lastPoint.x}
                cy={lastPoint.y}
                r="3.1"
                fill="#FF6B3D"
                stroke="#0A1310"
                strokeWidth="1.5"
              />
            </g>
          ) : null}
        </svg>
      ) : null}
    </div>
  );
}
