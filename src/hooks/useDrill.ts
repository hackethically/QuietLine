import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getScenario,
  type HumanDecision,
  type Scenario,
  type ScenarioId,
  type TraceLine,
} from "@/data/scenarios";
import { prefersReducedMotion } from "@/lib/browser";

export type DrillPhase =
  | "listening"
  | "correlating"
  | "planning"
  | "awaiting"
  | "executing"
  | "done"
  | "declined";

const INITIAL_SCENARIO: ScenarioId = "flood";

const RUN_PHASES: DrillPhase[] = ["listening", "correlating", "planning"];

function isRunPhase(phase: DrillPhase): boolean {
  return RUN_PHASES.includes(phase);
}

function visibleTraceFor(scenario: Scenario, phase: DrillPhase): TraceLine[] {
  if (phase === "listening") return scenario.trace.filter((entry) => entry.stage === "listening");
  if (phase === "correlating") {
    return scenario.trace.filter(
      (entry) => entry.stage === "listening" || entry.stage === "correlating",
    );
  }
  if (phase === "planning") {
    return scenario.trace.filter((entry) => entry.stage !== "gate");
  }
  if (phase === "awaiting") return scenario.trace;
  if (phase === "executing") {
    return [
      ...scenario.trace,
      ...scenario.approveTrace.filter((entry) => entry.stage === "executing"),
    ];
  }
  if (phase === "done") return [...scenario.trace, ...scenario.approveTrace];
  if (phase === "declined") return [...scenario.trace, ...scenario.declineTrace];
  return scenario.trace;
}

interface DrillState {
  scenarioId: ScenarioId;
  phase: DrillPhase;
  runId: number;
}

/**
 * Deterministic state machine for the browser drill.
 * The initial state is deliberately parked at the human gate so the page is
 * useful on first paint; "watch from the start" replays the animated hand-off.
 */
export function useDrill() {
  const [state, setState] = useState<DrillState>({
    scenarioId: INITIAL_SCENARIO,
    phase: "awaiting",
    runId: 0,
  });
  const [visibleBins, setVisibleBins] = useState(() => getScenario(INITIAL_SCENARIO).values.length);
  const [decision, setDecision] = useState<HumanDecision>(null);

  const timers = useRef<number[]>([]);
  const runCounter = useRef(0);

  const scenario = getScenario(state.scenarioId);
  const { phase, runId, scenarioId } = state;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const clearTimers = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  // Progressively reveal chart bins while the Listener is "streaming".
  useEffect(() => {
    if (phase !== "listening") return;

    const total = scenario.values.length;
    let shown = 0;
    setVisibleBins(0);

    const interval = window.setInterval(() => {
      shown += 1;
      setVisibleBins(Math.min(shown, total));
      if (shown >= total) window.clearInterval(interval);
    }, 92);

    return () => window.clearInterval(interval);
  }, [phase, runId, scenario.values.length]);

  const selectScenario = useCallback(
    (id: ScenarioId) => {
      clearTimers();
      const next = getScenario(id);
      const nextRun = runCounter.current + 1;
      runCounter.current = nextRun;
      setDecision(null);
      setVisibleBins(next.values.length);
      setState({ scenarioId: id, phase: "awaiting", runId: nextRun });
    },
    [clearTimers],
  );

  const startRun = useCallback(
    (id: ScenarioId) => {
      clearTimers();
      const next = getScenario(id);
      const nextRun = runCounter.current + 1;
      runCounter.current = nextRun;
      setDecision(null);

      if (prefersReducedMotion()) {
        setVisibleBins(next.values.length);
        setState({ scenarioId: id, phase: "awaiting", runId: nextRun });
        return;
      }

      setVisibleBins(0);
      setState({ scenarioId: id, phase: "listening", runId: nextRun });

      const schedule: Array<[DrillPhase, number]> = [
        ["correlating", 1900],
        ["planning", 3800],
        ["awaiting", 6000],
      ];

      schedule.forEach(([nextPhase, delay]) => {
        timers.current.push(
          window.setTimeout(() => {
            setState((previous) => {
              if (previous.runId !== nextRun) return previous;
              if (!isRunPhase(previous.phase)) return previous;
              return { ...previous, phase: nextPhase };
            });
          }, delay),
        );
      });
    },
    [clearTimers],
  );

  const replay = useCallback(() => startRun(scenarioId), [startRun, scenarioId]);

  const skipToGate = useCallback(() => {
    if (!isRunPhase(phaseRef.current)) return;
    clearTimers();
    const next = getScenario(scenarioId);
    const nextRun = runCounter.current + 1;
    runCounter.current = nextRun;
    setVisibleBins(next.values.length);
    setState({ scenarioId, phase: "awaiting", runId: nextRun });
  }, [clearTimers, scenarioId]);

  const approve = useCallback(() => {
    if (phaseRef.current !== "awaiting") return;
    clearTimers();
    setDecision("approved");
    const nextRun = runCounter.current + 1;
    runCounter.current = nextRun;
    const reduced = prefersReducedMotion();

    if (reduced) {
      setState({ scenarioId, phase: "done", runId: nextRun });
      return;
    }

    setState({ scenarioId, phase: "executing", runId: nextRun });
    timers.current.push(
      window.setTimeout(() => {
        setState((previous) =>
          previous.runId === nextRun ? { ...previous, phase: "done" } : previous,
        );
      }, 1700),
    );
  }, [clearTimers, scenarioId]);

  const decline = useCallback(() => {
    if (phaseRef.current !== "awaiting") return;
    clearTimers();
    setDecision("declined");
    setState({ scenarioId, phase: "declined", runId: runId + 1 });
  }, [clearTimers, runId, scenarioId]);

  const visibleTrace = useMemo(() => visibleTraceFor(scenario, phase), [scenario, phase]);

  const chartVisibleBins =
    phase === "listening" ? Math.min(visibleBins, scenario.values.length) : scenario.values.length;

  const visibleRisk = phase !== "listening";
  const visiblePlan =
    phase === "planning" ||
    phase === "awaiting" ||
    phase === "executing" ||
    phase === "done" ||
    phase === "declined";

  return {
    scenario,
    phase,
    decision,
    visibleTrace,
    chartVisibleBins,
    visibleRisk,
    visiblePlan,
    canSkip: isRunPhase(phase),
    isDispatching: phase === "executing",
    selectScenario,
    replay,
    skipToGate,
    approve,
    decline,
  };
}
