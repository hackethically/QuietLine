import { ArrowUp } from "lucide-react";
import { Mark } from "@/components/ui";

const FOOTER_LINKS = [
  { href: "#overview", label: "Why this exists" },
  { href: "#pipeline", label: "The pipeline" },
  { href: "#live", label: "Live operations" },
  { href: "#replay", label: "Incident replay" },
  { href: "#evidence", label: "Evidence" },
  { href: "#build", label: "Build notes" },
  { href: "#brief", label: "Project brief" },
] as const;

export default function Footer() {
  return (
    <footer className="relative overflow-hidden bg-ink pb-8 pt-16 text-paper md:pt-20">
      <div aria-hidden="true" className="dark-grid pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 bottom-0 h-[320px] w-[320px] rounded-full bg-signal/10 blur-3xl"
      />

      <div className="shell relative">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <a href="#top" className="inline-flex items-center gap-2.5">
              <Mark className="h-8 w-8" />
              <span className="font-serif text-[2rem] leading-none tracking-[-0.02em] text-paper">
                QuietLine
              </span>
              <span className="sr-only">— back to top</span>
            </a>
            <p className="mt-6 max-w-[18ch] font-serif text-[clamp(2rem,4vw,2.9rem)] leading-[1.02] tracking-[-0.02em] text-paper/90">
              The best answer to noise is <em className="italic text-lime">judgment.</em>
            </p>
            <p className="mt-5 max-w-[46ch] text-[13.5px] leading-[1.8] text-paper/56">
              A defense-in-depth concept for call-bombing, built as a portfolio project about
              agentic AI, evidence, and keeping a human on the trigger.
            </p>
          </div>

          <nav aria-label="Footer" className="lg:col-span-3 lg:col-start-8">
            <p className="eyebrow text-paper/56">Sections</p>
            <ul className="mt-4 space-y-2.5">
              {FOOTER_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="text-[13px] font-medium text-paper/65 transition-colors duration-200 hover:text-paper"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="lg:col-span-2 lg:col-start-11">
            <p className="eyebrow text-paper/56">One rule</p>
            <p className="mt-4 text-[13px] leading-[1.8] text-paper/56">
              No signature,
              <br />
              no action.
            </p>
            <p className="mt-4 font-mono text-[9.5px] uppercase leading-relaxed tracking-[0.14em] text-paper/56">
              Synthetic data only
            </p>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-paper/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-[9.5px] uppercase leading-relaxed tracking-[0.14em] text-paper/56">
            © 2026 QuietLine · A portfolio project
          </p>
          <a
            href="#top"
            className="inline-flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.14em] text-paper/56 transition-colors hover:text-paper"
          >
            Back to top
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <p className="mt-5 max-w-[104ch] text-[11.5px] leading-relaxed text-paper/56">
          No call-bombing service was visited, scraped, or contacted. This site places no calls and
          is not connected to any carrier, dialer, or telephony credential. If you or someone you
          know is being targeted, contact your carrier and local support services.
        </p>
      </div>
    </footer>
  );
}
