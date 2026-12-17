/*
 * Liaison SCORM 1.2 du lecteur e-learning ESME (paquet exporté seulement).
 * Cherche l'API de la plateforme dans les fenêtres parentes, puis dans la fenêtre d'ouverture.
 * Transmet : statut, score, position, état compact (sans réponse libre ni donnée personnelle),
 * temps de session, interactions (identifiant, type, résultat). Enregistre à chaque écran et à
 * la fermeture ; la session n'est terminée qu'une fois. Sans plateforme : mode aperçu annoncé.
 */
(function (racine) {
  "use strict";

  /** L'API SCORM 1.2 (objet « API ») dans la fenêtre, ses parents, puis l'ouvreur et ses parents. */
  function trouverAPI(fen) {
    function remonter(f) {
      for (var i = 0; f && i < 10; i++) {
        try { if (f.API) return f.API; } catch (e) { return null; } // autre origine : on s'arrête
        if (!f.parent || f.parent === f) break;
        f = f.parent;
      }
      return null;
    }
    var api = remonter(fen);
    if (!api) { try { if (fen.top && fen.top.opener) api = remonter(fen.top.opener); } catch (e) { /* inaccessible */ } }
    if (!api) { try { if (fen.opener) api = remonter(fen.opener); } catch (e) { /* inaccessible */ } }
    return api;
  }

  /** Durée au format SCORM 1.2 (CMITimespan) : HH:MM:SS, heures sur 2 à 4 chiffres. */
  function dureeScorm12(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var h = Math.min(9999, Math.floor(s / 3600)), m = Math.floor((s % 3600) / 60), r = s % 60;
    function d(n) { return n < 10 ? "0" + n : String(n); }
    return d(h) + ":" + d(m) + ":" + d(r);
  }

  /**
   * Statut SCORM 1.2 : en cours « incomplete » ; parcours fini avec une évaluation « passed » ou
   * « failed » selon le seuil ; parcours fini sans évaluation « completed ».
   */
  function statut12(info) {
    if (!info.termine) return "incomplete";
    if (!info.evalue) return "completed";
    if (info.score === null || info.score === undefined) return "incomplete";
    return info.score >= info.seuil ? "passed" : "failed";
  }

  function creerSuivi12(fen) {
    var api = trouverAPI(fen);
    if (!api) {
      var cle = "esme-elearning-sans-plateforme";
      return {
        actif: false,
        message: "Aucune plateforme de formation détectée : mode aperçu. Votre progression n’est pas transmise et ne sera pas conservée.",
        charger: function () { try { return fen.sessionStorage.getItem(cle) || ""; } catch (e) { return ""; } },
        sauver: function (texte) { try { fen.sessionStorage.setItem(cle, texte); } catch (e) { /* indisponible */ } },
      };
    }
    var debut = Date.now();
    var fini = false;
    var dernier = null;
    function lire(k) { try { return String(api.LMSGetValue(k) || ""); } catch (e) { return ""; } }
    function ecrire(k, v) { try { api.LMSSetValue(k, String(v)); } catch (e) { /* refusé par la plateforme */ } }
    function valider() { try { api.LMSCommit(""); } catch (e) { /* refusé */ } }

    try { api.LMSInitialize(""); } catch (e) { /* déjà initialisée */ }
    var statutInitial = lire("cmi.core.lesson_status");
    if (!statutInitial || statutInitial === "not attempted") { ecrire("cmi.core.lesson_status", "incomplete"); valider(); }
    var nbInteractions = parseInt(lire("cmi.interactions._count"), 10) || 0;

    function terminer() {
      if (fini) return;
      fini = true;
      ecrire("cmi.core.session_time", dureeScorm12(Date.now() - debut));
      ecrire("cmi.core.exit", dernier && dernier.termine ? "" : "suspend");
      valider();
      try { api.LMSFinish(""); } catch (e) { /* déjà terminée */ }
    }
    if (fen.addEventListener) {
      fen.addEventListener("pagehide", terminer);
      fen.addEventListener("beforeunload", terminer);
    }

    return {
      actif: true,
      charger: function () { return lire("cmi.suspend_data"); },
      sauver: function (texte, info) {
        if (fini) return;
        dernier = info;
        ecrire("cmi.suspend_data", texte);
        ecrire("cmi.core.lesson_location", String(info.position));
        if (info.score !== null && info.score !== undefined) {
          ecrire("cmi.core.score.min", "0");
          ecrire("cmi.core.score.max", "100");
          ecrire("cmi.core.score.raw", String(info.score));
        }
        var s = statut12(info);
        // Un module réussi ou terminé ne repasse pas « en cours » (nouvelle visite d'un écran)
        if (!(s === "incomplete" && /^(passed|completed)$/.test(lire("cmi.core.lesson_status")))) ecrire("cmi.core.lesson_status", s);
        valider();
      },
      interaction: function (i) {
        if (fini) return;
        var n = nbInteractions++;
        var p = "cmi.interactions." + n + ".";
        ecrire(p + "id", i.id);
        ecrire(p + "type", i.type);
        ecrire(p + "result", i.note >= 1 ? "correct" : i.note <= 0 ? "wrong" : String(Math.round(i.note * 100) / 100));
        ecrire(p + "weighting", "1");
        var t = new Date();
        function d(x) { return x < 10 ? "0" + x : String(x); }
        ecrire(p + "time", d(t.getHours()) + ":" + d(t.getMinutes()) + ":" + d(t.getSeconds()));
      },
      terminer: terminer,
    };
  }

  var Suivi = { trouverAPI: trouverAPI, dureeScorm12: dureeScorm12, statut12: statut12, creerSuivi12: creerSuivi12 };
  if (typeof module === "object" && module.exports) { module.exports = Suivi; return; }
  racine.SuiviEsme = creerSuivi12(racine);
})(typeof window !== "undefined" ? window : this);
