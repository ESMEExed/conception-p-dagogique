import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { Carte, EnTete } from "@/components/ui";
import { FormulairePoids } from "./formulaire-poids";
import { ChoixVisibilite } from "@/components/elearning/visibilite";
import { lireReglages } from "@/lib/elearning/regles";

export default async function PageReglages() {
  await exigerRole("admin");
  const supabase = await supabaseServeur();
  const [{ data: criteres }, { data: reglages }] = await Promise.all([
    supabase.from("score_criteres").select("code, libelle, poids").order("ordre"),
    supabase.from("reglages").select("cle, valeur"),
  ]);
  const r = Object.fromEntries((reglages ?? []).map((x) => [x.cle, x.valeur]));
  return (
    <>
      <EnTete titre="Réglages" sousTitre="Paramètres partagés par toute l’équipe." />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Carte>
          <h2 className="mb-2 text-lg font-extrabold">Note de pertinence des idées</h2>
          <p className="mb-4 text-sm text-texte">Pondération des six critères. La somme doit faire 100.</p>
          <FormulairePoids criteres={criteres ?? []} />
        </Carte>
        <div className="space-y-6">
          <Carte>
            <h2 className="mb-2 text-lg font-extrabold">Module E-learning</h2>
            <p className="mb-3 text-sm text-texte">En cours de construction : il reste masqué tant que l’équipe ne l’a pas validé. Le mode « administrateurs » permet de l’essayer sans le montrer aux autres.</p>
            <ChoixVisibilite valeur={lireReglages(r.elearning).visibilite} />
          </Carte>
          <Carte>
            <h2 className="mb-2 text-lg font-extrabold">Codification ESME</h2>
            <p className="mb-3 text-sm text-texte">Codes des formations spécifiques (IA 100X2) : formations en conception à coder, codes déjà pris dans le Tableau de suivi, registre.</p>
            <Link href="/reglages/codes" className="inline-block rounded-xl bg-bleu px-5 py-2 font-bold text-white hover:bg-nuit">Ouvrir la codification</Link>
          </Carte>
          <Carte>
            <h2 className="mb-2 text-lg font-extrabold">Consignes de l’IA (avancé)</h2>
            <p className="mb-3 text-sm text-texte">Textes que l’IA suit dans la conception guidée en 16 étapes (déroulé détaillé et quiz). À ne modifier que si l’équipe a rédigé ses propres consignes.</p>
            <Link href="/reglages/pipeline" className="inline-block rounded-xl bg-bleu px-5 py-2 font-bold text-white hover:bg-nuit">Modifier les consignes</Link>
          </Carte>
          <Carte>
            <h2 className="mb-2 text-lg font-extrabold">Mise en ligne</h2>
            <p className="mb-3 text-sm text-texte">Adresse, base, clé API, veille planifiée, export PDF : ce qui est prêt et ce qui manque.</p>
            <Link href="/reglages/deploiement" className="inline-block rounded-xl border-2 border-bleu px-5 py-2 font-bold text-bleu hover:bg-bleu hover:text-white">État du déploiement</Link>
          </Carte>
          <Carte>
            <h2 className="mb-2 text-lg font-extrabold">Modèles Claude</h2>
            <dl className="text-sm">
              <dt className="font-semibold">Conception <span className="font-normal text-texte">(fiches, idées, déroulé, conception guidée)</span></dt><dd className="mb-2 font-mono">{r.modeles?.conception}</dd>
              <dt className="font-semibold">Tâches courantes <span className="font-normal text-texte">(rédaction des supports, mémos, exercices, veille…)</span></dt><dd className="font-mono">{r.modeles?.courant}</dd>
            </dl>
          </Carte>
          <Carte>
            <h2 className="mb-2 text-lg font-extrabold">Mentions fixes des fiches</h2>
            <dl className="text-sm">
              <dt className="font-semibold">Référente handicap</dt><dd className="mb-2">{r.mentions?.referente_handicap}</dd>
              <dt className="font-semibold">NDA</dt><dd className="mb-2">{r.mentions?.nda} : {r.mentions?.nda_mention}</dd>
              <dt className="font-semibold">Contact</dt><dd>{r.mentions?.contact}</dd>
            </dl>
          </Carte>
        </div>
      </div>
    </>
  );
}
