import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { libelleDuree } from "@/lib/fiche/regles";
import { apercu, chargerImport, libellesThematiques, type Apercu } from "@/lib/import/import";
import { CIBLES } from "@/lib/import/tableau";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { appliquerParametrage, changerFeuille, importer, supprimerImport } from "../actions";
import { Envoyer } from "../depot";

// Un import de catalogue complet crée plusieurs dizaines de programmes.
export const maxDuration = 120;

const champ = "rounded-xl border-2 border-gris bg-white px-3 py-2";

function etatLigne(a: Apercu): { libelle: string; ton: "bleu" | "framboise" | "gris" | "prune"; message: string; cochee: boolean } {
  const { ligne, conversion, doublon } = a;
  if (ligne.statut === "cree") return { libelle: "Créé", ton: "bleu", message: ligne.message, cochee: false };
  if (conversion.statut === "ignoree") return { libelle: "Ignorée", ton: "gris", message: conversion.message, cochee: false };
  if (conversion.statut === "erreur") return { libelle: "Erreur", ton: "framboise", message: conversion.message, cochee: false };
  if (doublon) return { libelle: "Doublon", ton: "prune", message: doublon, cochee: false };
  const precedent = ligne.statut === "erreur" || ligne.statut === "ignoree" ? `Dernier essai : ${ligne.message} ` : "";
  return { libelle: "Prête", ton: "gris", message: precedent + conversion.avertissements.join(" "), cochee: true };
}

