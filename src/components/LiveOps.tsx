import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  Download,
  LoaderCircle,
  Pause,
  Play,
  Power,
  PowerOff,
  RotateCcw,
  Server,
  ShieldCheck,
  X,
} from "lucide-react";
import { LiveChart } from "@/components/LiveChart";
import { SectionLabel } from "@/components/ui";
import { riskBand } from "@/data/scenarios";
import { useLiveDrill } from "@/hooks/useLiveDrill";
import { useRemoteLive } from "@/hooks/useRemoteLive";
import { downloadText, prefersReducedMotion } from "@/lib/browser";
import {
  LIVE_FEATURE_WINDOW_SEC,
  LIVE_GATE_RISK,
  LIVE_INCIDENT_PLAN,
  LIVE_TICK_MS,
  formatLiveClock,
  type LiveSnapshot,
} from "@/lib/liveEngine";
import { buildLiveRecord } from "@/lib/report";
import { AGENT_CHIP_STYLES } from "@/lib/traceStyles";
import { cn } from "@/utils/cn";

function LiveStat({
  label,
  value,
  suffix,
}: {
  label: string;
  value: ReactNode;
  suffix?: string;
}) {
  return (
    <div>
      <dt className="font-mono text-[9px] uppercase leading-relaxed tracking-[0.14em] text-paper/70">
        {label}
      </dt>
      <dd className="tnum mt-1.5 font-serif text-[1.8rem] leading-none text-paper">
        {value}
        {suffix ? (
          <span className="ml-1 font-sans text-[10px] font-medium tracking-normal text-paper/70">
            {suffix}
          </span>
        ) : null}
      </dd>
    </div>
  );
}

function statusMeta(snapshot: LiveSnapshot): { label: string; dot: string; live: boolean } {
  if (snapshot.status === "streaming") {
    return snapshot.paused
      ? { label: "Paused", dot: "bg-paper/60", live: false }
      : { label: "Live · listening", dot: "bg-signal", live: true };
  }
  switch (snapshot.status) {
    case "awaiting":
      return { label: "Human decision required", dot: "bg-lime", live: false };
    case "mitigating":
      return { label: "Screening in force", dot: "bg-lime", live: false };
    case "closed-approved":
      return { label: "Closed · action taken", dot: "bg-lime", live: false };
    case "closed-declined":
      return { label: "Closed · monitoring only", dot: "bg-paper/60", live: false };
    default:
      return { label: "Feed idle", dot: "bg-paper/60", live: false };
  }
}

const PLAN_TONE: Record<string, string> = {
  primary: "border-signal/45 bg-signal/[0.07]",
  included: "border-paper/10 bg-paper/[0.02]",
  deferred: "border-paper/10 bg-transparent",
};

const PLAN_LABEL: Record<string, string> = {
  primary: "border-signal/40 text-[#ffbba6]",
  included: "border-lime/25 text-lime/90",
  deferred: "border-paper/15 text-paper/72",
};

type LiveSource = "synthetic" | "backend";

const SOURCE_KEY = "quietline.source";
const URL_KEY = "quietline.backendUrl";
const KEY_KEY = "quietline.operatorKey";

function readStore(storage: "local" | "session", key: string): string | null {
  try {
    const store = storage === "local" ? window.localStorage : window.sessionStorage;
    return store.getItem(key);
  } catch {
    return null;
  }
}

function writeStore(storage: "local" | "session", key: string, value: string): void {
  try {
    const store = storage === "local" ? window.localStorage : window.sessionStorage;
    if (value) store.setItem(key, value);
    else store.removeItem(key);
  } catch {
    /* Persistence is optional (private mode, sandboxed preview frames). */
  }
}

