"use client";

import { useEffect, useRef, useState } from "react";

/** Quando o bloco aparece na tela, ganha a classe "visivel": é ela que dispara as animações no CSS. */
export function useVisivel<T extends Element>(margem = "0px 0px -15% 0px") {
  const ref = useRef<T>(null);
  const [visivel, setVisivel] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisivel(true);
      return;
    }
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setVisivel(true);
          obs.disconnect();
        }
      },
      { rootMargin: margem },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [margem]);
  return [ref, visivel] as const;
}

export function Revelar({ children, className = "", as = "div" }: { children: React.ReactNode; className?: string; as?: "div" | "section" }) {
  const [ref, visivel] = useVisivel<HTMLDivElement>();
  const Tag = as;
  return (
    <Tag ref={ref} className={`revelar ${visivel ? "visivel" : ""} ${className}`}>
      {children}
    </Tag>
  );
}
