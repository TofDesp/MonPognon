/// <reference path="../pb_data/types.d.ts" />
// Mon Pognon — règles de gestion (hooks) et routes métier /api/mp/*
// Chaque handler PocketBase est isolé : les utilitaires sont chargés via require().

// =====================================================================
// Utilisateurs : données par défaut à l'inscription
// =====================================================================
onRecordAfterCreateSuccess((e) => {
  const u = require(`${__hooks}/mp_utils.js`);
  try { u.seedUtilisateur(e.app, e.record.id); } catch (err) { console.log("seed:", err); }
  e.next();
}, "users");

// =====================================================================
// Comptes
// =====================================================================
onRecordValidate((e) => {
  const u = require(`${__hooks}/mp_utils.js`);
  const iban = e.record.getString("iban").replace(/\s+/g, "").toUpperCase();
  e.record.set("iban", iban);
  if (!u.ibanValide(iban)) throw new BadRequestError("IBAN invalide (format ou clé de contrôle).");
  e.next();
}, "comptes");

onRecordAfterCreateSuccess((e) => {
  require(`${__hooks}/mp_utils.js`).majInvites(e.app, e.record.getString("owner"));
  e.next();
}, "comptes");
onRecordAfterUpdateSuccess((e) => {
  require(`${__hooks}/mp_utils.js`).majInvites(e.app, e.record.getString("owner"));
  e.next();
}, "comptes");
onRecordAfterDeleteSuccess((e) => {
  try { require(`${__hooks}/mp_utils.js`).majInvites(e.app, e.record.getString("owner")); } catch (_) {}
  e.next();
}, "comptes");

// =====================================================================
// Droits d'écriture sur le compte (création / modification via l'API)
// =====================================================================
onRecordCreateRequest((e) => {
  if (!e.hasSuperuserAuth()) {
    const u = require(`${__hooks}/mp_utils.js`);
    const uid = e.auth ? e.auth.id : "";
    if (!u.peutEcrire(e.app, e.record.getString("compte"), uid)) {
      throw new ForbiddenError("Vous n'avez pas le droit d'écrire sur ce compte.");
    }
    const dest = e.record.getString("compte_destinataire");
    if (dest && !u.peutEcrire(e.app, dest, uid)) {
      throw new ForbiddenError("Vous n'avez pas le droit d'écrire sur le compte destinataire.");
    }
  }
  e.next();
}, "ecritures", "budget", "releves", "chequiers", "budget_occurrences");

onRecordUpdateRequest((e) => {
  if (!e.hasSuperuserAuth()) {
    const u = require(`${__hooks}/mp_utils.js`);
    const uid = e.auth ? e.auth.id : "";
    if (!u.peutEcrire(e.app, e.record.getString("compte"), uid)) {
      throw new ForbiddenError("Vous n'avez pas le droit d'écrire sur ce compte.");
    }
    const dest = e.record.getString("compte_destinataire");
    if (dest && dest !== e.record.original().getString("compte_destinataire") && !u.peutEcrire(e.app, dest, uid)) {
      throw new ForbiddenError("Vous n'avez pas le droit d'écrire sur le compte destinataire.");
    }
  }
  e.next();
}, "ecritures", "budget", "releves", "chequiers", "budget_occurrences");

