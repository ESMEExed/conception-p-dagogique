// Support d'un formateur (fictif), au format PowerPoint, pour tester la remise au format ESME.
import PptxGenJS from "pptxgenjs";

export const DIAPOS_FORMATEUR = [
  { titre: "Introduction au prompt", points: ["Un LLM prédit le mot suivant", "Qualité du prompt = qualité de la réponse"], notes: "Demander au groupe ses usages actuels." },
  { titre: "La méthode RCTF", points: ["Rôle", "Contexte", "Tâche", "Format"], notes: "Montrer l'exemple du mail client." },
  { titre: "Atelier & cas pratique", points: ["Réécrire 3 prompts du quotidien", "Durée : 20 min"], notes: "" },
];

export async function supportFormateurPptx(): Promise<Buffer> {
  const pptx = new PptxGenJS();
  for (const d of DIAPOS_FORMATEUR) {
    const s = pptx.addSlide();
    s.addText(d.titre, { x: 0.5, y: 0.3, w: 9, h: 0.8, fontSize: 28 });
    s.addText(d.points.map((p) => ({ text: p, options: { bullet: true, breakLine: true } })), { x: 0.5, y: 1.3, w: 9, h: 3 });
    if (d.notes) s.addNotes(d.notes);
  }
  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}
