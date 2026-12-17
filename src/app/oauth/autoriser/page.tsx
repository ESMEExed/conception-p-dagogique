import Image from "next/image";
import { exigerRole } from "@/lib/auth";
import { LIBELLES_ROLES } from "@/lib/roles";
import { ErreurOAuth, JOURS_JETON_OAUTH, verifierDemande } from "@/lib/mcp/oauth";
import { repondre } from "./actions";

const CHAMPS = ["client_id", "redirect_uri", "code_challenge", "code_challenge_method", "response_type", "state", "resource"] as const;

/** Écran de consentement : l'utilisateur connecté autorise Claude à agir avec son compte ESME Forge. */
export default async function PageAutoriser({ searchParams }: PageProps<"/oauth/autoriser">) {
  const profil = await exigerRole("admin", "concepteur", "lecteur");
  const sp = await searchParams;
  const p = Object.fromEntries(CHAMPS.map((c) => [c, typeof sp[c] === "string" ? (sp[c] as string) : undefined]));
  let client: { nom: string } | null = null;
  let erreur = "";
  try {
    client = await verifierDemande(p);
  } catch (e) {
    erreur = e instanceof ErreurOAuth ? e.message : "Demande d’autorisation invalide.";
  }
  return (
    <main className="fond-app grid min-h-screen place-items-center p-6">
      <section className="verre w-full max-w-lg rounded-3xl p-8">
        <Image src="/logo-esme-exed.png" alt="ESME Executive Education" width={60} height={80} />
        {erreur || !client ? (
          <>
            <h1 className="mt-6 text-2xl font-extrabold text-bleu">Autorisation impossible</h1>
            <p role="alert" className="mt-3 text-texte">{erreur}</p>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-2xl font-extrabold text-bleu">Connecter {client.nom} à ESME Forge</h1>
            <p className="mt-3 text-texte">
              <strong>{client.nom}</strong> pourra agir avec votre compte <strong>{profil.nom}</strong> ({LIBELLES_ROLES[profil.role]}), avec exactement vos droits :
            </p>
            <ul className="mt-3 space-y-1.5 text-sm text-nuit">
              <li>• lire les formations, les déroulés et la veille ;</li>
              <li>• rédiger avec votre abonnement Claude : supports de cours, fiches mémo, exercices, déroulés et rubriques de fiche ;</li>
              <li>• créer des brouillons et ajouter des idées.</li>
            </ul>
            <p className="mt-3 text-sm text-texte">
              Chaque action est inscrite au journal. L’accès dure {JOURS_JETON_OAUTH} jours et se retire à tout moment dans « Accès Claude (MCP) ».
            </p>
            <form action={repondre} className="mt-6 flex flex-wrap gap-3">
              {CHAMPS.map((c) => p[c] !== undefined && <input key={c} type="hidden" name={c} value={p[c]} />)}
              <button name="decision" value="autoriser" className="rounded-xl bg-bleu px-6 py-3 font-bold text-white hover:bg-nuit">Autoriser</button>
              <button name="decision" value="refuser" className="rounded-xl border border-gris bg-white px-6 py-3 font-bold text-nuit hover:border-bleu">Refuser</button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
