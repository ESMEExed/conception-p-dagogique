// Crée les comptes de démonstration (un par rôle) sur l'instance Supabase locale.
// Usage : npm run seed:dev   (lit .env.local)
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis (.env.local).");
  process.exit(1);
}
if (!/127\.0\.0\.1|localhost/.test(url) && process.env.SEED_FORCE !== "1") {
  console.error("Refus : ce script ne crée des comptes de démonstration qu'en local (SEED_FORCE=1 pour forcer).");
  process.exit(1);
}

export const COMPTES_DEMO = [
  { email: "admin@esme-forge.test", nom: "Admin démo", role: "admin" },
  { email: "concepteur@esme-forge.test", nom: "Concepteur démo", role: "concepteur" },
  { email: "formateur@esme-forge.test", nom: "Formateur démo", role: "formateur" },
  { email: "lecteur@esme-forge.test", nom: "Lecteur démo", role: "lecteur" },
] as const;
const MOT_DE_PASSE_DEMO = "forge-demo-2027";

const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

async function assurerCompte(email: string, nom: string, role: string) {
  const { data: liste } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const existant = liste?.users.find((u) => u.email === email);
  if (existant) {
    await admin.auth.admin.updateUserById(existant.id, { app_metadata: { role } });
    await admin.from("profils").update({ role, nom }).eq("id", existant.id);
    return "mis à jour";
  }
  const { error } = await admin.auth.admin.createUser({
    email,
    password: MOT_DE_PASSE_DEMO,
    email_confirm: true,
    app_metadata: { role },
    user_metadata: { nom },
  });
  if (error) throw error;
  return "créé";
}

for (const c of COMPTES_DEMO) {
  console.log(`${c.role.padEnd(11)} ${c.email} : ${await assurerCompte(c.email, c.nom, c.role)}`);
}
const adminEmail = process.env.ADMIN_EMAIL;
if (adminEmail) console.log(`admin       ${adminEmail} : ${await assurerCompte(adminEmail, "Administratrice", "admin")}`);
console.log(`\nMot de passe des comptes de démonstration (local uniquement) : ${MOT_DE_PASSE_DEMO}`);

// Quelques objets de démonstration pour illustrer la cartographie (local uniquement)
const { count } = await admin.from("programmes").select("*", { count: "exact", head: true }).like("titre", "%(démo)");
if (!count) {
  await admin.from("programmes").insert({
    titre: "Pilotez vos projets industriels avec l'IA générative (démo)", thematique: "IA", statut: "brouillon",
  });
  await admin.from("idees").insert([
    { titre: "Cyber-résilience des réseaux énergétiques (démo)", thematique: "CYB", catalogue: "niche",
      enjeu: "Cybersécurité et résilience", score_total: 82 },
    { titre: "Orchestrer des agents IA pour ingénieurs (démo)", thematique: "IA", catalogue: "niche",
      enjeu: "IA et transformation numérique", score_total: 88 },
  ]);
  console.log("Objets de démonstration ajoutés (1 programme, 2 idées).");
}
