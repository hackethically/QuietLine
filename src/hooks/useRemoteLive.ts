import { useCallback, useEffect, useRef, useState } from "react";
import { idleLiveSnapshot, type LiveSnapshot } from "@/lib/liveEngine";

export type RemoteConnection = "idle" | "connecting" | "open" | "error";

const idleRemoteSnapshot = (): LiveSnapshot => ({
  ...idleLiveSnapshot(),
  source: "backend",
  status: "idle",
});

/**
 * Subscribes the dashboard to a QuietLine backend over Server-Sent Events.
 * The backend owns the risk engine and all provider access. This hook only
 * renders snapshots and posts operator decisions; it never calls a telephony
 * provider directly.
 */
export function useRemoteLive() {
  const [snapshot, setSnapshot] = useState<LiveSnapshot>(idleRemoteSnapshot);
  const [connection, setConnection] = useState<RemoteConnection>("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const sourceRef = useRef<EventSource | null>(null);
  const baseRef = useRef("");
  const keyRef = useRef("");

  const closeStream = useCallback(() => {
    const source = sourceRef.current;
    if (!source) return;
    source.onopen = null;
    source.onerror = null;
    source.close();
    sourceRef.current = null;
  }, []);

  const disconnect = useCallback(() => {
    closeStream();
    baseRef.current = "";
    keyRef.current = "";
    setConnection("idle");
    setError(null);
    setPending(false);
    setSnapshot(idleRemoteSnapshot());
  }, [closeStream]);

  useEffect(() => closeStream, [closeStream]);

  const connect = useCallback(
    (base: string, key: string) => {
      closeStream();
      const clean = base.trim().replace(/\/+$/, "");
      baseRef.current = clean;
      keyRef.current = key.trim();
      setError(null);
      setPending(false);
      setConnection("connecting");
      setSnapshot(idleRemoteSnapshot());

      const url = `${clean}/api/stream${keyRef.current ? `?key=${encodeURIComponent(keyRef.current)}` : ""}`;
      let source: EventSource;
      try {
        source = new EventSource(url);
      } catch {
        setConnection("error");
        setError("That backend URL could not be opened. Check the address and try again.");
        return;
      }
      sourceRef.current = source;

      source.onopen = () => setConnection("open");
      source.addEventListener("snapshot", (event) => {
        try {
          const parsed = JSON.parse((event as MessageEvent).data) as LiveSnapshot;
          setSnapshot({ ...parsed, source: "backend" });
          setConnection("open");
          setError(null);
        } catch {
          setError("The backend sent a snapshot this dashboard could not read.");
        }
      });
      source.onerror = () => {
        setConnection("error");
        setError((previous) =>
          previous ??
          "Cannot reach the backend stream. Check the URL, the operator key and the allowed dashboard origin. If this page is HTTPS, the backend must be HTTPS too.",
        );
      };
    },
    [closeStream],
  );

  const post = useCallback(async (path: string, body: Record<string, unknown>) => {
    if (!baseRef.current) {
      setError("Connect to a backend first.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch(`${baseRef.current}${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(keyRef.current ? { "x-operator-key": keyRef.current } : {}),
        },
        body: JSON.stringify(body),
      });
      const data = (await response.json().catch(() => null)) as
        | (LiveSnapshot & { error?: string })
        | null;
      if (!response.ok) {
        setError(data?.error ?? `The backend refused the request (HTTP ${response.status}).`);
        return;
      }
      if (data) setSnapshot({ ...data, source: "backend" });
      setConnection("open");
      setError(null);
    } catch {
      setError("The backend did not respond. It may be asleep, restarting or unreachable.");
    } finally {
      setPending(false);
    }
  }, []);

  const decide = useCallback(
    (action: "approve" | "decline" | "lift") => post("/api/decisions", { action }),
    [post],
  );
  const resetDemo = useCallback(() => post("/api/demo/reset", {}), [post]);

  return { snapshot, connection, error, pending, connect, disconnect, decide, resetDemo };
}
