import { useEffect, useState } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Mark } from "@/components/ui";
import { cn } from "@/utils/cn";

const NAV_ITEMS = [
  { id: "overview", href: "#overview", label: "Why" },
  { id: "pipeline", href: "#pipeline", label: "Pipeline" },
  { id: "live", href: "#live", label: "Live ops" },
  { id: "replay", href: "#replay", label: "Replay" },
  { id: "evidence", href: "#evidence", label: "Evidence" },
  { id: "build", href: "#build", label: "Build notes" },
  { id: "brief", href: "#brief", label: "Brief" },
] as const;

export default function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;

    const sections = NAV_ITEMS.map((item) => document.getElementById(item.id)).filter(
      (element): element is HTMLElement => element !== null,
    );
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActiveId(hit.target.id);
      },
      { rootMargin: "-36% 0px -56% 0px", threshold: 0 },
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b transition-[background-color,border-color,backdrop-filter] duration-300",
        scrolled || menuOpen
          ? "border-ink/10 bg-paper"
          : "border-transparent bg-paper/60 backdrop-blur-sm",
      )}
    >
      <div className="shell flex h-[68px] items-center justify-between gap-4">
        <a
          href="#top"
          className="group flex min-w-0 items-center gap-2.5"
          onClick={() => setMenuOpen(false)}
        >
          <Mark className="h-8 w-8 transition-transform duration-300 group-hover:-rotate-6" />
          <span className="font-serif text-[1.7rem] leading-none tracking-[-0.02em] text-ink">
            QuietLine
          </span>
          <span className="ml-1 hidden border-l border-ink/15 pl-3 font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-ink/63 xl:inline">
            Agentic call defense
            <br />
            Portfolio project
          </span>
          <span className="sr-only">— back to top</span>
        </a>

        <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex xl:gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = activeId === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "relative py-1.5 text-[13px] font-semibold transition-colors duration-200",
                  isActive ? "text-ink" : "text-ink/75 hover:text-ink",
                )}
              >
                {item.label}
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 left-0 h-[2px] w-full bg-signal"
                  />
                ) : null}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <a href="#live" className="btn btn-ink btn-sm hidden sm:inline-flex">
            Open live feed
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <button
            type="button"
            className="icon-btn lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? (
              <X className="h-[18px] w-[18px]" aria-hidden="true" />
            ) : (
              <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <div id="mobile-menu" className="border-t border-ink/10 bg-paper lg:hidden">
          <nav aria-label="Mobile" className="shell flex flex-col py-3">
            {NAV_ITEMS.map((item, index) => (
              <a
                key={item.id}
                href={item.href}
                aria-current={activeId === item.id ? "location" : undefined}
                onClick={() => setMenuOpen(false)}
                className="flex items-center justify-between border-b border-ink/10 py-3.5 font-serif text-[1.65rem] leading-none text-ink"
              >
                {item.label}
                <span className="font-mono text-[10px] tracking-[0.16em] text-ink/63">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </a>
            ))}
            <a
              href="#live"
              onClick={() => setMenuOpen(false)}
              className="btn btn-signal mt-5 mb-3 self-start"
            >
              Watch the live feed
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
