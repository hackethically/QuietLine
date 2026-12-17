import { useCallback, useEffect, useRef, useState } from "react";
import {
  LiveEngine,
  LIVE_TICK_MS,
  idleLiveSnapshot,
  type LiveSnapshot,
} from "@/lib/liveEngine";

function isClosed(snapshot: LiveSnapshot): boolean {
  return snapshot.status === "closed-approved" || snapshot.status === "closed-declined";
}

/**
 * Drives the real-time console. The engine owns the simulation clock; React
 * only receives immutable snapshots, so the UI never reaches into engine state.
 */
export function useLiveDrill() {
  const [snapshot, setSnapshot] = useState<LiveSnapshot>(idleLiveSnapshot);
  const engineRef = useRef<LiveEngine | null>(null);
  const loopRef = useRef<number | null>(null);

  const stopLoop = useCallback(() => {
    if (loopRef.current !== null) {
      window.clearInterval(loopRef.current);
      loopRef.current = null;
    }
  }, []);

  useEffect(() => stopLoop, [stopLoop]);

  const start = useCallback(() => {
    stopLoop();

    const engine = new LiveEngine(performance.now());
    engineRef.current = engine;
    setSnapshot(engine.getSnapshot());

    loopRef.current = window.setInterval(() => {
      const current = engineRef.current;
      if (!current) return;
      const next = current.tick(performance.now());
      setSnapshot(next);
      if (isClosed(next)) stopLoop();
    }, LIVE_TICK_MS);
  }, [stopLoop]);

  const pause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.pause();
    setSnapshot(engine.getSnapshot());
  }, []);

  const resume = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.resume(performance.now());
    setSnapshot(engine.getSnapshot());
  }, []);

  const approve = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.resume(performance.now());
    const next = engine.approve();
    setSnapshot(next);
    if (isClosed(next)) stopLoop();
  }, [stopLoop]);

  const decline = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = engine.decline();
    setSnapshot(next);
    if (isClosed(next)) stopLoop();
  }, [stopLoop]);

  const stop = useCallback(() => {
    stopLoop();
    engineRef.current = null;
    setSnapshot(idleLiveSnapshot());
  }, [stopLoop]);

  return { snapshot, start, pause, resume, approve, decline, stop };
}