// =====================================================================
// Écritures : propriétaire, montants, ventilations, chèques, verrou relevé
// =====================================================================
onRecordCreate((e) => {
  const u = require(`${__hooks}/mp_utils.js`);
  const r = e.record;
  r.set("owner", e.app.findRecordById("comptes", r.getString("compte")).getString("owner"));
  u.controleMontants(r);
  if (r.getString("compte_destinataire") === r.getString("compte")) {
    throw new BadRequestError("Le compte destinataire doit être différent du compte.");
  }

  // Verrou : impossible de rattacher à un relevé déjà rapproché
  const rel = r.getString("releve");
  if (rel && e.app.findRecordById("releves", rel).getBool("rapproche")) {
    throw new BadRequestError("Ce relevé est rapproché : annulez le rapprochement pour le modifier.");
  }

  // Numérotation automatique des chèques (par compte et par mode de paiement)
  const mpId = r.getString("mode_paiement");
  if (mpId) {
    const mp = e.app.findRecordById("modes_paiement", mpId);
    if (mp.getBool("est_cheque")) {
      let ch;
      try {
        ch = e.app.findFirstRecordByFilter("chequiers", "compte = {:c} && mode_paiement = {:m}", { c: r.getString("compte"), m: mpId });
      } catch (_) {
        ch = new Record(e.app.findCollectionByNameOrId("chequiers"));
        ch.set("compte", r.getString("compte"));
        ch.set("mode_paiement", mpId);
        ch.set("dernier_numero", 0);
      }
      let num = r.getString("num_cheque").trim();
      if (!num) {
        num = String(ch.getInt("dernier_numero") + 1);
        r.set("num_cheque", num);
      }
      const n = parseInt(num, 10);
      if (!isNaN(n) && n > ch.getInt("dernier_numero")) {
        ch.set("dernier_numero", n);
        e.app.save(ch);
      } else if (!ch.id) {
        e.app.save(ch);
      }
    }
  }
  e.next();
}, "ecritures");

onRecordUpdate((e) => {
  const u = require(`${__hooks}/mp_utils.js`);
  const r = e.record;
  const o = r.original();
  const lock = (relId) => relId && e.app.findRecordById("releves", relId).getBool("rapproche");
  if (lock(o.getString("releve")) || lock(r.getString("releve"))) {
    throw new BadRequestError("Cette écriture appartient à un relevé rapproché : annulez le rapprochement pour la modifier.");
  }
  r.set("owner", e.app.findRecordById("comptes", r.getString("compte")).getString("owner"));
  u.controleMontants(r);
  if (r.getString("compte_destinataire") === r.getString("compte")) {
    throw new BadRequestError("Le compte destinataire doit être différent du compte.");
  }
  e.next();
}, "ecritures");

onRecordDelete((e) => {
  const rel = e.record.getString("releve");
  if (rel) {
    let locked = false;
    try { locked = e.app.findRecordById("releves", rel).getBool("rapproche"); } catch (_) {}
    if (locked) throw new BadRequestError("Cette écriture appartient à un relevé rapproché : annulez le rapprochement pour la supprimer.");
  }
  e.next();
}, "ecritures");

// =====================================================================
// Virements entre comptes : écriture miroir liée
// =====================================================================
onRecordAfterCreateSuccess((e) => {
  try { require(`${__hooks}/mp_utils.js`).virement(e.app, e.record.id, true); } catch (err) { console.log("virement:", err); }
  e.next();
}, "ecritures");
onRecordAfterUpdateSuccess((e) => {
  // création du miroir uniquement si le virement vient d'être ajouté à une écriture existante
  const nouveau = !e.record.original().getString("compte_destinataire");
  try { require(`${__hooks}/mp_utils.js`).virement(e.app, e.record.id, nouveau); } catch (err) { console.log("virement:", err); }
  e.next();
}, "ecritures");

onRecordAfterDeleteSuccess((e) => {
  const lieeId = e.record.getString("ecriture_liee");
  if (lieeId) {
    try {
      e.app.db().newQuery("UPDATE ecritures SET ecriture_liee = '' WHERE id = {:b}").bind({ b: lieeId }).execute();
      e.app.delete(e.app.findRecordById("ecritures", lieeId));
    } catch (_) {}
  }
  e.next();
}, "ecritures");

// =====================================================================
// Relevés : équation de solde, verrou après rapprochement
// =====================================================================
onRecordValidate((e) => {
  const r = e.record;
  const calc = r.getInt("solde_precedent") - r.getInt("total_debit") + r.getInt("total_credit");
  if (calc !== r.getInt("solde_final")) {
    throw new BadRequestError(`Solde incohérent : précédent − débit + crédit = ${(calc / 100).toFixed(2)} € ≠ solde final ${(r.getInt("solde_final") / 100).toFixed(2)} €.`);
  }
  if (r.getString("date_fin") < r.getString("date_debut")) {
    throw new BadRequestError("La date de fin doit être postérieure à la date de début.");
  }
  e.next();
}, "releves");

