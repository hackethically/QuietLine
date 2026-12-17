import Brief from "@/components/Brief";
import Build from "@/components/Build";
import Drill from "@/components/Drill";
import Evidence from "@/components/Evidence";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import LiveOps from "@/components/LiveOps";
import Pipeline from "@/components/Pipeline";
import Problem from "@/components/Problem";

export default function App() {
  return (
    <div id="top" className="min-h-screen bg-paper font-sans text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-[12px] focus:font-semibold focus:text-paper"
      >
        Skip to content
      </a>

      <Header />

      <main id="main">
        <Hero />
        <Problem />
        <Pipeline />
        <LiveOps />
        <Drill />
        <Evidence />
        <Build />
        <Brief />
      </main>

      <Footer />
    </div>
  );
}
