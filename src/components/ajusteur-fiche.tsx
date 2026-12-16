"use client";

import { useLayoutEffect } from "react";

/**
 * Ajustement automatique du texte, comme dans PowerPoint : chaque cadre [data-ajuster]
 * de la fiche est réduit (au plus de moitié) jusqu'à ce que son contenu tienne dedans.
 * Les cadres restent donc à la même place sur chaque page, quelle que soit la longueur
 * du texte. L'export PDF attend data-fiche-ajustee sur <html>.
 */
export function AjusteurFiche() {
  useLayoutEffect(() => {
    let annule = false;
    const ajuster = () => {
      if (annule) return;
      for (const el of document.querySelectorAll<HTMLElement>("[data-ajuster]")) {
        let echelle = 1;
        const appliquer = () => {
          el.style.transform = echelle < 1 ? `scale(${echelle})` : "";
          el.style.width = `${100 / echelle}%`;
          el.style.height = `${100 / echelle}%`;
        };
        appliquer();
        while (el.scrollHeight > el.clientHeight + 1 && echelle > 0.5) {
          echelle = Math.round((echelle - 0.02) * 100) / 100;
          appliquer();
        }
        el.dataset.echelle = String(echelle);
      }
    };
    ajuster();
    void document.fonts.ready.then(() => {
      ajuster();
      document.documentElement.dataset.ficheAjustee = "1";
    });
    return () => {
      annule = true;
    };
  }, []);
  return null;
}