onRecordUpdate((e) => {
  if (e.record.original().getBool("rapproche") && e.record.getBool("rapproche")) {
    throw new BadRequestError("Relevé rapproché : annulez le rapprochement pour le modifier.");
  }
  e.next();
}, "releves");

onRecordDelete((e) => {
  if (e.record.getBool("rapproche")) throw new BadRequestError("Relevé rapproché : annulez le rapprochement pour le supprimer.");
  e.next();
}, "releves");

// =====================================================================
// Budget : contrôles + génération des occurrences
// =====================================================================
onRecordCreate((e) => {
  const u = require(`${__hooks}/mp_utils.js`);
  e.record.set("owner", e.app.findRecordById("comptes", e.record.getString("compte")).getString("owner"));
  u.controleMontants(e.record);
  e.next();
}, "budget");
onRecordUpdate((e) => {
  const u = require(`${__hooks}/mp_utils.js`);
  e.record.set("owner", e.app.findRecordById("comptes", e.record.getString("compte")).getString("owner"));
  u.controleMontants(e.record);
  e.next();
}, "budget");

onRecordAfterCreateSuccess((e) => {
  require(`${__hooks}/mp_utils.js`).regenererOccurrences(e.app, e.record);
  e.next();
}, "budget");
onRecordAfterUpdateSuccess((e) => {
  require(`${__hooks}/mp_utils.js`).regenererOccurrences(e.app, e.record);
  e.next();
}, "budget");

// =====================================================================
// ROUTES MÉTIER
// =====================================================================
// Soldes réel / rapproché / projeté pour tous les comptes accessibles
routerAdd("GET", "/api/mp/soldes", (e) => {
  const acces = "(c.owner = {:u} OR EXISTS (SELECT 1 FROM json_each(c.lecteurs) WHERE value = {:u}) OR EXISTS (SELECT 1 FROM json_each(c.editeurs) WHERE value = {:u}))";
  const d = (e.request.url.query().get("date") || new Date().toISOString().slice(0, 10)) + " 23:59:59.999Z";
  const rows = arrayOf(new DynamicModel({ id: "", reel: 0, rapproche: 0, pointe: 0, prevu: 0 }));
  e.app.db().newQuery(`
    SELECT c.id AS id,
      c.solde_initial + COALESCE((SELECT SUM(credit - debit) FROM ecritures e WHERE e.compte = c.id), 0) AS reel,
      c.solde_initial + COALESCE((SELECT SUM(credit - debit) FROM ecritures e WHERE e.compte = c.id AND e.rapprochement = 'R'), 0) AS rapproche,
      c.solde_initial + COALESCE((SELECT SUM(credit - debit) FROM ecritures e WHERE e.compte = c.id AND e.rapprochement IN ('B','E','R')), 0) AS pointe,
      COALESCE((SELECT SUM(credit - debit) FROM budget_occurrences o WHERE o.compte = c.id AND NOT o.realisee AND o.date_prevue <= {:d}), 0) AS prevu
    FROM comptes c WHERE ${acces}`).bind({ u: e.auth.id, d: d }).all(rows);
  const out = rows.map((r) => ({ id: r.id, reel: r.reel, rapproche: r.rapproche, pointe: r.pointe, projete: r.reel + r.prevu }));
  return e.json(200, out);
}, $apis.requireAuth());

// Solde cumulé d'un compte avant une date donnée (point de départ du solde progressif
// quand l'écran n'affiche qu'une période récente, pour éviter de charger tout l'historique)
routerAdd("GET", "/api/mp/comptes/{id}/solde-avant", (e) => {
  const u = require(`${__hooks}/mp_utils.js`);
  const compteId = e.request.pathValue("id");
  if (!u.droitCompte(e.app, compteId, e.auth.id)) throw new ForbiddenError("Accès refusé.");
  const compte = e.app.findRecordById("comptes", compteId);
  const avant = (e.request.url.query().get("avant") || "0000-01-01") + " 00:00:00.000Z";
  const res = new DynamicModel({ s: 0 });
  e.app.db().newQuery("SELECT COALESCE(SUM(credit - debit), 0) AS s FROM ecritures WHERE compte = {:c} AND date < {:d}")
    .bind({ c: compteId, d: avant }).one(res);
  return e.json(200, { solde: compte.getInt("solde_initial") + res.s });
}, $apis.requireAuth());