export default function LiveOps() {
  const {
    snapshot: localSnapshot,
    start: startLocal,
    pause: pauseLocal,
    resume: resumeLocal,
    approve: approveLocal,
    decline: declineLocal,
    stop: stopLocal,
  } = useLiveDrill();
  const remote = useRemoteLive();

  const [source, setSource] = useState<LiveSource>(() =>
    readStore("local", SOURCE_KEY) === "backend" ? "backend" : "synthetic",
  );
  const [backendUrl, setBackendUrl] = useState(() => readStore("local", URL_KEY) ?? "");
  const [operatorKey, setOperatorKey] = useState(() => readStore("session", KEY_KEY) ?? "");
  const [urlError, setUrlError] = useState<string | null>(null);

  const isRemote = source === "backend";
  const snapshot = isRemote ? remote.snapshot : localSnapshot;
  const active = snapshot.status !== "idle";
  const isClosed = snapshot.status === "closed-approved" || snapshot.status === "closed-declined";
  const provider = snapshot.provider ?? "browser";
  const isTwilio = isRemote && provider === "twilio";
  const isDemoBackend = isRemote && provider === "demo";
  const gateThreshold = snapshot.threshold ?? LIVE_GATE_RISK;

  const consoleRef = useRef<HTMLDivElement | null>(null);
  const traceRef = useRef<HTMLDivElement | null>(null);
  const autoStarted = useRef(false);

  useEffect(() => {
    writeStore("local", SOURCE_KEY, source);
  }, [source]);
  useEffect(() => {
    writeStore("local", URL_KEY, backendUrl);
  }, [backendUrl]);
  useEffect(() => {
    writeStore("session", KEY_KEY, operatorKey);
  }, [operatorKey]);

  // Synthetic mode starts itself when the console first scrolls into view;
  // reduced-motion visitors get an explicit Start button. Backend mode connects
  // only after a visitor supplies a URL (and the operator key, if required).
  useEffect(() => {
    if (source !== "synthetic" || prefersReducedMotion()) return;
    const node = consoleRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (autoStarted.current) return;
        if (entries.some((entry) => entry.isIntersecting)) {
          autoStarted.current = true;
          startLocal();
          observer.disconnect();
        }
      },
      // Start as soon as the console enters view: on phones the console is
      // taller than the viewport, so a ratio threshold like 0.15 is never met
      // when the visitor lands on the section anchor.
      { threshold: 0.01 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [source, startLocal]);

  useEffect(() => {
    const node = traceRef.current;
    if (!node) return;
    node.scrollTo({
      top: node.scrollHeight,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, [snapshot.trace.length, snapshot.status]);

  const handleSourceChange = (next: LiveSource) => {
    if (next === source) return;
    setUrlError(null);
    if (next === "backend") {
      stopLocal();
      setSource("backend");
      return;
    }
    remote.disconnect();
    stopLocal();
    autoStarted.current = false;
    setSource("synthetic");
  };

  const handleConnect = () => {
    const clean = backendUrl.trim().replace(/\/+$/, "");
    if (!/^https?:\/\/[^\s/]+/i.test(clean)) {
      setUrlError("Enter the full backend URL, including http:// or https://.");
      return;
    }
    if (window.location.protocol === "https:" && clean.startsWith("http://")) {
      setUrlError(
        "This page is served over HTTPS, so the browser blocks an insecure http:// backend. Use an HTTPS backend URL.",
      );
      return;
    }
    setUrlError(null);
    setBackendUrl(clean);
    remote.connect(clean, operatorKey.trim());
  };

  const handleDisconnect = () => {
    setUrlError(null);
    remote.disconnect();
  };

  const start = startLocal;
  const pause = pauseLocal;
  const resume = resumeLocal;
  const approve = () => {
    if (isRemote) void remote.decide("approve");
    else approveLocal();
  };
  const decline = () => {
    if (isRemote) void remote.decide("decline");
    else declineLocal();
  };

  const status: { label: string; dot: string; live: boolean } =
    isRemote && remote.connection !== "open"
      ? remote.connection === "connecting"
        ? { label: "Connecting", dot: "bg-paper/60", live: false }
        : remote.connection === "error"
          ? { label: active ? "Reconnecting" : "Backend unreachable", dot: "bg-paper/60", live: false }
          : { label: "Backend not connected", dot: "bg-paper/60", live: false }
      : statusMeta(snapshot);

  const heading =
    snapshot.status === "idle"
      ? isRemote
        ? "No backend connected."
        : "Feed not started."
      : snapshot.gateAt !== null
        ? "Live flood incident."
        : isRemote && snapshot.callsOnLine === 0
          ? provider === "twilio"
            ? "Waiting for calls."
            : "Waiting for the burst."
          : "Watching line +1.";
  const band = riskBand(snapshot.risk);
  const showPlan = snapshot.gateAt !== null && snapshot.decision !== "declined";
  const recentCalls = snapshot.recentCalls ?? [];
  const windowSeconds = snapshot.binCount * snapshot.binSeconds;
  const clearSeconds =
    snapshot.closedAt !== null && snapshot.mitigationAt !== null
      ? snapshot.closedAt - snapshot.mitigationAt
      : null;
  const binsTotal = snapshot.bins.reduce((total, value) => total + value, 0);

  const chartLabel =
    snapshot.status === "idle"
      ? "Live call volume chart is empty. Start the synthetic stream or connect a backend."
      : `Live call activity from ${
          isRemote
            ? provider === "twilio"
              ? "Twilio webhook metadata"
              : "the backend demo source"
            : "the in-browser synthetic source"
        }: rolling ${windowSeconds}-second window with ${binsTotal} attempts, ring rate ${snapshot.ringRatePerMin} per minute and risk ${snapshot.risk.toFixed(2)}.`;

  const handleDownload = () => {
    downloadText("quietline-live-incident.md", buildLiveRecord(snapshot));
  };

  const restartLabel = isClosed ? "New stream" : "Restart";

  return (
    <section
      id="live"
      aria-labelledby="live-title"
      className="relative scroll-mt-24 overflow-hidden bg-ink py-20 text-paper md:py-28 lg:py-32"
    >
      <div aria-hidden="true" className="dark-grid pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-10 h-[520px] w-[520px] rounded-full bg-signal/10 blur-3xl"
      />

      <div className="shell relative">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-8">
          <div className="lg:col-span-7">
            <SectionLabel index="03" tone="dark">
              Live operations
            </SectionLabel>
            <h2
              id="live-title"
              className="mt-6 font-serif text-[clamp(2.6rem,5vw,4.35rem)] leading-[0.96] tracking-[-0.025em] text-paper"
            >
              Live signal. <em className="italic">Human timing.</em>
            </h2>
          </div>
          <p className="max-w-[48ch] text-[15px] leading-[1.8] text-paper/72 lg:col-span-5 lg:justify-self-end">
            Try it instantly on a synthetic source that runs in this tab, or point the console at a
            QuietLine backend: the backend scores risk server-side, can ingest metadata from your
            own Twilio number, and answers with a press-1 challenge once a human approves. The
            dashboard is the same either way; only the data source changes.
          </p>
        </div>

        <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-paper/12 bg-paper/[0.035] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="eyebrow text-paper/70">Data source</span>
            <div role="group" aria-label="Data source" className="flex flex-wrap gap-1.5">
              <button
                type="button"
                aria-pressed={!isRemote}
                onClick={() => handleSourceChange("synthetic")}
                className={cn(
                  "rounded-full border px-3 py-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em] transition-colors duration-200",
                  !isRemote
                    ? "border-paper bg-paper text-ink"
                    : "border-paper/15 text-paper/75 hover:border-paper/38 hover:text-paper",
                )}
              >
                Synthetic · in-browser
              </button>
              <button
                type="button"
                aria-pressed={isRemote}
                onClick={() => handleSourceChange("backend")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em] transition-colors duration-200",
                  isRemote
                    ? "border-paper bg-paper text-ink"
                    : "border-paper/15 text-paper/75 hover:border-paper/38 hover:text-paper",
                )}
              >
                <Server className="h-3 w-3" aria-hidden="true" />
                Backend · SSE
              </button>
            </div>
          </div>

          {isRemote ? (
            <form
              className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:w-auto lg:flex-1 lg:justify-end"
              onSubmit={(event) => {
                event.preventDefault();
                if (remote.connection === "open" || remote.connection === "connecting") handleDisconnect();
                else handleConnect();
              }}
            >
              <label className="sr-only" htmlFor="backend-url">
                QuietLine backend URL
              </label>
              <input
                id="backend-url"
                name="backend-url"
                type="url"
                inputMode="url"
                autoComplete="url"
                spellCheck={false}
                placeholder="https://your-quietline-backend.onrender.com"
                value={backendUrl}
                disabled={remote.connection === "open" || remote.connection === "connecting"}
                onChange={(event) => {
                  setBackendUrl(event.target.value);
                  setUrlError(null);
                }}
                className="min-w-0 flex-1 rounded-full border border-paper/15 bg-paper/[0.04] px-3.5 py-2 font-mono text-[11px] text-paper placeholder:text-paper/72 focus:border-lime disabled:opacity-60 sm:min-w-[240px]"
              />
              <label className="sr-only" htmlFor="operator-key">
                Operator key
              </label>
              <input
                id="operator-key"
                name="operator-key"
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder="Operator key (if set)"
                value={operatorKey}
                disabled={remote.connection === "open" || remote.connection === "connecting"}
                onChange={(event) => {
                  setOperatorKey(event.target.value);
                  setUrlError(null);
                }}
                className="min-w-0 rounded-full border border-paper/15 bg-paper/[0.04] px-3.5 py-2 font-mono text-[11px] text-paper placeholder:text-paper/72 focus:border-lime disabled:opacity-60 sm:w-48"
              />
              {remote.connection === "open" || remote.connection === "connecting" ? (
                <button
                  type="button"
                  className="btn btn-quiet-dark btn-sm self-start sm:self-auto"
                  onClick={handleDisconnect}
                >
                  <PowerOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Disconnect
                </button>
              ) : (
                <button type="submit" className="btn btn-lime btn-sm self-start sm:self-auto">
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  {remote.connection === "error" ? "Reconnect" : "Connect"}
                </button>
              )}
            </form>
          ) : (
            <p className="max-w-[56ch] text-[12px] leading-relaxed text-paper/70 lg:text-right">
              Default: a synthetic stream runs instantly in this tab. Switch to{" "}
              <span className="text-paper/80">Backend</span> to render server-side snapshots from a
              QuietLine backend fed by your own Twilio number. Metadata only, no audio.
            </p>
          )}
        </div>

        {isRemote && (urlError || remote.error) ? (
          <p
            role="alert"
            className="mt-3 rounded-2xl border border-signal/35 bg-signal/[0.08] px-4 py-3 text-[12px] leading-relaxed text-paper/85"
          >
            {urlError ?? remote.error}
          </p>
        ) : null}

        <div className="mt-6 rounded-[30px] border border-paper/12 bg-[#0A1310] p-2 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.8)] sm:p-3">
          <div
            ref={consoleRef}
            className="rounded-[24px] border border-paper/[0.08] bg-deep/80 p-4 sm:p-5 lg:px-6 lg:py-5"
          >
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex items-center gap-3 px-0.5">
                <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                  {status.live ? (
                    <span className="absolute inline-flex h-full w-full rounded-full bg-signal opacity-50 motion-safe:animate-ping" />
                  ) : null}
                  <span
                    className={cn("relative inline-flex h-2 w-2 rounded-full", status.dot)}
                  />
                </span>
                <span className="eyebrow text-paper/70">Live console</span>
                <span className="hidden font-mono text-[10px] text-paper/70 md:inline">
                  {isRemote
                    ? provider === "twilio"
                      ? " / backend SSE · Twilio webhooks"
                      : isDemoBackend
                        ? " / backend SSE · demo source"
                        : " / backend SSE · server-side engine"
                    : " / synthetic stream · 1× clock"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-2 rounded-full border border-paper/12 bg-paper/[0.04] px-3 py-1.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-paper/75"
                >
                  {status.label}
                </span>
                {active ? (
                  <span className="tnum rounded-full border border-paper/12 px-3 py-1.5 font-mono text-[9.5px] tracking-[0.08em] text-paper/75">
                    T+{formatLiveClock(snapshot.clock)}
                  </span>
                ) : null}
                {!isRemote && snapshot.status === "streaming" ? (
                  <button
                    type="button"
                    className="btn btn-quiet-dark btn-sm"
                    onClick={snapshot.paused ? resume : pause}
                    aria-label={snapshot.paused ? "Resume live stream" : "Pause live stream"}
                  >
                    {snapshot.paused ? (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {snapshot.paused ? "Resume" : "Pause"}
                  </button>
                ) : null}
                {!isRemote && active ? (
                  <button
                    type="button"
                    className="btn btn-quiet-dark btn-sm"
                    onClick={start}
                    aria-label={`${restartLabel} live stream`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    {restartLabel}
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
              <div className="flex min-w-0 flex-col">
                <div className="rounded-2xl border border-paper/10 bg-paper/[0.03] p-4 sm:p-5">
                  <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
                    <div>
                      <p
                        className={cn(
                          "eyebrow",
                          snapshot.status === "streaming" && !snapshot.paused
                            ? "text-signal/90"
                            : "text-paper/72",
                        )}
                      >
                        {snapshot.status === "streaming"
                          ? snapshot.paused
                            ? "Paused"
                            : "Streaming"
                          : snapshot.status === "idle"
                            ? "No live source"
                            : isClosed
                              ? "Session closed"
                              : snapshot.status === "awaiting"
                                ? "At the human gate"
                                : "Screening in force"}
                        {" · "}
                        {LIVE_TICK_MS} ms tick
                      </p>
                      <h3 className="mt-1.5 font-serif text-[1.95rem] leading-none tracking-[-0.015em] text-paper">
                        Incoming calls
                      </h3>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:items-start sm:gap-x-7">
                      <LiveStat label="Calls on line" value={snapshot.callsOnLine} />
                      <LiveStat label="Caller IDs seen" value={snapshot.callerIdsSeen} />
                      <LiveStat
                        label="Ring rate"
                        value={Math.round(snapshot.ringRatePerMin)}
                        suffix="/min"
                      />
                      <LiveStat label="Risk" value={active ? snapshot.risk.toFixed(2) : "—"} />
                    </dl>
                  </div>

                  <div className="mt-4">
                    <LiveChart
                      bins={snapshot.bins}
                      tones={snapshot.binTones}
                      binSeconds={snapshot.binSeconds}
                      baselinePerBin={snapshot.baselinePerBin}
                      markerIndex={snapshot.markerIndex}
                      ariaLabel={chartLabel}
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.12em] text-paper/70">
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-signal" />
                      Unverified or attack
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-paper/40" />
                      Known or screened
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden="true" className="w-4 border-t border-dashed border-paper/38" />
                      Expected {snapshot.baselinePerBin.toFixed(1)}/bin
                    </span>
                    <span className="ml-auto hidden text-paper/70 sm:inline">
                      window {windowSeconds}s · 1 bin = {snapshot.binSeconds}s
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-1 flex-col overflow-hidden rounded-2xl border border-paper/10 bg-[#070E0C]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper/10 px-4 py-3 sm:px-5">
                    <span className="eyebrow text-paper/70">
                      {snapshot.status === "idle"
                        ? "Agent trace · awaiting stream"
                        : isRemote && remote.connection !== "open" && snapshot.status === "streaming"
                          ? "Agent trace · reconnecting"
                          : "Streaming agent trace"}
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-paper/70">
                      {snapshot.trace.length} events
                    </span>
                  </div>

                  <div
                    ref={traceRef}
                    role="log"
                    aria-live="off"
                    aria-label="Live synthetic agent trace"
                    tabIndex={0}
                    className="trace-scroll h-[264px] overflow-y-auto px-4 py-4 sm:px-5 lg:h-auto lg:min-h-[300px] lg:flex-1"
                  >
                    {snapshot.trace.length === 0 ? (
                      <p className="font-mono text-[11px] leading-relaxed text-paper/70">
                        No events yet. The stream opens when you start the feed.
                      </p>
                    ) : (
                      <ol className="space-y-3.5">
                        {snapshot.trace.map((entry) => (
                          <li
                            key={entry.id}
                            className="flex flex-col gap-1 sm:flex-row sm:gap-3"
                          >
                            <div className="flex shrink-0 items-center gap-2 sm:w-[158px] sm:items-start">
                              <span className="tnum w-[62px] shrink-0 font-mono text-[9.5px] leading-5 text-paper/70">
                                T+{formatLiveClock(entry.at)}
                              </span>
                              <span
                                className={cn(
                                  "inline-flex rounded border px-1.5 py-0.5 font-mono text-[8.5px] font-medium leading-[1.35] tracking-[0.1em]",
                                  AGENT_CHIP_STYLES[entry.agent],
                                )}
                              >
                                {entry.agent}
                              </span>
                            </div>
                            <p className="text-[12px] leading-[1.65] text-paper/75 sm:pt-0.5">
                              {entry.text}
                            </p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>

                <div className="mt-4 overflow-hidden rounded-2xl border border-paper/10 bg-[#070E0C]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper/10 px-4 py-3 sm:px-5">
                    <span className="eyebrow text-paper/75">Call review · masked metadata</span>
                    <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-paper/75">
                      {recentCalls.length} recent
                    </span>
                  </div>

                  {recentCalls.length === 0 ? (
                    <p className="px-4 py-5 text-[12px] leading-relaxed text-paper/75 sm:px-5">
                      {isRemote
                        ? "No calls yet. When someone dials your Twilio number, each call appears here as masked metadata: arrival time, duration and how it was handled. No audio is shown or stored."
                        : "No calls yet. Start the feed; synthetic calls will appear here as they arrive."}
                    </p>
                  ) : (
                    <div
                      className="overflow-x-auto"
                      role="region"
                      aria-label="Recent calls, scroll horizontally to see every column"
                      tabIndex={0}
                    >
                      <table className="w-full min-w-[430px] border-collapse text-left">
                        <caption className="sr-only">
                          Most recent calls, newest first. Caller IDs are masked; no audio is stored.
                        </caption>
                        <thead>
                          <tr className="font-mono text-[9px] uppercase tracking-[0.12em] text-paper/75">
                            <th scope="col" className="px-4 py-2.5 font-medium sm:px-5">Time</th>
                            <th scope="col" className="px-3 py-2.5 font-medium">Caller (masked)</th>
                            <th scope="col" className="px-3 py-2.5 font-medium">Duration</th>
                            <th scope="col" className="px-4 py-2.5 font-medium sm:px-5">Handling</th>
                          </tr>
                        </thead>
                        <tbody>
                          {recentCalls.map((call, index) => (
                            <tr
                              key={`${call.at}-${call.caller}-${call.status}-${index}`}
                              className="border-t border-paper/10 text-[12px] text-paper/85"
                            >
                              <td className="tnum whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-paper/75 sm:px-5">
                                T+{formatLiveClock(call.at)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px]">
                                {call.caller}
                              </td>
                              <td className="tnum whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-paper/75">
                                {call.durationSec === null ? "—" : `${call.durationSec}s`}
                              </td>
                              <td className="whitespace-nowrap px-4 py-2.5 sm:px-5">
                                <span
                                  className={cn(
                                    "inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.1em]",
                                    call.handling === "challenged"
                                      ? "border-lime/40 bg-lime/[0.08] text-[#e9fbb4]"
                                      : "border-paper/20 text-paper/85",
                                  )}
                                >
                                  {call.handling === "challenged"
                                    ? "Challenged"
                                    : call.handling === "dialed"
                                      ? "Dialed"
                                      : "Rang line"}
                                </span>
                                {call.known && !call.verified ? (
                                  <span className="ml-1.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-paper/75">
                                    known
                                  </span>
                                ) : null}
                                {call.verified ? (
                                  <span className="ml-1.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-[#e9fbb4]">
                                    press-1 verified
                                  </span>
                                ) : null}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <p className="border-t border-paper/10 px-4 py-2.5 text-[10.5px] leading-relaxed text-paper/75 sm:px-5">
                    Metadata only: arrival time, masked caller, duration and handling. No audio or
                    transcript is stored.
                  </p>
                </div>
              </div>

              <aside
                aria-label="Live incident file"
                className="flex min-w-0 flex-col rounded-2xl border border-paper/10 bg-paper/[0.035] p-5 sm:p-6"
              >
                <div className="flex items-start justify-between gap-4 border-b border-paper/10 pb-4">
                  <div>
                    <p className="eyebrow text-paper/70">Live incident file</p>
                    <p className="mt-1 font-mono text-[10px] tracking-[0.08em] text-paper/75">
                      {snapshot.incidentId ?? "monitoring"}
                    </p>
                  </div>
                  <span className="rounded-full border border-paper/15 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-paper/70">
                    {isRemote
                      ? isTwilio
                        ? "Twilio · metadata"
                        : snapshot.status === "idle"
                          ? "Backend · SSE"
                          : "Server · engine"
                      : "Synthetic"}
                  </span>
                </div>

                {snapshot.status === "idle" ? (
                  <div className="mt-5">
                    <h3 className="font-serif text-[2rem] leading-[0.98] tracking-[-0.015em] text-paper">
                      {heading}
                    </h3>
                    <p className="mt-3 text-[12.5px] leading-relaxed text-paper/72">
                      {isRemote
                        ? "Connect to your QuietLine backend with the form above. The backend holds the risk engine and answers your provider's call webhooks; this dashboard only renders its SSE snapshots."
                        : "Start the stream to watch a synthetic burst campaign hit line +1 in real time, and to see how the relay handles it."}
                    </p>
                    <ul className="mt-5 space-y-2.5 border-t border-paper/10 pt-5">
                      {(isRemote
                        ? [
                            "Backend mode subscribes to the server over SSE. The dashboard never calls a carrier directly.",
                            "Twilio Voice webhooks supply caller number, time, duration and status. Audio is never requested.",
                            "Screening stays off until an operator approves it, and then lifts automatically at the end of the TTL.",
                          ]
                        : [
                            "Calls arrive at a one-times clock. Nothing is pre-recorded.",
                            "Risk re-scores on every tick. The gate opens on evidence, not on a script.",
                            "No containment runs until a human signs.",
                          ]
                      ).map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <span
                            aria-hidden="true"
                            className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-lime"
                          />
                          <span className="text-[12px] leading-relaxed text-paper/72">{item}</span>
                        </li>
                      ))}
                    </ul>
                    {isRemote ? (
                      <p className="mt-6 rounded-xl border border-dashed border-paper/15 p-4 text-[11.5px] leading-relaxed text-paper/72">
                        Set the backend URL above, press <span className="text-paper/80">Connect</span>,
                        then call your Twilio number (or let the backend&rsquo;s demo burst arrive).
                        Nothing in this tab places or routes calls.
                      </p>
                    ) : (
                      <>
                        <button type="button" className="btn btn-lime mt-6 w-full" onClick={start}>
                          <Play className="h-4 w-4" aria-hidden="true" />
                          Start live feed
                        </button>
                        <p className="mt-3 text-[11px] leading-relaxed text-paper/70">
                          Browser-side simulation · 1× clock · {LIVE_TICK_MS} ms tick · no real
                          calls.
                        </p>
                      </>
                    )}
                  </div>
                ) : (
                  <>
                    <h3 className="mt-5 font-serif text-[2rem] leading-[0.98] tracking-[-0.015em] text-paper">
                      {heading}
                    </h3>
                    <p className="mt-2 text-[12.5px] leading-relaxed text-paper/72">
                      {isRemote
                        ? isTwilio
                          ? "One line you own, masked. Caller number, time, duration and status arrive from Twilio Voice webhooks; audio is never requested or stored."
                          : "One masked line. The backend's demo generator is feeding synthetic call metadata into the server-side risk engine."
                        : "One personal line, masked. Synthetic calls arrive on a one-times clock; only metadata is modeled."}
                    </p>

                    <div className="mt-5">
                      <div className="flex items-end justify-between gap-4">
                        <div>
                          <p className="eyebrow text-paper/70">Campaign risk</p>
                          <p className="mt-1 font-serif text-[3.3rem] leading-[0.85] text-paper">
                            {snapshot.risk.toFixed(2)}
                            <span className="ml-2 font-sans text-[10px] font-medium tracking-normal text-paper/70">
                              / 1.00
                            </span>
                          </p>
                        </div>
                        <span
                          className={cn(
                            "rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em]",
                            band === "High"
                              ? "border-signal/40 bg-signal/10 text-signal"
                              : "border-lime/30 bg-lime/[0.06] text-lime",
                          )}
                        >
                          {band} risk
                        </span>
                      </div>

                      <div className="relative mt-4 h-1.5 rounded-full bg-paper/10">
                        <div
                          className="absolute inset-y-0 left-0 rounded-full bg-signal"
                          style={{ width: `${Math.min(100, snapshot.risk * 100)}%` }}
                        />
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-0 w-px bg-deep"
                          style={{ left: "50%" }}
                        />
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-0 w-px bg-deep"
                          style={{ left: `${gateThreshold * 100}%` }}
                        />
                      </div>
                      <div className="mt-2 flex justify-between font-mono text-[9px] uppercase tracking-[0.12em] text-paper/70">
                        <span>Watch</span>
                        <span>Challenge</span>
                        <span>Contain</span>
                      </div>
                    </div>

                    <div className="mt-6">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="eyebrow text-paper/70">What the evidence says</p>
                        <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-paper/70">
                          points / 100
                        </span>
                      </div>
                      {snapshot.evidence.length === 0 ? (
                        <p className="mt-3 border-t border-paper/10 pt-3 text-[12px] leading-relaxed text-paper/72">
                          No signals above threshold yet. Baseline looks normal.
                        </p>
                      ) : (
                        <ul className="mt-2.5 border-t border-paper/10">
                          {snapshot.evidence.map((item) => (
                            <li
                              key={item.label}
                              className="flex gap-3 border-b border-paper/10 py-2.5 last:border-b-0"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="text-[12.5px] font-semibold leading-snug text-paper/90">
                                    {item.label}
                                  </span>
                                  <span className="shrink-0 font-mono text-[10px] text-signal">
                                    +{item.points}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11.5px] leading-snug text-paper/70">
                                  {item.detail}
                                </p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {showPlan ? (
                      <div className="anim-enter mt-6">
                        <p className="eyebrow text-paper/70">Smallest useful response</p>
                        <div className="mt-3 space-y-2.5">
                          {LIVE_INCIDENT_PLAN.map((step) => (
                            <div
                              key={step.title}
                              className={cn("rounded-xl border p-3.5", PLAN_TONE[step.tone])}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h4 className="text-[13px] font-semibold leading-snug text-paper/90">
                                  {step.title}
                                </h4>
                                <span
                                  className={cn(
                                    "rounded-full border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.12em]",
                                    PLAN_LABEL[step.tone],
                                  )}
                                >
                                  {step.label}
                                </span>
                              </div>
                              <p className="mt-1.5 text-[11.5px] leading-[1.65] text-paper/72">
                                {step.detail}
                              </p>
                            </div>
                          ))}
                        </div>

                        <p className="mt-4 text-[11.5px] leading-relaxed text-paper/72">
                          <span className="font-medium text-paper/75">Refused by policy: </span>
                          Blanket block by caller ID. Two expected callers share those prefixes.
                        </p>

                        <figure className="mt-5 border-l border-paper/15 pl-4">
                          <blockquote className="font-serif text-[1.2rem] italic leading-snug text-paper/75">
                            &ldquo;A known caller keeps their lane. That is the point.&rdquo;
                          </blockquote>
                          <figcaption className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-paper/70">
                            Design note
                          </figcaption>
                        </figure>
                      </div>
                    ) : null}

                    <div className="mt-6 border-t border-paper/10 pt-5">
                      {snapshot.status === "streaming" ? (
                        <div className="anim-enter">
                          <p className="eyebrow text-paper/70">Guarding the gate</p>
                          <p className="mt-2 font-serif text-[1.55rem] leading-[1.05] text-paper">
                            {isRemote
                              ? isTwilio
                                ? "Listening on your Twilio number."
                                : "Connected to the backend demo source."
                              : "The relay is watching. The gate is shut."}
                          </p>
                          <p className="mt-3 text-[12px] leading-relaxed text-paper/72">
                            {isRemote
                              ? `${
                                  isTwilio
                                    ? "Call your Twilio number to send call metadata to the backend. "
                                    : "The backend is generating a synthetic burst. "
                                }The risk engine runs server-side and the gate opens at ${gateThreshold.toFixed(2)}; a human signature is still required before any screening is armed.`
                              : `No external action can run before the risk gate trips at ${gateThreshold.toFixed(2)} and a human signs. The feed keeps moving in the meantime.`}
                            {isTwilio && snapshot.protectedDestinationConfigured === false
                              ? " No protected destination is configured yet, so verified callers cannot be bridged."
                              : ""}
                          </p>
                        </div>
                      ) : null}

                      {snapshot.status === "awaiting" ? (
                        <div className="anim-enter">
                          <p className="eyebrow text-lime">Your call</p>
                          <p className="mt-2 font-serif text-[1.6rem] leading-[1.05] text-paper">
                            Nothing moves without a signature.
                          </p>
                          <p className="mt-2 text-[12px] leading-relaxed text-paper/72">
                            Risk is {snapshot.risk.toFixed(2)}. The feed keeps running while you
                            decide; the plan is fixed to the evidence at the gate.
                          </p>
                          <div className="mt-4 flex flex-col gap-2">
                            <button
                              type="button"
                              className="btn btn-lime w-full"
                              onClick={approve}
                              disabled={isRemote && remote.pending}
                            >
                              <Check className="h-4 w-4" aria-hidden="true" />
                              Approve plan
                            </button>
                            <button
                              type="button"
                              className="btn btn-quiet-dark w-full"
                              onClick={decline}
                              disabled={isRemote && remote.pending}
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                              Decline · keep monitoring
                            </button>
                          </div>
                          <p className="mt-3 text-[11px] leading-relaxed text-paper/70">
                            {isRemote
                              ? "Without a decision nothing is armed. Approving tells the backend to challenge unknown callers until the screening TTL ends."
                              : "Timeout means keep monitoring. This is a simulation; no real calls are placed, screened or reported."}
                          </p>
                        </div>
                      ) : null}

                      {snapshot.status === "mitigating" ? (
                        <div className="anim-enter">
                          <p className="eyebrow text-lime">Screening in force</p>
                          <p className="mt-2 flex items-start gap-2.5 font-serif text-[1.5rem] leading-tight text-paper">
                            <LoaderCircle
                              className="mt-1 h-4 w-4 shrink-0 text-lime motion-safe:animate-spin"
                              aria-hidden="true"
                            />
                            {isRemote
                              ? "Approved scope is armed server-side."
                              : "Applying the approved scope."}
                          </p>
                          <p className="mt-3 text-[12px] leading-relaxed text-paper/72">
                            {isRemote
                              ? `Unknown callers are being challenged with a "press 1 to continue" prompt and known callers keep ringing. The backend lifts screening when the ${snapshot.screeningTtlSeconds} s TTL ends, or when you lift it.`
                              : `Unknown callers are being challenged and known callers keep ringing. The score clears only when the ${LIVE_FEATURE_WINDOW_SEC} s window no longer contains the burst.`}
                          </p>
                          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-paper/10 pt-4">
                            {isRemote ? (
                              <LiveStat
                                label="Screening TTL left"
                                value={
                                  snapshot.screeningRemainingSeconds === null ||
                                  snapshot.screeningRemainingSeconds === undefined
                                    ? "—"
                                    : snapshot.screeningRemainingSeconds
                                }
                                suffix="s"
                              />
                            ) : (
                              <LiveStat
                                label="Seconds since approval"
                                value={
                                  snapshot.mitigationAt === null
                                    ? "0.0"
                                    : Math.max(0, snapshot.clock - snapshot.mitigationAt).toFixed(1)
                                }
                              />
                            )}
                            <LiveStat label="Unknown challenged" value={snapshot.challenged} />
                          </dl>
                          {isRemote && snapshot.canLiftScreening ? (
                            <button
                              type="button"
                              className="btn btn-quiet-dark btn-sm mt-4"
                              onClick={() => void remote.decide("lift")}
                              disabled={remote.pending}
                            >
                              Lift screening now
                            </button>
                          ) : null}
                        </div>
                      ) : null}

                      {snapshot.status === "closed-approved" ? (
                        <div className="anim-enter">
                          <div className="rounded-xl border border-lime/25 bg-lime/[0.06] p-4">
                            <p className="eyebrow text-lime">Closed · action taken</p>
                            <p className="mt-2 flex items-start gap-2.5 font-serif text-[1.45rem] leading-tight text-paper">
                              <ShieldCheck
                                className="mt-0.5 h-5 w-5 shrink-0 text-lime"
                                aria-hidden="true"
                              />
                              <span>{snapshot.outcome}</span>
                            </p>
                            <p className="mt-3 text-[11.5px] leading-relaxed text-paper/72">
                              {isRemote
                                ? `Human approval recorded. The backend armed the signed scope, challenged unknown callers until the ${snapshot.screeningTtlSeconds} s TTL ended, and never requested or stored call audio.`
                                : `Human approval recorded, only the signed scope executed, and screening auto-expires after ${snapshot.screeningTtlSeconds} s. No call content was touched.`}
                            </p>
                          </div>

                          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3">
                            <LiveStat
                              label="Detection"
                              value={
                                snapshot.detectionSeconds === null
                                  ? "—"
                                  : snapshot.detectionSeconds.toFixed(1)
                              }
                              suffix="s"
                            />
                            <LiveStat
                              label={isRemote ? "Screening lasted" : "Window cleared"}
                              value={clearSeconds === null ? "—" : clearSeconds.toFixed(1)}
                              suffix="s"
                            />
                            <LiveStat
                              label="Peak ring rate"
                              value={snapshot.peakRatePerMin}
                              suffix="/min"
                            />
                            <LiveStat
                              label="Final ring rate"
                              value={snapshot.finalRingRatePerMin ?? "—"}
                              suffix="/min"
                            />
                          </dl>

                          <div className="mt-4 flex flex-col gap-2.5">
                            <button
                              type="button"
                              className="btn btn-lime w-full"
                              onClick={handleDownload}
                            >
                              <Download className="h-4 w-4" aria-hidden="true" />
                              Download incident record
                            </button>
                            {isRemote ? (
                              isDemoBackend ? (
                                <button
                                  type="button"
                                  onClick={() => void remote.resetDemo()}
                                  disabled={remote.pending}
                                  className="inline-flex items-center justify-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-paper/70 underline decoration-paper/25 underline-offset-4 transition-colors hover:text-paper disabled:opacity-50"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  New demo run
                                </button>
                              ) : null
                            ) : (
                              <button
                                type="button"
                                onClick={start}
                                className="inline-flex items-center justify-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-paper/70 underline decoration-paper/25 underline-offset-4 transition-colors hover:text-paper"
                              >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                Run a new stream
                              </button>
                            )}
                          </div>
                        </div>
                      ) : null}

                      {snapshot.status === "closed-declined" ? (
                        <div className="anim-enter">
                          <div className="rounded-xl border border-paper/15 bg-paper/[0.03] p-4">
                            <p className="eyebrow text-paper/72">Closed · monitoring only</p>
                            <p className="mt-2 flex items-start gap-2.5 font-serif text-[1.45rem] leading-tight text-paper">
                              <X
                                className="mt-1 h-4 w-4 shrink-0 text-paper/72"
                                aria-hidden="true"
                              />
                              <span>{snapshot.outcome}</span>
                            </p>
                            <p className="mt-3 text-[11.5px] leading-relaxed text-paper/72">
                              {isRemote
                                ? "The backend applied no challenge, allowlist or routing change. The declined decision is recorded; the next window re-scores the line."
                                : "The operator declined. No challenge, allowlist or carrier action was applied. The decision itself is part of the record."}
                            </p>
                          </div>

                          <div className="mt-4 flex flex-col gap-2.5">
                            <button
                              type="button"
                              className="btn btn-quiet-dark w-full"
                              onClick={handleDownload}
                            >
                              <Download className="h-4 w-4" aria-hidden="true" />
                              Download incident record
                            </button>
                            {isRemote ? (
                              isDemoBackend ? (
                                <button
                                  type="button"
                                  onClick={() => void remote.resetDemo()}
                                  disabled={remote.pending}
                                  className="inline-flex items-center justify-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-paper/70 underline decoration-paper/25 underline-offset-4 transition-colors hover:text-paper disabled:opacity-50"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  New demo run
                                </button>
                              ) : null
                            ) : (
                              <button
                                type="button"
                                onClick={start}
                                className="inline-flex items-center justify-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-paper/70 underline decoration-paper/25 underline-offset-4 transition-colors hover:text-paper"
                              >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                Run a new stream
                              </button>
                            )}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </>
                )}
              </aside>
            </div>
          </div>
        </div>

        <p className="mt-5 font-mono text-[10px] uppercase leading-relaxed tracking-[0.14em] text-paper/70">
          {isRemote
            ? `Backend SSE · ${isTwilio ? "Twilio Voice webhook metadata" : isDemoBackend ? "server-side demo generator" : "server-side risk engine"} · no audio requested or stored · screening is time-boxed and needs operator approval`
            : `In-browser synthetic stream · 1× clock, ${LIVE_TICK_MS} ms tick · switch the data source to render a server-side backend fed by Twilio webhooks · approval is required before any action`}
        </p>
      </div>
    </section>
  );
}
