import type { AgentName } from "@/data/scenarios";

/**
 * Shared chip styling for trace lines in both the live console and the
 * scenario replay. Keeping this in one place stops the two traces from
 * drifting apart visually.
 */
export const AGENT_CHIP_STYLES: Record<AgentName, string> = {
  LISTENER: "border-paper/15 bg-paper/[0.04] text-mist",
  DETECTIVE: "border-lime/25 bg-lime/[0.06] text-lime",
  STRATEGIST: "border-signal/30 bg-signal/[0.08] text-signal",
  GATE: "border-paper/20 bg-paper/[0.06] text-paper",
  HUMAN: "border-lime bg-lime text-ink",
  DISPATCHER: "border-mint/25 bg-mint/[0.06] text-mint",
  SCRIBE: "border-paper/15 bg-transparent text-paper/60",
};
