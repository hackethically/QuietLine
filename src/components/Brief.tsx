import { useEffect, useRef, useState } from "react";
import { Download, Info } from "lucide-react";
import { CopyButton, SectionLabel } from "@/components/ui";
import {
  CAPTURE_FILENAME,
  PROJECT,
  buildProjectBriefMarkdown,
} from "@/data/brief";
import { downloadText } from "@/lib/browser";

const META = [
  { label: "Role", value: PROJECT.role },
  { label: "Stack", value: PROJECT.stack },
] as const;

export default function Brief() {
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const announceCopy = (ok: boolean, source: string) => {
    setToast(ok ? `${source} copied to clipboard.` : "Copy failed. Select the text and copy it manually.");
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  };

  const handleDownload = () => {
    downloadText(CAPTURE_FILENAME, buildProjectBriefMarkdown());
    setToast("Case study downloaded as Markdown.");
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  };

  return (
    <section
      id="brief"
      aria-labelledby="brief-title"
      className="relative scroll-mt-24 overflow-hidden bg-cream py-20 md:py-28 lg:py-32"
    >
      <div className="shell">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-8">
          <div className="lg:col-span-7">
            <SectionLabel index="07">Project brief</SectionLabel>
            <h2
              id="brief-title"
              className="mt-6 font-serif text-[clamp(2.6rem,5vw,4.35rem)] leading-[0.96] tracking-[-0.025em] text-ink"
            >
              The short version, <em className="italic">ready to paste.</em>
            </h2>
          </div>
          <p className="max-w-[47ch] text-[15px] leading-[1.8] text-ink/65 lg:col-span-5 lg:justify-self-end">
            Every line here describes only what this prototype actually does. Use it in a resume,
            a README or an interview prep note — and keep the honesty line attached when the
            backend is still on the roadmap.
          </p>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-12">
          <div className="flex flex-col gap-5 lg:col-span-5">
            <article className="rounded-[28px] border border-ink/12 bg-paper p-6 md:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="eyebrow text-ink/63">Resume summary</p>
                  <h3 className="mt-3 font-serif text-[2.6rem] leading-none tracking-[-0.02em] text-ink">
                    {PROJECT.name}
                  </h3>
                  <p className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.16em] text-ember">
                    {PROJECT.discipline}
                  </p>
                </div>
                <CopyButton
                  text={PROJECT.summary}
                  onResult={(ok) => announceCopy(ok, "Resume summary")}
                  className="px-3.5 py-2"
                >
                  Copy summary
                </CopyButton>
              </div>

              <p className="mt-5 text-[14px] leading-[1.8] text-ink/70">{PROJECT.summary}</p>

              <dl className="mt-5 grid gap-4 border-t border-ink/10 pt-5 sm:grid-cols-2">
                {META.map((item) => (
                  <div key={item.label}>
                    <dt className="eyebrow text-ink/63">{item.label}</dt>
                    <dd className="mt-1.5 text-[12.5px] leading-relaxed text-ink/65">{item.value}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-ink/10 pt-5">
                <button type="button" className="btn btn-line btn-sm" onClick={handleDownload}>
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download case study (.md)
                </button>
                <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink/63">
                  Summary + bullets + pitch
                </span>
              </div>
            </article>

            <article className="rounded-[28px] bg-ink p-6 text-paper md:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="eyebrow text-lime">60-second interview pitch</p>
                <CopyButton
                  text={PROJECT.pitch}
                  tone="dark"
                  onResult={(ok) => announceCopy(ok, "Interview pitch")}
                  className="px-3.5 py-2"
                >
                  Copy pitch
                </CopyButton>
              </div>
              <p className="mt-5 font-serif text-[1.5rem] leading-[1.35] tracking-[-0.01em] text-paper/90 sm:text-[1.65rem]">
                {PROJECT.pitch}
              </p>
            </article>
          </div>

          <article className="rounded-[28px] border border-ink/12 bg-paper p-6 md:p-7 lg:col-span-7 lg:self-start">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow text-ink/63">Resume bullets</p>
                <h3 className="mt-2 font-serif text-[2rem] leading-none tracking-[-0.015em] text-ink">
                  Seven lines that survive a follow-up.
                </h3>
              </div>
              <CopyButton
                text={PROJECT.bullets.join("\n")}
                onResult={(ok) => announceCopy(ok, "Resume bullets")}
                className="px-3.5 py-2"
              >
                Copy all
              </CopyButton>
            </div>

            <ol className="mt-5 border-t border-ink/10">
              {PROJECT.bullets.map((bullet, index) => (
                <li
                  key={bullet}
                  className="grid grid-cols-[26px_1fr_auto] gap-3 border-b border-ink/10 py-4 last:border-b-0"
                >
                  <span className="pt-0.5 font-mono text-[10px] tracking-[0.08em] text-ink/63">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <p className="text-[13.5px] leading-[1.75] text-ink/75">{bullet}</p>
                  <CopyButton
                    text={bullet}
                    onResult={(ok) => announceCopy(ok, `Bullet ${index + 1}`)}
                    className="h-8 w-8 shrink-0 p-0"
                    ariaLabel={`Copy resume bullet ${index + 1}`}
                  />
                </li>
              ))}
            </ol>

            <div className="mt-5 flex items-start gap-3 rounded-2xl border border-ink/10 bg-cream p-4">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-ember" aria-hidden="true" />
              <p className="text-[12.5px] leading-[1.7] text-ink/63">
                <span className="font-semibold text-ink/80">Honest framing: </span>
                these bullets describe a defense prototype, not a deployed carrier product. The
                default live feed and the replay are synthetic; the optional Twilio adapter is real
                code covered by signed-webhook integration tests, but no production number is
                registered here. Claim production metrics only after you have measured them.
              </p>
            </div>
          </article>
        </div>

        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-6 left-1/2 z-[80] -translate-x-1/2 px-4"
        >
          {toast ? (
            <span className="anim-enter inline-block rounded-full bg-ink px-5 py-3 text-[12px] font-medium text-paper shadow-[0_18px_40px_-16px_rgba(0,0,0,0.5)]">
              {toast}
            </span>
          ) : null}
        </div>
      </div>
    </section>
  );
}
