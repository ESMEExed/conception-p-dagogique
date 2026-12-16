import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche } from "@/lib/programmes";
import { peutEditer } from "@/lib/edition";
import { SECTIONS } from "@/lib/fiche/schema";
import { controler } from "@/lib/fiche/regles";
import { AIDES_SECTIONS, LIBELLES_SECTIONS, versTexte } from "@/lib/fiche/texte";
import { ACTIONS_IA } from "@/lib/ia/reecrire-section";
import { iaConfiguree } from "@/lib/ia/client";
import { Carte, EnTete, LIBELLES_STATUTS, Pastille } from "@/components/ui";
import { EditeurSection, type Commentaire, type Proposition } from "./editeur-section";
import { EditeurEnTete } from "./editeur-en-tete";

// Une réécriture IA peut prendre jusqu'à une minute.
export const maxDuration = 120;

const date = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(iso));

export default async function PageEditeur({ params, searchParams }: PageProps<"/programmes/[id]/editer">) {
  const profil = await exigerRole();
  const { id } = await params;
  const { rubrique, mode } = await searchParams;
  const supabase = await supabaseServeur();
  const p = await chargerFiche(supabase, id);
  if (!p?.fiche) notFound();
  const fiche = p.fiche;

  const idsSections = Object.values(p.sections).map((s) => s.id);
  const [editable, { data: commentaires }, { data: propositions }] = await Promise.all([
    peutEditer(supabase, id),
    supabase
      .from("commentaires")
      .select("id, section_id, parent_id, contenu, resolu, created_at, profils(nom)")
      .eq("programme_id", id)
      .order("created_at"),
    supabase
      .from("ia_propositions")
      .select("id, section_id, action, avant, apres, created_at")
      .in("section_id", idsSections)
      .eq("statut", "propose")
      .order("created_at", { ascending: false }),
  ]);

  const parSection = (sectionId: string): Commentaire[] =>
    (commentaires ?? [])
      .filter((c) => c.section_id === sectionId)
      .map((c) => ({
        id: c.id,
        parent_id: c.parent_id,
        contenu: c.contenu,
        resolu: c.resolu,
        date: date(c.created_at),
        auteur: (c.profils as unknown as { nom: string } | null)?.nom || "Équipe pédagogique",
      }));

  const enAttente = (sectionId: string, type: (typeof SECTIONS)[number]): Proposition | null => {
    const pr = propositions?.find((x) => x.section_id === sectionId);
    if (!pr) return null;
    const apres = pr.apres as { valeur: unknown; explication?: string };
    return {
      id: pr.id,
      action: pr.action,
      avant: versTexte(type, (pr.avant as { valeur: unknown }).valeur),
      apres: versTexte(type, apres.valeur),
      explication: apres.explication ?? "",
    };
  };

  const alertes = controler(fiche);
  const peutCommenter = profil.role !== "lecteur";

  return (
    <>
      <EnTete
        titre={`Modifier la fiche ${p.ref ?? ""} rubrique par rubrique`.replace("  ", " ")}
        sousTitre="Pour chaque rubrique : tapez le texte vous-même, ou faites-le reformuler par l’IA. L’IA propose, vous décidez : rien n’est appliqué sans votre accord. Chaque enregistrement crée une version."
        actions={
          <div className="flex gap-3 text-sm font-semibold">
            <Link href={`/programmes/${id}`} className="text-bleu underline">Voir la fiche</Link>
            <Link href={`/programmes/${id}/versions`} className="text-bleu underline">Versions (v{p.versionCourante})</Link>
          </div>
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Pastille ton={p.statut === "publie" ? "bleu" : "gris"}>{LIBELLES_STATUTS[p.statut]}</Pastille>
        {!editable && <p className="text-sm font-semibold text-framboise-fonce">Lecture seule : ce programme n’est pas modifiable par vous dans son état actuel.</p>}
      </div>

      {alertes.length > 0 && (
        <Carte className="mb-6 border-l-8 border-framboise">
          <h2 className="font-extrabold text-bleu">Contrôle des règles ESME</h2>
          <ul className="mt-1 space-y-1 text-sm" data-testid="alertes">
            {alertes.map((a, i) => (
              <li key={i}><strong className={a.niveau === "bloquant" ? "text-framboise-fonce" : "text-bleu"}>{a.niveau === "bloquant" ? "À corriger" : "À vérifier"}</strong> {a.message}</li>
            ))}
          </ul>
        </Carte>
      )}

      {editable && (
        <Carte className="mb-6">
          <EditeurEnTete
            programmeId={id}
            titre={fiche.titre}
            duree={fiche.duree_jours}
            modalite={fiche.modalite}
            catalogue={fiche.catalogue}
            dispositifs={fiche.dispositifs}
          />
        </Carte>
      )}

      <div className="space-y-5">
        {SECTIONS.map((type) => {
          const meta = p.sections[type];
          if (!meta) return null;
          return (
            <EditeurSection
              key={`${type}-${meta.maj}`}
              programmeId={id}
              type={type}
              sectionId={meta.id}
              libelle={LIBELLES_SECTIONS[type]}
              aide={AIDES_SECTIONS[type]}
              texte={versTexte(type, fiche[type])}
              maj={meta.maj}
              peutEditer={editable}
              peutCommenter={peutCommenter}
              iaDisponible={iaConfiguree()}
              actionsIA={ACTIONS_IA}
              propositionEnAttente={enAttente(meta.id, type)}
              commentaires={parSection(meta.id)}
              ouvrirEn={rubrique === type ? (mode === "ia" ? "ia" : "edition") : undefined}
            />
          );
        })}
      </div>
    </>
  );
}
