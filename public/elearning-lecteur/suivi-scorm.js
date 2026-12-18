/*
 * Liaison SCORM 1.2 ou 2004 (3e édition) du lecteur e-learning ESME (paquet exporté seulement ;
 * la version est indiquée par l'attribut data-scorm de la page).
 * Cherche l'API de la plateforme dans les fenêtres parentes, puis dans la fenêtre d'ouverture.
 * Transmet : statut, score, position, état compact (sans réponse libre ni donnée personnelle),
 * temps de session, interactions (identifiant, type, résultat). Enregistre à chaque écran et à
 * la fermeture ; la session n'est terminée qu'une fois. Sans plateforme : mode aperçu annoncé.
 */
(function (racine) {
  "use strict";

  /**
   * L'API SCORM dans la fenêtre, ses parents, puis l'ouvreur et ses parents : objet « API »
   * (1.2) ou « API_1484_11 » (2004).
   */
  function trouverAPI(fen, nom) {
    nom = nom || "API";
    function remonter(f) {
      for (var i = 0; f && i < 10; i++) {
        try { if (f[nom]) return f[nom]; } catch (e) { return null; } // autre origine : on s'arrête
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

  /** Sans plateforme : le module s'ouvre en aperçu, la progression reste dans l'onglet. */
  function sansPlateforme(fen) {
    var cle = "esme-elearning-sans-plateforme";
    return {
      actif: false,
      message: "Aucune plateforme de formation détectée : mode aperçu. Votre progression n’est pas transmise et ne sera pas conservée.",
      charger: function () { try { return fen.sessionStorage.getItem(cle) || ""; } catch (e) { return ""; } },
      sauver: function (texte) { try { fen.sessionStorage.setItem(cle, texte); } catch (e) { /* indisponible */ } },
    };
  }

  function creerSuivi12(fen) {
    var api = trouverAPI(fen, "API");
    if (!api) return sansPlateforme(fen);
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

  /* --------------------------------------------------------------- SCORM 2004 (3e édition) */

  /** Durée au format SCORM 2004 (ISO 8601) : PT#H#M#S. */
  function dureeScorm2004(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return "PT" + (h ? h + "H" : "") + (h || m ? m + "M" : "") + r + "S";
  }

  /**
   * Statuts SCORM 2004 : achèvement (completion_status) et réussite (success_status), séparés.
   * Parcours en cours : « incomplete » / « unknown » ; fini avec évaluation : « completed » et
   * « passed » ou « failed » selon le seuil ; fini sans évaluation : « completed » / « unknown ».
   */
  function statuts2004(info) {
    if (!info.termine) return { completion: "incomplete", success: "unknown" };
    if (!info.evalue || info.score === null || info.score === undefined) return { completion: "completed", success: "unknown" };
    return { completion: "completed", success: info.score >= info.seuil ? "passed" : "failed" };
  }

  /** Horodatage SCORM 2004 (time(second,10,0)) : AAAA-MM-JJThh:mm:ss, heure locale. */
  function horodatage(t) {
    function d(x) { return x < 10 ? "0" + x : String(x); }
    return t.getFullYear() + "-" + d(t.getMonth() + 1) + "-" + d(t.getDate()) + "T" + d(t.getHours()) + ":" + d(t.getMinutes()) + ":" + d(t.getSeconds());
  }

  function creerSuivi2004(fen) {
    var api = trouverAPI(fen, "API_1484_11");
    if (!api) return sansPlateforme(fen);
    var debut = Date.now();
    var fini = false;
    var dernier = null;
    function lire(k) { try { return String(api.GetValue(k) || ""); } catch (e) { return ""; } }
    function ecrire(k, v) { try { api.SetValue(k, String(v)); } catch (e) { /* refusé par la plateforme */ } }
    function valider() { try { api.Commit(""); } catch (e) { /* refusé */ } }

    try { api.Initialize(""); } catch (e) { /* déjà initialisée */ }
    var achevement = lire("cmi.completion_status");
    if (!achevement || achevement === "not attempted" || achevement === "unknown") { ecrire("cmi.completion_status", "incomplete"); valider(); }
    var nbInteractions = parseInt(lire("cmi.interactions._count"), 10) || 0;

    function terminer() {
      if (fini) return;
      fini = true;
      ecrire("cmi.session_time", dureeScorm2004(Date.now() - debut));
      ecrire("cmi.exit", dernier && dernier.termine ? "normal" : "suspend");
      valider();
      try { api.Terminate(""); } catch (e) { /* déjà terminée */ }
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
        ecrire("cmi.location", String(info.position));
        ecrire("cmi.progress_measure", String(Math.max(0, Math.min(1, info.progression || 0))));
        if (info.score !== null && info.score !== undefined) {
          ecrire("cmi.score.min", "0");
          ecrire("cmi.score.max", "100");
          ecrire("cmi.score.raw", String(info.score));
          ecrire("cmi.score.scaled", String(Math.round(info.score) / 100));
        }
        var s = statuts2004(info);
        // Un module achevé ou réussi ne repasse pas « en cours » (nouvelle visite d'un écran)
        if (!(s.completion === "incomplete" && lire("cmi.completion_status") === "completed")) ecrire("cmi.completion_status", s.completion);
        if (!(s.success === "unknown" && /^(passed|failed)$/.test(lire("cmi.success_status")))) ecrire("cmi.success_status", s.success);
        valider();
      },
      interaction: function (i) {
        if (fini) return;
        var n = nbInteractions++;
        var p = "cmi.interactions." + n + ".";
        ecrire(p + "id", i.id);
        ecrire(p + "type", i.type);
        ecrire(p + "result", i.note >= 1 ? "correct" : i.note <= 0 ? "incorrect" : String(Math.round(i.note * 100) / 100));
        ecrire(p + "weighting", "1");
        ecrire(p + "timestamp", horodatage(new Date()));
      },
      terminer: terminer,
    };
  }

  var Suivi = {
    trouverAPI: trouverAPI, dureeScorm12: dureeScorm12, statut12: statut12, creerSuivi12: creerSuivi12,
    dureeScorm2004: dureeScorm2004, statuts2004: statuts2004, creerSuivi2004: creerSuivi2004,
  };
  if (typeof module === "object" && module.exports) { module.exports = Suivi; return; }
  var version = racine.document && racine.document.documentElement ? racine.document.documentElement.getAttribute("data-scorm") : "";
  racine.SuiviEsme = version === "2004" ? creerSuivi2004(racine) : creerSuivi12(racine);
})(typeof window !== "undefined" ? window : this);
