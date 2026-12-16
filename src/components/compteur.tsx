"use client";
import { useEffect, useState } from "react";

/** Chiffre qui défile de 0 à sa valeur à l'affichage (immédiat si les animations sont réduites). */
export function Compteur({ valeur, duree = 900 }: { valeur: number; duree?: number }) {
  const [affiche, setAffiche] = useState(valeur);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || valeur === 0) return;
    let image = 0;
    const debut = performance.now();
    const pas = (t: number) => {
      const p = Math.min(1, (t - debut) / duree);
      setAffiche(Math.round(valeur * (1 - Math.pow(1 - p, 3))));
      if (p < 1) image = requestAnimationFrame(pas);
    };
    image = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(image);
  }, [valeur, duree]);
  return <span className="tabular-nums">{affiche}</span>;
}
