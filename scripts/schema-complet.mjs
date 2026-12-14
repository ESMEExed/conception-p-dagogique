// Regroupe les migrations en un seul fichier à coller dans l'éditeur SQL de Supabase cloud
// (alternative à `npx supabase db push`, sans terminal). Usage : npm run db:schema-complet
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

export function schemaComplet(dossier = "supabase/migrations") {
  const fichiers = readdirSync(dossier).filter((f) => f.endsWith(".sql")).sort();
  const parties = fichiers.map((f) => `-- ===== ${f} =====\n${readFileSync(`${dossier}/${f}`, "utf8").trim()}\n`);
  const versions = fichiers.map((f) => {
    const [version, ...nom] = f.replace(/\.sql$/, "").split("_");
    return `  ('${version}', '${nom.join("_")}')`;
  });
  return `-- ESME Forge : schéma complet de la base (fichier généré, ne pas modifier à la main).
-- À exécuter UNE fois sur un projet Supabase neuf : SQL Editor → New query → coller → Run.
-- Source : supabase/migrations (${fichiers.length} migrations). Regénérer : npm run db:schema-complet
begin;

${parties.join("\n")}
-- Migrations marquées comme appliquées : \`npx supabase db push\` n'appliquera que les suivantes.
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
insert into supabase_migrations.schema_migrations (version, name) values
${versions.join(",\n")}
on conflict (version) do nothing;

commit;
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync("supabase/deploiement/schema-complet.sql", schemaComplet());
  console.log("supabase/deploiement/schema-complet.sql écrit.");
}
