"use client";
import { creerElearningAction } from "@/app/(app)/elearning/actions";
import { BoutonAction } from "./commun";

export function BoutonCreerElearning({ programmeId, autre }: { programmeId: string; autre: boolean }) {
  return (
    <BoutonAction action={() => creerElearningAction(programmeId)} attente="Création…">
      {autre ? "Créer un autre e-learning" : "Créer l’e-learning"}
    </BoutonAction>
  );
}
