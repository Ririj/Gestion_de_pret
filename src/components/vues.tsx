"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** Compte une lecture quand la publication est restée visible une seconde à l'écran. */
export function Vue({ id, children }: { id: string; children: ReactNode }) {
  const bloc = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const o = new IntersectionObserver(([e]) => {
      clearTimeout(t);
      if (e?.isIntersecting) t = setTimeout(() => { o.disconnect(); void fetch(`/api/publications/${id}`, { method: "POST" }).catch(() => {}); }, 1000);
    }, { threshold: 0.4 });
    if (bloc.current) o.observe(bloc.current);
    return () => { clearTimeout(t); o.disconnect(); };
  }, [id]);
  return <div ref={bloc}>{children}</div>;
}