// Dépenses / revenus par catégorie (hors virements, ventilations éclatées)
routerAdd("GET", "/api/mp/stats", (e) => {
  const acces = "(c.owner = {:u} OR EXISTS (SELECT 1 FROM json_each(c.lecteurs) WHERE value = {:u}) OR EXISTS (SELECT 1 FROM json_each(c.editeurs) WHERE value = {:u}))";
  const q = e.request.url.query();
  const du = (q.get("du") || "0000-01-01") + " 00:00:00.000Z";
  const au = (q.get("au") || "9999-12-31") + " 23:59:59.999Z";
  const compte = q.get("compte") || "";
  const inclCaches = q.get("caches") === "1";
  const where = `e.date >= {:du} AND e.date <= {:au} AND COALESCE(e.compte_destinataire, '') = ''
    AND e.compte IN (SELECT c.id FROM comptes c WHERE ${acces} ${inclCaches ? "" : "AND NOT c.cache"})
    ${compte ? "AND e.compte = {:compte}" : ""}`;
  const nv = "(CASE WHEN json_valid(e.ventilations) THEN (CASE WHEN json_type(e.ventilations) = 'array' THEN json_array_length(e.ventilations) ELSE 0 END) ELSE 0 END)";
  const rows = arrayOf(new DynamicModel({ categorie: "", debit: 0, credit: 0 }));
  e.app.db().newQuery(`
    SELECT COALESCE(cat, '') AS categorie, SUM(d) AS debit, SUM(cr) AS credit FROM (
      SELECT e.categorie AS cat, e.debit AS d, e.credit AS cr FROM ecritures e WHERE ${where} AND ${nv} = 0
      UNION ALL
      SELECT json_extract(v.value, '$.categorie'), CAST(COALESCE(json_extract(v.value, '$.debit'), 0) AS INTEGER),
             CAST(COALESCE(json_extract(v.value, '$.credit'), 0) AS INTEGER)
      FROM ecritures e, json_each(CASE WHEN json_valid(e.ventilations) THEN e.ventilations ELSE '[]' END) v
      WHERE ${where} AND ${nv} > 0
    ) GROUP BY cat`).bind({ u: e.auth.id, du: du, au: au, compte: compte }).all(rows);
  return e.json(200, rows.map((r) => ({ categorie: r.categorie, debit: r.debit, credit: r.credit })));
}, $apis.requireAuth());

// Nombre d'écritures par tiers (tous comptes accessibles), pour la liste des tiers
routerAdd("GET", "/api/mp/tiers/comptages", (e) => {
  const acces = "(c.owner = {:u} OR EXISTS (SELECT 1 FROM json_each(c.lecteurs) WHERE value = {:u}) OR EXISTS (SELECT 1 FROM json_each(c.editeurs) WHERE value = {:u}))";
  const rows = arrayOf(new DynamicModel({ tiers: "", n: 0 }));
  e.app.db().newQuery(`
    SELECT e.tiers AS tiers, COUNT(*) AS n FROM ecritures e
    WHERE e.tiers != '' AND e.compte IN (SELECT c.id FROM comptes c WHERE ${acces})
    GROUP BY e.tiers`).bind({ u: e.auth.id }).all(rows);
  const out = {};
  for (const r of rows) out[r.tiers] = r.n;
  return e.json(200, out);
}, $apis.requireAuth());

