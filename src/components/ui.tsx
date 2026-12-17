import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { copyText } from "@/lib/browser";
import { cn } from "@/utils/cn";

export function Mark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
      className={cn("h-8 w-8 shrink-0", className)}
    >
      <rect width="32" height="32" rx="9" fill="#FF5B2E" />
      <path
        d="M8 20v-4M12.5 22V10M17 20v-6M21.5 18v-2"
        fill="none"
        stroke="#101A16"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="25" cy="16" r="1.7" fill="#101A16" />
    </svg>
  );
}

export function SectionLabel({
  index,
  children,
  tone = "light",
  className,
}: {
  index: string;
  children: ReactNode;
  tone?: "light" | "dark";
  className?: string;
}) {
  const dark = tone === "dark";
  return (
    <p
      className={cn(
        "eyebrow flex flex-wrap items-center gap-x-2.5 gap-y-1",
        dark ? "text-paper/56" : "text-ink/63",
        className,
      )}
    >
      <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-[1px]", dark ? "bg-lime" : "bg-signal")} />
      <span className={dark ? "text-lime" : "text-ember"}>{index}</span>
      <span aria-hidden="true" className="opacity-40">
        /
      </span>
      <span>{children}</span>
    </p>
  );
}

function markCopied(onResult: ((ok: boolean) => void) | undefined, ok: boolean) {
  onResult?.(ok);
}

export function CopyButton({
  text,
  children,
  onResult,
  tone = "light",
  className,
  ariaLabel,
}: {
  text: string;
  children?: ReactNode;
  onResult?: (ok: boolean) => void;
  tone?: "light" | "dark";
  className?: string;
  ariaLabel?: string;
}) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    },
    [],
  );

  const handleClick = async () => {
    const ok = await copyText(text);
    markCopied(onResult, ok);

    if (ok) {
      setCopied(true);
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
      resetTimer.current = window.setTimeout(() => setCopied(false), 1800);
    }
  };

  // Text buttons use their own visible label as the accessible name; icon-only
  // buttons need an explicit one.
  const accessibleLabel =
    ariaLabel ?? (children === undefined || children === null ? "Copy to clipboard" : undefined);

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={accessibleLabel}
      title={accessibleLabel ?? "Copy to clipboard"}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full border font-mono text-[10px] font-medium uppercase tracking-[0.16em] transition-colors duration-200",
        tone === "dark"
          ? "border-paper/20 text-paper hover:border-paper hover:bg-paper hover:text-ink"
          : "border-ink/15 text-ink hover:border-ink hover:bg-ink hover:text-paper",
        className,
      )}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {children !== undefined ? <span>{children}</span> : null}
    </button>
  );
}