export default async function PageImportDetail({ params, searchParams }: PageProps<"/import/[id]">) {
  await exigerRole("admin", "concepteur");
  const { id } = await params;
  const { fait } = await searchParams;
  const supabase = await supabaseServeur();
  const imp = await chargerImport(supabase, id);
  if (!imp) notFound();
  const [lignes, thematiques] = await Promise.all([apercu(supabase, imp), libellesThematiques(supabase)]);

  const { parametrage } = imp;
  const feuille = parametrage.feuilles.find((f) => f.nom === parametrage.feuille)!;
  const exemples = feuille.colonnes.map((c) => imp.lignes.find((l) => l.valeurs[c])?.valeurs[c] ?? "");
  const etats = lignes.map((a) => ({ a, e: etatLigne(a) }));
  const nb = (l: string) => etats.filter((x) => x.e.libelle === l).length;
  const crees = etats.filter((x) => x.a.ligne.statut === "cree");

  return (
    <>
      <EnTete
        titre={`Import : ${imp.fichier}`}
        sousTitre={`${parametrage.feuilles.length > 1 ? `Feuille « ${parametrage.feuille} » · ` : ""}${lignes.length} ${imp.type === "pdf" ? "fiche(s) reconnue(s)" : "ligne(s)"} · déposé le ${new Date(imp.creeLe).toLocaleDateString("fr-FR")}`}
        actions={<Link href="/import" className="font-bold text-bleu hover:underline">← Tous les imports</Link>}
      />

      {fait && (
        <p role="status" className="mb-6 rounded-xl bg-rose/60 px-5 py-3 font-semibold text-nuit">
          Import terminé : {crees.length} programme(s) créé(s) au total, {nb("Doublon")} doublon(s), {nb("Ignorée")} ligne(s) ignorée(s), {nb("Erreur")} erreur(s).
        </p>
      )}

      <div className="grid gap-6">
        {parametrage.feuilles.length > 1 && (
          <Carte>
            <h2 className="mb-3 text-xl font-extrabold text-nuit">1. Feuille</h2>
            <form action={changerFeuille.bind(null, imp.id)} className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-sm font-semibold">Feuille du classeur
                <select name="feuille" defaultValue={parametrage.feuille} className={champ}>
                  {parametrage.feuilles.map((f) => <option key={f.nom} value={f.nom}>{f.nom} ({f.nb} lignes)</option>)}
                </select>
              </label>
              <Envoyer enCours="…" className="bg-rose text-nuit hover:bg-framboise">Changer de feuille</Envoyer>
            </form>
            <p className="mt-3 text-sm text-texte">En-têtes lus en ligne {feuille.entete + 1}.</p>
          </Carte>
        )}

        <Carte>
          <h2 className="mb-3 text-xl font-extrabold text-nuit">{parametrage.feuilles.length > 1 ? "2." : "1."} Correspondance et valeurs par défaut</h2>
          <form action={appliquerParametrage.bind(null, imp.id)} className="space-y-4">
            <details open={!feuille.document} className="rounded-xl bg-creme px-4 py-3">
              <summary className="cursor-pointer font-semibold text-bleu">
                {feuille.document ? "Rubriques reconnues dans le document" : "Colonnes du fichier → champs de la fiche"}
              </summary>
              <table className="mt-3 w-full text-left text-sm">
                <thead><tr><th className="py-1">Colonne</th><th>Exemple</th><th>Champ ESME Forge</th></tr></thead>
                <tbody>
                  {feuille.colonnes.map((c, i) => (
                    <tr key={c} className="border-t border-gris align-top">
                      <td className="py-2 pr-3 font-semibold">{feuille.document && c in CIBLES ? CIBLES[c as keyof typeof CIBLES] : c}</td>
                      <td className="max-w-96 truncate py-2 pr-3 text-texte" title={exemples[i]}>{exemples[i] || "—"}</td>
                      <td className="py-2">
                        <select name={`col_${i}`} aria-label={`Champ pour la colonne ${c}`} defaultValue={parametrage.correspondances[c] ?? ""} className={`${champ} py-1`}>
                          <option value="">Ne pas importer</option>
                          {Object.entries(CIBLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-sm text-texte">Plusieurs colonnes peuvent aller dans la note de conception : elles y sont reprises sous la forme « Colonne : valeur ».</p>
            </details>
            <div className="grid gap-4 md:grid-cols-3">
              <label className="flex flex-col gap-1 text-sm font-semibold">Thématique si non déduite
                <select name="thematique" defaultValue={parametrage.defauts.thematique} className={champ}>
                  <option value="">Aucune (ligne en erreur)</option>
                  {thematiques.map((t) => <option key={t.code} value={t.code}>{t.code} : {t.libelle}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm font-semibold">Catalogue par défaut
                <select name="catalogue" defaultValue={parametrage.defauts.catalogue} className={champ}>
                  <option value="socle">Socle</option>
                  <option value="niche">Niche</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm font-semibold">Modalité par défaut
                <select name="modalite" defaultValue={parametrage.defauts.modalite} className={champ}>
                  <option>Présentiel</option>
                  <option>Distanciel</option>
                  <option>Distanciel ou présentiel</option>
                </select>
              </label>
            </div>
            <p className="text-sm text-texte">La thématique est déduite du préfixe de la référence, sinon de la colonne Thématique ou de la sous-thématique.</p>
            <Envoyer enCours="Mise à jour…" className="bg-rose text-nuit hover:bg-framboise">Mettre à jour l’aperçu</Envoyer>
          </form>
        </Carte>
      </div>

      <Carte className="mt-6 p-0">
        <form action={importer.bind(null, imp.id)}>
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 pt-5">
            <h2 className="text-xl font-extrabold text-nuit">{parametrage.feuilles.length > 1 ? "3." : "2."} Aperçu et import</h2>
            <p className="text-sm text-texte">
              {nb("Prête")} prête(s) · {nb("Doublon")} doublon(s) · {nb("Ignorée")} ignorée(s) · {nb("Erreur")} erreur(s) · {crees.length} déjà créée(s)
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="mt-3 w-full text-left text-sm">
              <thead className="entete-tableau">
                <tr>
                  <th className="px-5 py-3"><span className="sr-only">Importer</span></th>
                  <th>{imp.type === "pdf" ? "Page" : "Ligne"}</th><th>Réf.</th><th>Titre</th><th>Thématique</th><th>Durée</th><th>État</th><th className="pr-5">Remarques</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gris">
                {etats.map(({ a, e }) => {
                  const c = a.conversion;
                  const titre = c.statut === "pret" ? c.fiche.titre : Object.values(a.ligne.valeurs).find(Boolean) ?? "";
                  const importable = a.ligne.statut !== "cree" && c.statut === "pret" && !a.doublon;
                  return (
                    <tr key={a.ligne.id} className="align-top">
                      <td className="px-5 py-2.5">
                        {importable && (
                          <input type="checkbox" name="ligne" value={a.ligne.numero} defaultChecked={e.cochee}
                            aria-label={`Importer la ligne ${a.ligne.numero}`} className="h-4 w-4 accent-bleu" />
                        )}
                      </td>
                      <td className="py-2.5">{a.ligne.numero}</td>
                      <td className="py-2.5 font-bold text-bleu">{c.statut === "pret" ? (c.ref ?? <span className="font-normal text-texte">à attribuer</span>) : "—"}</td>
                      <td className="max-w-md py-2.5 pr-3">
                        {a.ligne.objetId ? (
                          <Link href={`/programmes/${a.ligne.objetId}`} className="font-semibold text-nuit hover:text-bleu hover:underline">{titre}</Link>
                        ) : (
                          <span className={c.statut === "pret" ? "font-semibold" : "text-texte"}>{titre}</span>
                        )}
                      </td>
                      <td className="py-2.5">{c.statut === "pret" ? c.fiche.thematique : "—"}</td>
                      <td className="whitespace-nowrap py-2.5 pr-3">{c.statut === "pret" ? libelleDuree(c.fiche.duree_jours).replace(" consécutifs", "") : "—"}</td>
                      <td className="py-2.5"><Pastille ton={e.ton}>{e.libelle}</Pastille></td>
                      <td className="max-w-sm py-2.5 pr-5 text-texte">{e.message}</td>
                    </tr>
                  );
                })}
                {!etats.length && (
                  <tr><td colSpan={8} className="px-5 py-10 text-center text-texte">Aucune ligne dans cette feuille.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-4 p-5">
            <Envoyer enCours="Création des programmes…" className="bg-bleu text-white hover:bg-nuit">Importer les lignes cochées</Envoyer>
            <span className="text-sm text-texte">Les programmes sont créés en brouillon. Les doublons (même réf. ou même titre) ne sont pas importables.</span>
          </div>
        </form>
      </Carte>

      <form action={supprimerImport.bind(null, imp.id)} className="mt-6">
        <button className="text-sm font-semibold text-framboise-fonce hover:underline">
          Supprimer ce compte rendu d’import (les programmes créés sont conservés)
        </button>
      </form>
    </>
  );
}