// Nombre d'écritures par catégorie, sous-catégorie, compte, classeur ou mode de paiement (tous comptes accessibles), pour les référentiels
routerAdd("GET", "/api/mp/comptages/{champ}", (e) => {
  const champ = e.request.pathValue("champ");
  const champsValides = ["categorie", "sous_categorie", "compte", "classeur", "mode_paiement"];
  if (!champsValides.includes(champ)) throw new BadRequestError("Champ invalide.");
  const acces = "(c.owner = {:u} OR EXISTS (SELECT 1 FROM json_each(c.lecteurs) WHERE value = {:u}) OR EXISTS (SELECT 1 FROM json_each(c.editeurs) WHERE value = {:u}))";
  const rows = arrayOf(new DynamicModel({ v: "", n: 0 }));
  e.app.db().newQuery(`
    SELECT e.${champ} AS v, COUNT(*) AS n FROM ecritures e
    WHERE e.${champ} != '' AND e.compte IN (SELECT c.id FROM comptes c WHERE ${acces})
    GROUP BY e.${champ}`).bind({ u: e.auth.id }).all(rows);
  const out = {};
  for (const r of rows) out[r.v] = r.n;
  return e.json(200, out);
}, $apis.requireAuth());

// Valider le rapprochement d'un relevé
routerAdd("POST", "/api/mp/releves/{id}/valider", (e) => {
  const u = require(`${__hooks}/mp_utils.js`);
  const rel = e.app.findRecordById("releves", e.request.pathValue("id"));
  if (!u.peutEcrire(e.app, rel.getString("compte"), e.auth.id)) throw new ForbiddenError("Accès refusé.");
  if (rel.getBool("rapproche")) throw new BadRequestError("Ce relevé est déjà rapproché.");
  const res = new DynamicModel({ d: 0, c: 0, n: 0 });
  e.app.db().newQuery("SELECT COALESCE(SUM(debit),0) AS d, COALESCE(SUM(credit),0) AS c, COUNT(*) AS n FROM ecritures WHERE releve = {:r}")
    .bind({ r: rel.id }).one(res);
  const ecart = rel.getInt("solde_precedent") - res.d + res.c - rel.getInt("solde_final");
  if (ecart !== 0) {
    throw new BadRequestError(`Écart de ${(ecart / 100).toFixed(2)} € entre les écritures pointées et le relevé.`);
  }
  e.app.runInTransaction((tx) => {
    for (const ec of tx.findRecordsByFilter("ecritures", "releve = {:r}", "", 0, 0, { r: rel.id })) {
      if (ec.getString("rapprochement") !== "R") { ec.set("rapprochement", "R"); tx.save(ec); }
    }
    const r2 = tx.findRecordById("releves", rel.id);
    r2.set("rapproche", true);
    tx.save(r2);
  });
  return e.json(200, { ok: true, ecritures: res.n });
}, $apis.requireAuth());

// Annuler le rapprochement d'un relevé
routerAdd("POST", "/api/mp/releves/{id}/annuler", (e) => {
  const u = require(`${__hooks}/mp_utils.js`);
  const rel = e.app.findRecordById("releves", e.request.pathValue("id"));
  if (!u.peutEcrire(e.app, rel.getString("compte"), e.auth.id)) throw new ForbiddenError("Accès refusé.");
  e.app.runInTransaction((tx) => {
    const r2 = tx.findRecordById("releves", rel.id);
    r2.set("rapproche", false);
    tx.save(r2);
    for (const ec of tx.findRecordsByFilter("ecritures", "releve = {:r}", "", 0, 0, { r: rel.id })) {
      ec.set("rapprochement", "E"); tx.save(ec);
    }
  });
  return e.json(200, { ok: true });
}, $apis.requireAuth());

