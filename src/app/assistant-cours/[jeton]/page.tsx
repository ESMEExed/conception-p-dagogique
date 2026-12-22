import type { Metadata } from "next";
import Image from "next/image";
import { supabaseService } from "@/lib/supabase/server";
import { mentions } from "@/lib/programmes";
import { iaConfiguree } from "@/lib/ia/client";
import { empreinteJeton, jetonBienForme } from "@/lib/elearning/apercu";
import { lienAssistantValable } from "@/lib/assistant-apprenant/regles";
import { DiscussionApprenant } from "./discussion";

export const metadata: Metadata = {
  title: "Assistant de cours · ESME Executive Education",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * Assistant de cours pour les apprenants, sans compte : lien à jeton (aléatoire, expirant,
 * révocable). Il répond uniquement à partir du cours figé dans le lien.
 */
export default async function PageAssistantCours({ params }: PageProps<"/assistant-cours/[jeton]">) {
  const { jeton } = await params;
  const service = supabaseService();
  const l = jetonBienForme(jeton)
    ? (await service.from("assistants_apprenants").select("titre, expire_le, revoque").eq("jeton_hash", empreinteJeton(jeton)).maybeSingle()).data
    : null;
  // eslint-disable-next-line react-hooks/purity -- instant de rendu côté serveur
  const valable = Boolean(l && lienAssistantValable(l, Date.now()));
  const m = valable ? await mentions(service).catch(() => null) : null;

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 py-6">
      <header className="flex items-center gap-4">
        <Image src="/logo-esme-exed.png" alt="ESME Executive Education" width={150} height={48} className="h-12 w-auto" priority />
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-framboise-fonce">Assistant de cours</p>
          <h1 className="text-xl font-extrabold text-bleu">{valable ? l!.titre : "Lien indisponible"}</h1>
        </div>
      </header>

      {!valable ? (
        <p className="mt-8 rounded-2xl bg-white p-6 text-nuit shadow-sm">
          Ce lien a expiré, a été révoqué ou n’existe pas. Demandez un nouveau lien à l’équipe ESME Executive Education.
        </p>
      ) : (
        <DiscussionApprenant jeton={jeton} titre={l!.titre} iaPrete={iaConfiguree()} />
      )}

      <footer className="mt-6 space-y-1 text-xs text-texte">
        <p>Les réponses s’appuient uniquement sur le contenu de la formation et peuvent comporter des erreurs : en cas de doute, reportez-vous au support ou à votre formateur. Vos questions ne sont pas enregistrées ; n’y indiquez pas de données personnelles.</p>
        {m && (
          <>
            <p>Accessibilité et situation de handicap : {m.referente_handicap}{m.contact_handicap ? ` (${m.contact_handicap})` : ""}.</p>
            <p>ESME Executive Education · NDA {m.nda}. {m.nda_mention}</p>
          </>
        )}
      </footer>
    </main>
  );
}
