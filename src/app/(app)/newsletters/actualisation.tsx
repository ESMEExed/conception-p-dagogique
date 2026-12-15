"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Recharge la page toutes les 5 secondes tant qu'un numéro est en cours de rédaction. */
export function Actualisation({ actif }: { actif: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!actif) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [actif, router]);
  return null;
}