// Réaliser une occurrence budgétaire -> écriture de compte
routerAdd("POST", "/api/mp/occurrences/{id}/realiser", (e) => {
  const u = require(`${__hooks}/mp_utils.js`);
  const occ = e.app.findRecordById("budget_occurrences", e.request.pathValue("id"));
  if (!u.peutEcrire(e.app, occ.getString("compte"), e.auth.id)) throw new ForbiddenError("Accès refusé.");
  if (occ.getBool("realisee")) throw new BadRequestError("Occurrence déjà réalisée.");
  const b = e.app.findRecordById("budget", occ.getString("budget"));
  const body = e.requestInfo().body || {};
  const debit = body.debit !== undefined ? parseInt(body.debit, 10) : occ.getInt("debit");
  const credit = body.credit !== undefined ? parseInt(body.credit, 10) : occ.getInt("credit");
  let ecrId = "";
  e.app.runInTransaction((tx) => {
    const ec = new Record(tx.findCollectionByNameOrId("ecritures"));
    for (const f of ["compte", "tiers", "mode_paiement", "categorie", "sous_categorie", "classeur", "libelle",
      "description", "num_facture", "date_facture", "periode_facture_debut", "periode_facture_fin", "compte_destinataire"]) {
      ec.set(f, b.get(f));
    }
    ec.set("date", body.date ? body.date + " 00:00:00.000Z" : occ.getString("date_prevue"));
    ec.set("debit", debit);
    ec.set("credit", credit);
    if (debit === b.getInt("debit") && credit === b.getInt("credit")) ec.set("ventilations", b.get("ventilations"));
    tx.save(ec);
    occ.set("realisee", true);
    occ.set("ecriture", ec.id);
    occ.set("debit", debit);
    occ.set("credit", credit);
    tx.save(occ);
    ecrId = ec.id;
  });
  return e.json(200, { ok: true, ecriture: ecrId });
}, $apis.requireAuth());

// Ignorer une occurrence budgétaire : masquée définitivement, sans créer d'écriture
routerAdd("POST", "/api/mp/occurrences/{id}/ignorer", (e) => {
  const u = require(`${__hooks}/mp_utils.js`);
  const occ = e.app.findRecordById("budget_occurrences", e.request.pathValue("id"));
  if (!u.peutEcrire(e.app, occ.getString("compte"), e.auth.id)) throw new ForbiddenError("Accès refusé.");
  if (occ.getBool("realisee")) throw new BadRequestError("Occurrence déjà réalisée.");
  occ.set("ignoree", true);
  e.app.save(occ);
  return e.json(200, { ok: true });
}, $apis.requireAuth());

// Partage d'un compte : liste
routerAdd("GET", "/api/mp/comptes/{id}/partage", (e) => {
  const c = e.app.findRecordById("comptes", e.request.pathValue("id"));
  if (c.getString("owner") !== e.auth.id) throw new ForbiddenError("Seul le propriétaire gère les partages.");
  const out = [];
  const add = (ids, droit) => {
    for (const id of ids) {
      try {
        const usr = e.app.findRecordById("users", id);
        out.push({ id: id, email: usr.getString("email"), name: usr.getString("name"), droit: droit });
      } catch (_) {}
    }
  };
  add(c.getStringSlice("lecteurs"), "lecture");
  add(c.getStringSlice("editeurs"), "ecriture");
  return e.json(200, out);
}, $apis.requireAuth());

// Partage d'un compte : ajouter / modifier / retirer ({email, droit: lecture|ecriture|aucun})
routerAdd("POST", "/api/mp/comptes/{id}/partage", (e) => {
  const c = e.app.findRecordById("comptes", e.request.pathValue("id"));
  if (c.getString("owner") !== e.auth.id) throw new ForbiddenError("Seul le propriétaire gère les partages.");
  const body = e.requestInfo().body || {};
  const droit = String(body.droit || "");
  if (["lecture", "ecriture", "aucun"].indexOf(droit) < 0) throw new BadRequestError("Droit invalide.");
  let usr;
  try { usr = e.app.findAuthRecordByEmail("users", String(body.email || "").trim().toLowerCase()); }
  catch (_) { throw new BadRequestError("Aucun utilisateur avec cet e-mail : il doit d'abord créer son compte Mon Pognon."); }
  if (usr.id === e.auth.id) throw new BadRequestError("Vous êtes déjà propriétaire de ce compte.");
  const lect = c.getStringSlice("lecteurs").filter((x) => x !== usr.id);
  const edit = c.getStringSlice("editeurs").filter((x) => x !== usr.id);
  if (droit === "lecture") lect.push(usr.id);
  if (droit === "ecriture") edit.push(usr.id);
  c.set("lecteurs", lect);
  c.set("editeurs", edit);
  e.app.save(c);
  return e.json(200, { ok: true });
}, $apis.requireAuth());
