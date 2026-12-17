/*
 * Lecteur e-learning ESME Executive Education.
 * Autonome : aucun appel réseau, aucune bibliothèque. Le contenu est lu dans la page
 * (<script type="application/json" id="donnees-cours">) et inséré comme texte, jamais comme HTML.
 * Accessible au clavier et sur mobile ; aucune limite de temps ; animations désactivables.
 * Les réponses libres restent sur le poste de l'apprenant (jamais transmises).
 * Le suivi (reprise, score) passe par window.SuiviEsme s'il existe (paquet SCORM),
 * sinon par le stockage de session du navigateur (aperçu).
 */
(function (racine) {
  "use strict";

  /* ------------------------------------------------------------ fonctions pures (testées) */

  function normaliser(t) {
    return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[’']/g, "'").replace(/\s+/g, " ").replace(/^[\s.,;:!?]+|[\s.,;:!?]+$/g, "");
  }
  function trouJuste(saisie, reponses) {
    var n = normaliser(saisie);
    if (!n) return false;
    for (var i = 0; i < reponses.length; i++) if (normaliser(reponses[i]) === n) return true;
    return false;
  }
  /** Note d'une question selon l'essai réussi : 1 au premier, 0,5 ensuite, 0 si jamais. */
  function noteEssai(essai, reussi) { return !reussi ? 0 : essai <= 1 ? 1 : 0.5; }
  function moyenne(l) { if (!l.length) return null; var s = 0; for (var i = 0; i < l.length; i++) s += l[i]; return s / l.length; }

  /** Les pages du parcours : accueil, puis pour chaque module une ouverture et ses écrans, puis la fin. */
  function construirePages(C) {
    var p = [{ k: "accueil" }], n = 0;
    C.modules.forEach(function (m, i) {
      p.push({ k: "module", m: i });
      m.ecrans.forEach(function (e, j) { p.push({ k: "ecran", m: i, e: j, n: n++ }); });
    });
    p.push({ k: "fin" });
    return p;
  }

  /**
   * Score final (0 à 100) : moyenne des écrans d'évaluation finale notés ; à défaut, des
   * évaluations formatives. null tant qu'aucun écran compté n'a été fait.
   */
  function noteFinale(C, resultats) {
    var ecrans = [];
    C.modules.forEach(function (m) { m.ecrans.forEach(function (e) { ecrans.push(e); }); });
    function notes(niveau) {
      var l = [];
      ecrans.forEach(function (e, i) {
        if (e.evaluation === niveau && e.notee && typeof resultats[i] === "number" && resultats[i] >= 0) l.push(resultats[i]);
      });
      return l;
    }
    var aCompter = ecrans.filter(function (e) { return e.evaluation === "finale" && e.notee; }).length ? notes("finale") : notes("formative");
    var m = moyenne(aCompter);
    return m === null ? null : Math.round(m * 100);
  }

  /*
   * État de progression compact (limite SCORM 1.2 : 4096 caractères), sans aucune réponse libre :
   * « 1.<page en base 36>.<un caractère par écran> » ; 0 = pas vu, 1 = vu, - = fait sans note,
   * a à u = note de 0 à 1 par pas de 0,05. Les « 0 » de fin sont omis.
   */
  function encoderEtat(etat, nbEcrans) {
    var c = "";
    for (var i = 0; i < nbEcrans; i++) {
      var r = etat.r[i];
      c += r === undefined ? (etat.v[i] ? "1" : "0") : r < 0 ? "-" : String.fromCharCode(97 + Math.max(0, Math.min(20, Math.round(r * 20))));
    }
    return "1." + Math.max(0, etat.p).toString(36) + "." + c.replace(/0+$/, "");
  }
  function decoderEtat(texte, nbEcrans, nbPages) {
    var etat = { p: 0, v: {}, r: {} };
    var m = /^1\.([0-9a-z]+)\.([01a-u-]*)$/.exec(String(texte || ""));
    if (!m) return etat;
    etat.p = Math.min(Math.max(0, parseInt(m[1], 36) || 0), Math.max(0, nbPages - 1));
    for (var i = 0; i < Math.min(nbEcrans, m[2].length); i++) {
      var ch = m[2].charAt(i);
      if (ch === "0") continue;
      etat.v[i] = 1;
      if (ch === "-") etat.r[i] = -1;
      else if (ch !== "1") etat.r[i] = (ch.charCodeAt(0) - 97) / 20;
    }
    return etat;
  }
  /** Longueur du plus long état possible (dernière page, tous les écrans notés). */
  function tailleMaxEtat(nbEcrans, nbPages) { return ("1." + Math.max(0, nbPages - 1).toString(36) + ".").length + nbEcrans; }

  var Coeur = {
    normaliser: normaliser, trouJuste: trouJuste, noteEssai: noteEssai, construirePages: construirePages, noteFinale: noteFinale,
    encoderEtat: encoderEtat, decoderEtat: decoderEtat, tailleMaxEtat: tailleMaxEtat,
  };
  if (typeof module === "object" && module.exports) { module.exports = Coeur; return; }
  racine.LecteurEsme = Coeur;
  var source = document.getElementById("donnees-cours");
  if (!source) return;

  /* ------------------------------------------------------------ état et suivi */

  var C = JSON.parse(source.textContent);
  var ESSAIS = Math.max(1, C.essais || 2);
  var PAGES = construirePages(C);
  var ECRANS = [];
  C.modules.forEach(function (m, i) { m.ecrans.forEach(function (e) { e.module = i; ECRANS.push(e); }); });
  var CLE = "esme-elearning-" + C.id + (C.apercu ? "-apercu" : "");
  var CLE_NOTES = CLE + "-notes";

  var suivi = racine.SuiviEsme || {
    charger: function () { try { return sessionStorage.getItem(CLE) || ""; } catch (e) { return ""; } },
    sauver: function (texte) { try { sessionStorage.setItem(CLE, texte); } catch (e) { /* stockage indisponible */ } },
  };
  // État : p = page, v = écrans vus, r = résultats (0 à 1, -1 = fait sans note) ; illisible : on repart du début
  if (suivi.message) {
    var avis = document.createElement("p");
    avis.className = "apercu";
    avis.setAttribute("role", "status");
    avis.textContent = suivi.message;
    var app = document.querySelector(".app"), main = document.getElementById("contenu");
    if (app && main) app.insertBefore(avis, main);
  }
  var etat = decoderEtat(suivi.charger(), ECRANS.length, PAGES.length);
  // Une évaluation compte-t-elle pour la réussite (sinon le module est simplement « terminé ») ?
  var EVALUE = ECRANS.some(function (e) { return e.notee && (e.evaluation === "finale" || e.evaluation === "formative"); });
  var depart = (function () {
    var m = /[?&]ecran=([^&]+)/.exec(location.search || "");
    if (!m) return -1;
    var id = decodeURIComponent(m[1]);
    for (var i = 0; i < PAGES.length; i++) if (PAGES[i].k === "ecran" && ECRANS[PAGES[i].n].id === id) return i;
    return -1;
  })();
  if (depart >= 0) etat.p = depart;

  function resultats() { var l = []; for (var i = 0; i < ECRANS.length; i++) l.push(etat.r[i] === undefined ? undefined : etat.r[i]); return l; }
  function nbVus() { var n = 0; for (var k in etat.v) if (etat.v[k]) n++; return n; }
  function enregistrer() {
    var score = noteFinale(C, resultats());
    suivi.sauver(encoderEtat(etat, ECRANS.length), {
      position: etat.p, vus: nbVus(), total: ECRANS.length, score: score, evalue: EVALUE, seuil: C.seuil,
      termine: nbVus() >= ECRANS.length, reussi: score !== null && score >= C.seuil,
    });
  }
  var TYPES_INTERACTION = { qcm: "choice", decisions: "choice", branches: "choice", trous: "fill-in", erreurs: "choice", tri: "matching" };
  function noter(n, note) {
    if (etat.r[n] !== undefined) return; // seul le premier passage compte
    etat.r[n] = note === null ? -1 : Math.round(note * 20) / 20;
    var e = ECRANS[n];
    // Interaction transmise à la plateforme : identifiant, type, résultat ; jamais la réponse elle-même
    if (note !== null && e.notee && suivi.interaction) {
      suivi.interaction({ id: e.ident.replace(/[^A-Za-z0-9]/g, ""), type: e.activite.genre === "tri" && e.activite.mode === "ordre" ? "sequencing" : TYPES_INTERACTION[e.activite.genre] || "performance", note: etat.r[n] });
    }
    enregistrer();
  }

  /* ------------------------------------------------------------ construction sûre du DOM */

  function h(tag, attrs, enfants) {
    var el = document.createElement(tag);
    if (attrs) for (var a in attrs) {
      var v = attrs[a];
      if (v === undefined || v === null || v === false) continue;
      if (a === "texte") el.textContent = v;
      else if (a === "classe") el.className = v;
      else if (a.slice(0, 2) === "on") el.addEventListener(a.slice(2), v);
      else el.setAttribute(a, v === true ? "" : v);
    }
    (enfants || []).forEach(function (c) { if (c !== null && c !== undefined && c !== false) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function paragraphes(texte, classe) {
    return h("div", { classe: classe }, String(texte || "").split(/\n+/).filter(function (x) { return x.trim(); }).map(function (x) { return h("p", { texte: x }); }));
  }
  function liste(points) { return h("ul", { classe: "liste" }, points.map(function (x) { return h("li", { texte: x }); })); }
  var annonce = document.getElementById("annonce");
  function annoncer(t) { annonce.textContent = ""; setTimeout(function () { annonce.textContent = t; }, 50); }
  function retour(type, titre, texte) {
    return h("div", { classe: "retour " + type }, [titre ? h("b", { texte: titre }) : null, paragraphes(texte)]);
  }
  function bouton(texte, classe, action, attrs) {
    var a = { type: "button", classe: "b " + classe, onclick: action };
    for (var k in attrs || {}) a[k] = attrs[k];
    return h("button", a, [texte]);
  }
  var uid = 0;
  function nouvelId(p) { uid++; return p + uid; }
  function melange(l, graine) {
    // Ordre de départ stable mais différent de l'ordre juste (rotation)
    var r = l.slice();
    if (r.length > 1) { var k = 1 + (graine % (r.length - 1)); r = r.slice(k).concat(r.slice(0, k)); }
    return r;
  }

  /* ------------------------------------------------------------ activités */

  /** Une question à choix (unique ou multiple) avec essais, indice et explication. */
  function questionChoix(q, num, fin) {
    var multiple = q.type === "multiple";
    var nom = nouvelId("q");
    var essai = 0, termine = false;
    var zone = h("div", { "aria-live": "polite" });
    var entrees = [];
    var etiquettes = q.choix.map(function (c, i) {
      var inp = h("input", { type: multiple ? "checkbox" : "radio", name: nom, value: String(i), onchange: function () {
        etiquettes.forEach(function (l, j) { l.classList.toggle("coche", entrees[j].checked); });
      } });
      entrees.push(inp);
      return h("label", { classe: "choix" }, [inp, h("span", { texte: c.texte })]);
    });
    var valider = bouton("Valider", "b1", function () {
      if (termine) return;
      var choisis = []; entrees.forEach(function (e, i) { if (e.checked) choisis.push(i); });
      if (!choisis.length) { zone.replaceChildren(retour("indice", null, "Choisissez une réponse.")); return; }
      essai++;
      var juste = q.choix.every(function (c, i) { return c.correct === (choisis.indexOf(i) >= 0); });
      var retours = choisis.map(function (i) { return q.choix[i].feedback; }).join("\n");
      if (juste || essai >= ESSAIS) {
        termine = true;
        entrees.forEach(function (e) { e.disabled = true; });
        etiquettes.forEach(function (l, i) {
          if (q.choix[i].correct) l.classList.add("juste");
          else if (choisis.indexOf(i) >= 0) l.classList.add("faux");
        });
        valider.disabled = true;
        var bonnes = q.choix.filter(function (c) { return c.correct; }).map(function (c) { return c.texte; }).join(" ; ");
        zone.replaceChildren(
          retour(juste ? "ok" : "ko", juste ? "C’est juste." : "Ce n’est pas la réponse attendue. Réponse : " + bonnes, retours),
          q.explication ? retour("", "Explication", q.explication) : null
        );
        annoncer(juste ? "Réponse juste." : "Réponse fausse. La bonne réponse est affichée.");
        fin(noteEssai(essai, juste));
      } else {
        zone.replaceChildren(retour("ko", "Pas tout à fait.", retours), q.indice ? retour("indice", "Indice", q.indice) : null, h("p", { classe: "note", texte: "Essai " + essai + " sur " + ESSAIS + " : modifiez votre réponse puis validez." }));
        annoncer("Réponse fausse. Un indice est affiché. Réessayez.");
      }
    });
    return h("div", { classe: "question" }, [
      h("fieldset", {}, [h("legend", { texte: (num ? num + ". " : "") + q.enonce + (multiple ? " (plusieurs réponses possibles)" : "") })].concat(etiquettes)),
      h("div", { classe: "actions" }, [valider]),
      zone,
    ]);
  }

  function activiteQcm(a, finir) {
    var notes = [], restantes = a.questions.length;
    return h("div", {}, a.questions.map(function (q, i) {
      return questionChoix(q, a.questions.length > 1 ? i + 1 : 0, function (n) {
        notes.push(n); restantes--;
        if (!restantes) finir(moyenne(notes));
      });
    }));
  }

  function activiteTrous(a, finir) {
    var morceaux = a.texte.split(/(\[\d+\])/);
    var champs = [];
    var texte = h("p", { classe: "trous" }, morceaux.map(function (m) {
      var t = /^\[(\d+)\]$/.exec(m);
      if (!t) return m;
      var i = parseInt(t[1], 10) - 1;
      var inp = h("input", { type: "text", "aria-label": "Trou " + (i + 1), autocomplete: "off", spellcheck: "false" });
      champs.push({ i: i, el: inp, note: null });
      return inp;
    }));
    var essai = 0;
    var zone = h("div", { "aria-live": "polite" });
    var valider = bouton("Valider", "b1", function () {
      essai++;
      var justes = 0;
      champs.forEach(function (c) {
        var t = a.trous[c.i] || { reponses: [] };
        var ok = trouJuste(c.el.value, t.reponses);
        if (ok) { justes++; if (c.note === null) c.note = noteEssai(essai, true); }
        c.el.classList.toggle("juste", ok); c.el.classList.toggle("faux", !ok);
      });
      var tout = justes === champs.length;
      if (tout || essai >= ESSAIS) {
        valider.disabled = true;
        champs.forEach(function (c) {
          c.el.readOnly = true;
          if (!trouJuste(c.el.value, (a.trous[c.i] || { reponses: [] }).reponses)) c.el.value = c.el.value + " → " + ((a.trous[c.i] || { reponses: [""] }).reponses[0]);
        });
        zone.replaceChildren(retour(tout ? "ok" : "ko", justes + " trou(s) juste(s) sur " + champs.length + ".", ""), a.explication ? retour("", "Explication", a.explication) : null);
        annoncer(justes + " réponses justes sur " + champs.length);
        finir(moyenne(champs.map(function (c) { return c.note || 0; })));
      } else {
        var indices = champs.filter(function (c) { return c.el.classList.contains("faux"); }).map(function (c) {
          var t = a.trous[c.i]; return t && t.indice ? "Trou " + (c.i + 1) + " : " + t.indice : "";
        }).filter(Boolean).join("\n");
        zone.replaceChildren(retour("indice", justes + " juste(s) sur " + champs.length + ". Corrigez les trous soulignés en rose.", indices));
        annoncer(justes + " réponses justes sur " + champs.length + ". Corrigez puis validez.");
      }
    });
    return h("div", {}, [a.consigne ? h("p", { texte: a.consigne }) : null, texte, h("div", { classe: "actions" }, [valider]), zone]);
  }

  function activiteBranches(a, finir) {
    var noeuds = {}, fins = {};
    a.noeuds.forEach(function (n) { noeuds[n.id] = n; });
    a.fins.forEach(function (f) { fins[f.id] = f; });
    var racineEl = h("div", {});
    var premier = true;
    function jouer(id, chemin) {
      var n = noeuds[id];
      if (!n) {
        var f = fins[id] || { titre: "Fin du scénario", bilan: "", reussite: false };
        if (premier) { premier = false; finir(f.reussite ? 1 : 0); }
        racineEl.replaceChildren(
          retour(f.reussite ? "ok" : "ko", f.titre, f.bilan),
          chemin.length ? h("p", { classe: "chemin", texte: "Vos choix : " + chemin.join(" → ") }) : null,
          h("div", { classe: "actions" }, [bouton("Rejouer le scénario", "b2", function () { jouer(a.depart, []); })])
        );
        annoncer("Fin du scénario : " + f.titre);
        focaliser(racineEl);
        return;
      }
      var zone = h("div", { "aria-live": "polite" });
      var choix = n.choix.map(function (c) {
        return bouton(c.texte, "b2", function () {
          choix.forEach(function (b) { b.disabled = true; });
          zone.replaceChildren(retour("", "Conséquence", c.feedback), h("div", { classe: "actions" }, [bouton("Continuer", "b1", function () { jouer(c.vers, chemin.concat(c.texte)); })]));
          annoncer("Conséquence affichée.");
        }, { classe: "b b2 gauche" });
      });
      racineEl.replaceChildren(paragraphes(n.situation, "situation"), h("div", { role: "group", "aria-label": "Que faites-vous ?", classe: "actions colonne" }, choix), zone);
      if (chemin.length) focaliser(racineEl);
    }
    jouer(a.depart, []);
    return racineEl;
  }

  function activiteDecisions(a, finir) {
    var dossier = h("div", { classe: "dossier" }, [h("h3", { texte: "Le dossier" })].concat(a.dossier.map(function (d) {
      return h("details", {}, [h("summary", { texte: d.titre }), paragraphes(d.contenu, "doc")]);
    })));
    var zone = h("div", {});
    var notes = [];
    function etape(i) {
      if (i >= a.etapes.length) { zone.replaceChildren(retour("ok", "Toutes les décisions sont prises.", "")); finir(moyenne(notes)); focaliser(zone); return; }
      var e = a.etapes[i];
      var q = questionChoix({ type: "unique", enonce: e.question, choix: e.choix, indice: e.indice, explication: "" }, 0, function (n) {
        notes.push(n);
        suite.hidden = false;
      });
      var suite = h("div", { classe: "actions", hidden: true }, [bouton(i + 1 < a.etapes.length ? "Décision suivante" : "Terminer", "b1", function () { etape(i + 1); })]);
      zone.replaceChildren(h("h3", { texte: "Décision " + (i + 1) + " sur " + a.etapes.length }), paragraphes(e.situation, "situation"), q, suite);
      if (i) focaliser(zone);
    }
    etape(0);
    return h("div", {}, [dossier, zone]);
  }

  function activiteErreurs(a, finir) {
    var essai = 0, fini = false;
    var segs = a.segments.map(function (s) {
      return h("button", { type: "button", classe: "segment", "aria-pressed": "false", onclick: function () {
        if (fini) return;
        this.setAttribute("aria-pressed", this.getAttribute("aria-pressed") === "true" ? "false" : "true");
      } }, [s.texte]);
    });
    var doc = h("div", { classe: "document", role: "group", "aria-label": a.document }, [h("h3", { texte: a.document })].concat(segs));
    var zone = h("div", { "aria-live": "polite" });
    var total = a.segments.filter(function (s) { return s.erreur; }).length;
    var verifier = bouton("Vérifier", "b1", function () {
      essai++;
      var trouvees = 0, fausses = 0;
      segs.forEach(function (b, i) {
        var sel = b.getAttribute("aria-pressed") === "true";
        if (sel && a.segments[i].erreur) trouvees++;
        if (sel && !a.segments[i].erreur) fausses++;
      });
      if ((trouvees === total && !fausses) || essai >= ESSAIS) {
        fini = true; verifier.disabled = true;
        segs.forEach(function (b, i) {
          var s = a.segments[i], sel = b.getAttribute("aria-pressed") === "true";
          b.disabled = true;
          if (s.erreur) b.classList.add(sel ? "trouvee" : "manquee");
          else if (sel) b.classList.add("fausse");
          if (s.erreur || sel) {
            var ex = s.erreur ? (sel ? "Trouvée : " : "Manquée : ") + s.explication : "Ce passage est correct.";
            b.parentNode.insertBefore(h("p", { classe: "explication", texte: ex }), b.nextSibling);
          }
        });
        zone.replaceChildren(retour(trouvees === total && !fausses ? "ok" : "ko", trouvees + " erreur(s) trouvée(s) sur " + total + (fausses ? ", " + fausses + " passage(s) correct(s) signalé(s) à tort" : "") + ".", "Les explications sont sous chaque passage."));
        annoncer(trouvees + " erreurs trouvées sur " + total);
        finir(Math.max(0, (trouvees - fausses) / total) * (essai > 1 ? 0.75 : 1));
      } else {
        zone.replaceChildren(retour("indice", "Pas encore.", "Vous avez repéré " + trouvees + " erreur(s) sur " + total + (fausses ? " et signalé " + fausses + " passage(s) correct(s)" : "") + ". Relisez, ajustez votre sélection et vérifiez à nouveau."));
        annoncer("Pas encore. " + trouvees + " erreurs sur " + total);
      }
    });
    return h("div", {}, [h("p", { texte: a.consigne }), h("p", { classe: "note", texte: "Activez un passage pour le signaler comme erroné ; activez-le à nouveau pour le retirer." }), doc, h("div", { classe: "actions" }, [verifier]), zone]);
  }

  function activiteTri(a, finir) {
    var essai = 0;
    var zone = h("div", { "aria-live": "polite" });
    var lignes = [], ordre;
    var conteneur = h("div", { role: "list" });
    if (a.mode === "ordre") {
      ordre = melange(a.elements.map(function (_, i) { return i; }), a.elements.length);
      var dessiner = function (focusIdx, focusDir) {
        conteneur.replaceChildren();
        lignes = ordre.map(function (idx, pos) {
          var haut = h("button", { type: "button", classe: "mini", "aria-label": "Monter : " + a.elements[idx].texte, disabled: pos === 0, onclick: function () { deplacer(pos, -1); } }, ["↑"]);
          var bas = h("button", { type: "button", classe: "mini", "aria-label": "Descendre : " + a.elements[idx].texte, disabled: pos === ordre.length - 1, onclick: function () { deplacer(pos, 1); } }, ["↓"]);
          var l = h("div", { classe: "tri-ligne", role: "listitem" }, [h("span", { classe: "rang", texte: String(pos + 1) }), h("span", { classe: "texte", texte: a.elements[idx].texte }), haut, bas]);
          l.idx = idx; l.haut = haut; l.bas = bas;
          conteneur.appendChild(l);
          return l;
        });
        if (focusIdx !== undefined) {
          var l2 = lignes[ordre.indexOf(focusIdx)];
          var cible = focusDir < 0 ? (l2.haut.disabled ? l2.bas : l2.haut) : (l2.bas.disabled ? l2.haut : l2.bas);
          cible.focus();
        }
      };
      var deplacer = function (pos, d) {
        var idx = ordre[pos]; ordre.splice(pos, 1); ordre.splice(pos + d, 0, idx);
        dessiner(idx, d);
        annoncer(a.elements[idx].texte + " : position " + (pos + d + 1) + " sur " + ordre.length);
      };
      dessiner();
    } else {
      lignes = a.elements.map(function (el, i) {
        var id = nouvelId("tri");
        var sel = h("select", { id: id }, [h("option", { value: "", texte: "— Choisir —" })].concat(a.categories.map(function (c) { return h("option", { value: c, texte: c }); })));
        var l = h("div", { classe: "tri-ligne", role: "listitem" }, [h("label", { classe: "texte", "for": id, texte: el.texte }), sel]);
        l.idx = i; l.sel = sel;
        conteneur.appendChild(l);
        return l;
      });
    }
    function justes() {
      var n = 0;
      lignes.forEach(function (l, pos) {
        var e = a.elements[l.idx];
        var ok = a.mode === "ordre" ? e.rang === pos + 1 : l.sel.value === e.categorie;
        l.ok = ok; if (ok) n++;
      });
      return n;
    }
    var verifier = bouton("Vérifier", "b1", function () {
      if (a.mode !== "ordre" && lignes.some(function (l) { return !l.sel.value; })) { zone.replaceChildren(retour("indice", null, "Classez tous les éléments avant de vérifier.")); return; }
      essai++;
      var n = justes(), total = lignes.length;
      lignes.forEach(function (l) { l.classList.toggle("juste", l.ok); l.classList.toggle("faux", !l.ok); });
      if (n === total || essai >= ESSAIS) {
        verifier.disabled = true;
        lignes.forEach(function (l) {
          var e = a.elements[l.idx];
          l.querySelectorAll("button,select").forEach(function (x) { x.disabled = true; });
          var attendu = a.mode === "ordre" ? "Place attendue : " + e.rang + ". " : l.ok ? "" : "Catégorie attendue : " + e.categorie + ". ";
          if (attendu || e.explication) l.appendChild(h("p", { classe: "explication pleine", texte: attendu + (e.explication || "") }));
        });
        zone.replaceChildren(retour(n === total ? "ok" : "ko", n + " élément(s) bien placé(s) sur " + total + ".", "Les explications sont sous chaque élément."));
        annoncer(n + " éléments bien placés sur " + total);
        finir((n / total) * (essai > 1 ? 0.75 : 1));
      } else {
        zone.replaceChildren(retour("indice", n + " élément(s) bien placé(s) sur " + total + ".", "Les éléments encadrés en vert sont bien placés. Déplacez les autres, puis vérifiez à nouveau."));
        annoncer(n + " éléments bien placés sur " + total + ". Réessayez.");
      }
    });
    return h("div", {}, [h("p", { texte: a.consigne }), a.mode === "ordre" ? h("p", { classe: "note", texte: "Utilisez les boutons ↑ et ↓ pour remettre les éléments dans l’ordre." }) : null, conteneur, h("div", { classe: "actions" }, [verifier]), zone]);
  }

  function notesLocales() { try { return JSON.parse(localStorage.getItem(CLE_NOTES) || "{}"); } catch (e) { return {}; } }
  function noterLocalement(cle, texte) { var n = notesLocales(); n[cle] = texte; try { localStorage.setItem(CLE_NOTES, JSON.stringify(n)); } catch (e) { /* indisponible */ } }
  function telecharger(nom, texte) {
    var lien = h("a", { href: URL.createObjectURL(new Blob([texte], { type: "text/plain;charset=utf-8" })), download: nom });
    document.body.appendChild(lien); lien.click(); lien.remove();
  }

  function activiteProduction(a, finir, ecran) {
    var idSaisie = nouvelId("prod");
    var deja = notesLocales()[ecran.id];
    var saisie = h("textarea", { id: idSaisie, classe: "saisie", oninput: function () { noterLocalement(ecran.id, saisie.value); } });
    saisie.value = deja !== undefined ? deja : a.modele;
    var suite = h("div", { hidden: true });
    var grille = h("fieldset", { classe: "grille" }, [h("legend", { texte: "Auto-évaluation : cochez les critères atteints" })].concat(a.grille.map(function (g) {
      return h("label", {}, [h("input", { type: "checkbox" }), h("span", {}, [h("b", { texte: g.critere }), document.createTextNode(" — " + g.indicateur)])]);
    })));
    var expert = h("div", { hidden: true }, [retour("", "Exemple d’expert", a.exemple_expert)]);
    suite.append(grille, h("div", { classe: "actions" }, [bouton("Voir l’exemple d’expert", "b2", function () { expert.hidden = false; this.disabled = true; focaliser(expert); })]), expert);
    return h("div", {}, [
      paragraphes(a.consigne),
      h("label", { "for": idSaisie, classe: "sr", texte: "Votre production" }),
      saisie,
      h("p", { classe: "note", texte: "Ce que vous écrivez reste sur cet ordinateur : rien n’est envoyé à la plateforme. Téléchargez votre travail pour le garder." }),
      h("div", { classe: "actions" }, [
        bouton("Télécharger mon travail", "b2", function () { telecharger("ma-production.txt", ecran.titre + "\n\n" + saisie.value); }),
        bouton("J’ai terminé ma production", "b1", function () { this.disabled = true; suite.hidden = false; finir(null); focaliser(suite); }),
      ]),
      suite,
    ]);
  }

  function activiteInformation(a, finir) {
    finir(null);
    return h("div", {}, [
      a.points_cles.length ? h("h3", { texte: "Points clés" }) : null,
      a.points_cles.length ? liste(a.points_cles) : null,
      a.a_retenir ? h("div", { classe: "encadre accent" }, [h("b", { texte: "À retenir" }), paragraphes(a.a_retenir)]) : null,
    ]);
  }

  var ACTIVITES = { qcm: activiteQcm, trous: activiteTrous, branches: activiteBranches, decisions: activiteDecisions, erreurs: activiteErreurs, tri: activiteTri, production: activiteProduction, information: activiteInformation };

  /* ------------------------------------------------------------ pages */

  var scene = document.getElementById("scene");
  function focaliser(el) {
    var t = el.querySelector("h1,h2,h3") || el;
    if (!t.hasAttribute("tabindex")) t.setAttribute("tabindex", "-1");
    t.focus();
  }

  function mentions() {
    var m = C.mentions || {};
    return h("div", { classe: "mentions" }, [
      m.referente_handicap ? h("p", {}, ["Situation de handicap : contactez la référente handicap, " + m.referente_handicap + (m.contact_handicap ? " (" : ""), m.contact_handicap ? h("a", { href: "mailto:" + m.contact_handicap, texte: m.contact_handicap }) : null, m.contact_handicap ? ")." : "."]) : null,
      m.nda ? h("p", { texte: "Déclaration d’activité enregistrée sous le numéro " + m.nda + ". " + (m.nda_mention || "") }) : null,
    ]);
  }

  function pageAccueil() {
    var reprise = etat.p > 0 || nbVus() > 0;
    var a = C.assistance || {};
    var assist = [a.technique ? "Assistance technique : " + a.technique : "", a.pedagogique ? "Assistance pédagogique : " + a.pedagogique : "", a.delai ? "Délai de réponse : " + a.delai : ""].filter(Boolean);
    return [
      h("div", { classe: "etiquette", texte: "ESME Executive Education · Module e-learning" }),
      h("h1", { texte: C.titre }),
      h("div", { classe: "encadre" }, [h("b", { texte: "Objectifs de la formation" }), liste(C.objectifs)]),
      h("h3", { texte: "Le parcours" }),
      h("p", { texte: C.modules.length + " module(s), environ " + C.duree_min + " minutes au total. Vous avancez à votre rythme : aucune limite de temps, vous pouvez vous arrêter et reprendre." }),
      liste(C.modules.map(function (m, i) { return "Module " + (i + 1) + " · " + m.titre + " (environ " + m.duree_min + " min)"; })),
      C.prerequis && C.prerequis.length ? h("h3", { texte: "Prérequis" }) : null,
      C.prerequis && C.prerequis.length ? liste(C.prerequis) : null,
      h("h3", { texte: "Assistance" }),
      assist.length ? liste(assist) : h("p", { classe: C.apercu ? "media" : "", texte: C.apercu ? "Contacts et délais d’assistance à compléter avant la mise en ligne." : "Contactez votre organisme de formation." }),
      h("div", { classe: "actions" }, [bouton(reprise ? "Reprendre" : "Commencer", "b1", function () { aller(reprise ? pageDeReprise() : 1); })].concat(reprise ? [bouton("Recommencer depuis le début", "b2", function () { etat = { p: 0, v: {}, r: {} }; enregistrer(); aller(1); })] : [])),
      mentions(),
    ];
  }

  function pageModule(i) {
    var m = C.modules[i];
    return [
      h("div", { classe: "etiquette", texte: "Module " + (i + 1) + " sur " + C.modules.length }),
      h("h2", { texte: m.titre }),
      h("p", { texte: "À la fin de ce module, vous saurez : " + m.objectif_operationnel }),
      h("p", { classe: "note", texte: "Environ " + m.duree_min + " minutes · " + m.ecrans.length + " écran(s)" + (m.production ? " · Vous repartirez avec : " + m.production : "") }),
      m.rappel_actif ? h("div", { classe: "encadre accent" }, [h("b", { texte: "Avant de commencer, de mémoire" }), paragraphes(m.rappel_actif), h("p", { classe: "note", texte: "Prenez un moment pour répondre dans votre tête avant de continuer : se rappeler fixe ce que l’on a appris." })]) : null,
    ];
  }

  function pageEcran(n) {
    var e = ECRANS[n];
    var badges = [];
    if (e.evaluation === "finale") badges.push(h("span", { classe: "badge eval", texte: "Évaluation finale" }));
    else if (e.evaluation === "formative") badges.push(h("span", { classe: "badge forma", texte: "Entraînement noté" }));
    else if (e.evaluation === "positionnement") badges.push(h("span", { classe: "badge forma", texte: "Positionnement" }));
    var bloc = [
      h("div", { classe: "etiquette" }, ["Module " + (e.module + 1) + " · " + C.modules[e.module].titre].concat(badges)),
      h("h2", { texte: e.titre }),
      paragraphes(e.contenu, "contenu"),
    ];
    if (e.medias && C.apercu) bloc.push(h("div", { classe: "media" }, [h("b", { texte: "Média à produire (aperçu seulement) : " }), e.medias]));
    if (e.activite && ACTIVITES[e.activite.genre]) {
      var deja = etat.r[n];
      bloc.push(h("div", { classe: "activite" }, [
        deja !== undefined && deja >= 0 ? h("p", { classe: "note", texte: "Vous avez déjà fait cette activité : vous pouvez la refaire pour vous entraîner (le premier résultat est conservé)." }) : null,
        ACTIVITES[e.activite.genre](e.activite, function (note) { noter(n, note); majPied(); }, e),
      ]));
    } else if (C.apercu) {
      bloc.push(h("p", { classe: "media", texte: "Activité pas encore produite pour cet écran." }));
    }
    return bloc;
  }

  function pageFin() {
    var score = noteFinale(C, resultats());
    var revoir = [];
    ECRANS.forEach(function (e, i) { if (e.notee && typeof etat.r[i] === "number" && etat.r[i] >= 0 && etat.r[i] < 0.6) revoir.push(i); });
    var notes = notesLocales(), productions = [];
    ECRANS.forEach(function (e) { if (notes[e.id]) productions.push(e.titre + "\n\n" + notes[e.id]); });
    return [
      h("div", { classe: "etiquette", texte: "Bilan" }),
      h("h2", { texte: "Fin du module" }),
      score === null ? h("p", { texte: "Les activités notées n’ont pas encore été faites." }) : h("div", {}, [
        h("p", { classe: "score " + (score >= C.seuil ? "ok" : "ko"), texte: score + " %" }),
        h("p", { texte: score >= C.seuil ? "Seuil de réussite atteint (" + C.seuil + " %)." : "Seuil de réussite : " + C.seuil + " %. Reprenez les écrans ci-dessous, puis refaites l’évaluation." }),
      ]),
      h("p", { classe: "note", texte: nbVus() + " écran(s) vu(s) sur " + ECRANS.length + "." }),
      revoir.length ? h("h3", { texte: "À revoir" }) : null,
      revoir.length ? h("ul", { classe: "liste" }, revoir.map(function (i) {
        return h("li", {}, [h("button", { type: "button", classe: "lien", onclick: function () { aller(pageDeLEcran(i)); } }, [ECRANS[i].titre])]);
      })) : null,
      productions.length ? h("div", { classe: "actions" }, [bouton("Télécharger mes productions", "b2", function () { telecharger("mes-productions.txt", productions.join("\n\n----------\n\n")); })]) : null,
      mentions(),
    ];
  }

  /** Reprise : le premier écran pas encore vu (à défaut, le bilan). */
  function pageDeReprise() {
    for (var i = 0; i < ECRANS.length; i++) if (!etat.v[i]) return pageDeLEcran(i);
    return PAGES.length - 1;
  }
  function pageDeLEcran(n) { for (var i = 0; i < PAGES.length; i++) if (PAGES[i].n === n) return i; return 0; }

  /* ------------------------------------------------------------ navigation */

  var prec = document.getElementById("prec"), suiv = document.getElementById("suiv"), pos = document.getElementById("pos"), barre = document.getElementById("barre");
  function majPied() {
    var pg = PAGES[etat.p];
    prec.disabled = etat.p === 0;
    // Sur l'accueil, le bouton « Commencer » (ou « Reprendre ») de la page suffit
    suiv.hidden = etat.p === 0 || etat.p === PAGES.length - 1;
    suiv.textContent = PAGES[etat.p + 1] && PAGES[etat.p + 1].k === "fin" ? "Terminer" : "Suivant";
    pos.textContent = pg.k === "ecran" ? "Écran " + (pg.n + 1) + " sur " + ECRANS.length : pg.k === "module" ? "Module " + (pg.m + 1) : pg.k === "fin" ? "Bilan" : "Accueil";
    barre.style.width = Math.round((nbVus() / Math.max(1, ECRANS.length)) * 100) + "%";
    barre.parentNode.setAttribute("aria-valuenow", String(nbVus()));
  }
  function aller(p) {
    etat.p = Math.max(0, Math.min(PAGES.length - 1, p));
    var pg = PAGES[etat.p];
    if (pg.k === "ecran") etat.v[pg.n] = 1;
    var contenu = pg.k === "accueil" ? pageAccueil() : pg.k === "module" ? pageModule(pg.m) : pg.k === "ecran" ? pageEcran(pg.n) : pageFin();
    var carte = h("article", { classe: "carte" }, contenu);
    scene.replaceChildren(carte);
    enregistrer();
    majPied();
    window.scrollTo(0, 0);
    focaliser(carte);
  }
  prec.addEventListener("click", function () { aller(etat.p - 1); });
  suiv.addEventListener("click", function () { aller(etat.p + 1); });

  // Sommaire : dialogue au clavier (Échap ferme et rend le focus)
  var boutonSommaire = document.getElementById("sommaire");
  boutonSommaire.addEventListener("click", function () {
    var fermer = function () { voile.remove(); boutonSommaire.focus(); };
    var items = [h("li", {}, [h("button", { type: "button", classe: "aller", "aria-current": etat.p === 0 ? "page" : null, onclick: function () { fermer(); aller(0); } }, ["Accueil"])])];
    C.modules.forEach(function (m, i) {
      items.push(h("li", { classe: "m", texte: "Module " + (i + 1) + " · " + m.titre }));
      PAGES.forEach(function (pg, p) {
        if (pg.k !== "ecran" || pg.m !== i) return;
        items.push(h("li", {}, [h("button", { type: "button", classe: "aller", "aria-current": etat.p === p ? "page" : null, onclick: function () { fermer(); aller(p); } }, [ECRANS[pg.n].titre, etat.v[pg.n] ? h("span", { classe: "vu", "aria-label": "vu", texte: "✓" }) : null])]));
      });
    });
    items.push(h("li", {}, [h("button", { type: "button", classe: "aller", onclick: function () { fermer(); aller(PAGES.length - 1); } }, ["Bilan"])]));
    var nav = h("nav", { "aria-label": "Sommaire du module" }, [
      h("div", { classe: "actions entre" }, [h("h2", { texte: "Sommaire" }), bouton("Fermer", "b2", fermer)]),
      h("ol", {}, items),
    ]);
    var voile = h("div", { classe: "sommaire", role: "dialog", "aria-modal": "true", "aria-label": "Sommaire", onclick: function (ev) { if (ev.target === voile) fermer(); }, onkeydown: function (ev) { if (ev.key === "Escape") fermer(); } }, [nav]);
    document.body.appendChild(voile);
    (nav.querySelector("[aria-current=page]") || nav.querySelector("button")).focus();
  });

  var boutonAnim = document.getElementById("animations");
  boutonAnim.addEventListener("click", function () {
    var off = document.documentElement.classList.toggle("sans-animation");
    boutonAnim.setAttribute("aria-pressed", off ? "true" : "false");
  });

  aller(etat.p);
})(typeof window !== "undefined" ? window : this);
