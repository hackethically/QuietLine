import { useEffect, useRef, useState } from "react";

/**
 * Measures an element's content width so SVG charts can draw at real pixel
 * dimensions (crisp text at any viewport size) rather than scaling a fixed viewBox.
 */
export function useMeasureWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const update = () => {
      const next = element.getBoundingClientRect().width;
      setWidth((previous) => (Math.abs(previous - next) > 0.5 ? next : previous));
    };

    update();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(update);
      observer.observe(element);
    }

    window.addEventListener("resize", update);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  return [ref, width] as const;
}
