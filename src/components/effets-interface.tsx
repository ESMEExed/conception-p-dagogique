"use client";
import { useEffect } from "react";

/** Effets d'interface globaux : le halo des cartes cliquables suit la souris. */
export function EffetsInterface() {
  useEffect(() => {
    const suivre = (e: PointerEvent) => {
      const carte = (e.target as Element | null)?.closest?.(".carte-survol") as HTMLElement | null;
      if (!carte) return;
      const r = carte.getBoundingClientRect();
      carte.style.setProperty("--mx", `${e.clientX - r.left}px`);
      carte.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    document.addEventListener("pointermove", suivre, { passive: true });
    return () => document.removeEventListener("pointermove", suivre);
  }, []);
  return null;
}
