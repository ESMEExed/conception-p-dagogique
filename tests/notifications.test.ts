import { describe, expect, it } from "vitest";
import { ilYA, nouvelles, titreOnglet, type Notification } from "@/lib/notifications";

const n = (id: string, lue = false): Notification => ({ id, type: "pret", titre: "t", message: "", lien: null, lue_le: lue ? "2026-12-01T00:00:00Z" : null, created_at: "2026-12-01T00:00:00Z" });

describe("centre de notifications", () => {
  it("dit depuis quand, en français", () => {
    const t = Date.parse("2026-12-17T12:00:00Z");
    expect(ilYA("2026-12-17T11:59:30Z", t)).toBe("à l’instant");
    expect(ilYA("2026-12-17T11:55:00Z", t)).toBe("il y a 5 min");
    expect(ilYA("2026-12-17T09:00:00Z", t)).toBe("il y a 3 h");
    expect(ilYA("2026-12-16T10:00:00Z", t)).toBe("hier");
    expect(ilYA("2026-12-13T12:00:00Z", t)).toBe("il y a 4 j");
    expect(ilYA("2026-11-02T12:00:00Z", t)).toBe("2 novembre 2026");
  });
  it("repère les nouvelles non lues, une seule fois", () => {
    expect(nouvelles(new Set(["a"]), [n("a"), n("b"), n("c", true)]).map((x) => x.id)).toEqual(["b"]);
  });
  it("affiche le nombre de non lues dans le titre de l'onglet", () => {
    expect(titreOnglet("ESME Forge", 3)).toBe("(3) ESME Forge");
    expect(titreOnglet("(3) ESME Forge", 0)).toBe("ESME Forge");
    expect(titreOnglet("(3) ESME Forge", 120)).toBe("(99+) ESME Forge");
    expect(titreOnglet("(99+) ESME Forge", 2)).toBe("(2) ESME Forge");
  });
});
