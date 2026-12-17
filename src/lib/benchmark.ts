export type SessionKind = "campaign" | "organic" | "hard-negative";

export interface BenchSession {
  id: string;
  kind: SessionKind;
  score: number;
}

export interface Metrics {
  threshold: number;
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  precision: number;
  recall: number;
  f1: number;
  alerts: number;
}

export const THRESHOLD_DOMAIN = { min: 0.3, max: 0.95, step: 0.01 } as const;
export const DEFAULT_THRESHOLD = 0.7;

/** Small deterministic PRNG so every visit sees the same synthetic benchmark. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clampScore = (value: number) => Math.max(0.01, Math.min(0.995, value));

function buildBenchmark(): BenchSession[] {
  const rng = mulberry32(4117);
  const sessions: BenchSession[] = [];

  // 40 labelled campaigns, most scoring high but not all above the default gate.
  for (let i = 0; i < 40; i += 1) {
    sessions.push({
      id: `campaign-${String(i + 1).padStart(2, "0")}`,
      kind: "campaign",
      score: clampScore(0.44 + 0.55 * Math.pow(rng(), 0.45)),
    });
  }

  // 132 ordinary benign sessions with the occasional unusually busy afternoon.
  for (let i = 0; i < 132; i += 1) {
    sessions.push({
      id: `organic-${String(i + 1).padStart(3, "0")}`,
      kind: "organic",
      score: clampScore(0.02 + 0.68 * Math.pow(rng(), 2.6)),
    });
  }

  // 28 hard negatives: bursty but legitimate traffic (pick-up lines, ticket sales, rota changes).
  for (let i = 0; i < 28; i += 1) {
    sessions.push({
      id: `hard-negative-${String(i + 1).padStart(2, "0")}`,
      kind: "hard-negative",
      score: clampScore(0.28 + 0.62 * rng()),
    });
  }

  return sessions;
}

export const BENCHMARK = buildBenchmark();

export const BENCHMARK_META = {
  total: 200,
  campaigns: 40,
  benign: 160,
  hardNegatives: 28,
} as const;

export function metricsAt(threshold: number): Metrics {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  for (const session of BENCHMARK) {
    const alerted = session.score >= threshold;
    if (session.kind === "campaign") {
      if (alerted) tp += 1;
      else fn += 1;
    } else if (alerted) {
      fp += 1;
    } else {
      tn += 1;
    }
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return { threshold, tp, fp, fn, tn, precision, recall, f1, alerts: tp + fp };
}

function rankAuc(): number {
  const sorted = [...BENCHMARK].sort((a, b) => a.score - b.score);
  const ranks = new Map<string, number>();

  for (let i = 0; i < sorted.length; i += 1) {
    let end = i;
    while (end + 1 < sorted.length && sorted[end + 1].score === sorted[i].score) end += 1;
    const averageRank = (i + 1 + end + 1) / 2;
    for (let k = i; k <= end; k += 1) ranks.set(sorted[k].id, averageRank);
    i = end;
  }

  const positives = BENCHMARK.filter((session) => session.kind === "campaign");
  const negatives = BENCHMARK.filter((session) => session.kind !== "campaign");
  const positiveRankSum = positives.reduce((sum, session) => sum + (ranks.get(session.id) ?? 0), 0);

  return (
    (positiveRankSum - (positives.length * (positives.length + 1)) / 2) /
    (positives.length * negatives.length)
  );
}

export const ROC_AUC = rankAuc();

export const PR_CURVE: Metrics[] = (() => {
  const count = Math.round((THRESHOLD_DOMAIN.max - THRESHOLD_DOMAIN.min) / THRESHOLD_DOMAIN.step);
  return Array.from({ length: count + 1 }, (_, index) =>
    metricsAt(Number((THRESHOLD_DOMAIN.min + index * THRESHOLD_DOMAIN.step).toFixed(2))),
  );
})();

export const DEFAULT_METRICS = metricsAt(DEFAULT_THRESHOLD);
