// Mon Pognon — fonctions partagées par les hooks (chargées via require dans chaque handler)

function getJSON(r, field) {
  const s = r.getString(field);
  if (!s || s === "null") return null;
  try { return JSON.parse(s); } catch (_) { return null; }
}

// Droits sur un compte : "owner" | "editeur" | "lecteur" | null
function droitCompte(app, compteId, userId) {
  if (!compteId || !userId) return null;
  let c;
  try { c = app.findRecordById("comptes", compteId); } catch (_) { return null; }
  if (c.getString("owner") === userId) return "owner";
  if (c.getStringSlice("editeurs").indexOf(userId) >= 0) return "editeur";
  if (c.getStringSlice("lecteurs").indexOf(userId) >= 0) return "lecteur";
  return null;
}

function peutEcrire(app, compteId, userId) {
  const d = droitCompte(app, compteId, userId);
  return d === "owner" || d === "editeur";
}

// Validation IBAN (format + clé modulo 97)
function ibanValide(iban) {
  const s = (iban || "").replace(/\s+/g, "").toUpperCase();
  if (!s) return true;
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$/.test(s)) return false;
  const r = s.slice(4) + s.slice(0, 4);
  let num = "";
  for (const ch of r) num += /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
  let rest = 0;
  for (let i = 0; i < num.length; i += 7) rest = parseInt(String(rest) + num.substr(i, 7), 10) % 97;
  return rest === 1;
}

// Contrôles communs écritures / budget : débit/crédit exclusifs, ventilations équilibrées
function controleMontants(r) {
  const d = r.getInt("debit"), c = r.getInt("credit");
  if (d < 0 || c < 0) throw new BadRequestError("Les montants doivent être positifs.");
  if (d > 0 && c > 0) throw new BadRequestError("Une écriture est soit au débit, soit au crédit.");
  // Un montant nul est autorisé : il sert à catégoriser des mouvements sans impact sur le solde
  // (ex. espèces reçues puis remboursées par virement), typiquement via une ventilation équilibrée.
  const v = getJSON(r, "ventilations");
  if (v && v.length) {
    let solde = 0;
    for (const l of v) {
      const ld = parseInt(l.debit || 0, 10), lc = parseInt(l.credit || 0, 10);
      if (ld < 0 || lc < 0 || (ld > 0 && lc > 0)) throw new BadRequestError("Ventilation invalide : débit OU crédit positif.");
      solde += lc - ld;
    }
    if (solde !== c - d) {
      throw new BadRequestError(`La somme des ventilations (${(solde / 100).toFixed(2)} €) doit être égale au montant de l'écriture (${((c - d) / 100).toFixed(2)} €).`);
    }
  }
}

// Recalcule users.invites du propriétaire = union lecteurs + éditeurs de ses comptes
function majInvites(app, ownerId) {
  if (!ownerId) return;
  const cs = app.findRecordsByFilter("comptes", "owner = {:o}", "", 0, 0, { o: ownerId });
  const set = {};
  for (const c of cs) {
    for (const u of c.getStringSlice("lecteurs")) set[u] = true;
    for (const u of c.getStringSlice("editeurs")) set[u] = true;
  }
  delete set[ownerId];
  const u = app.findRecordById("users", ownerId);
  u.set("invites", Object.keys(set));
  app.saveNoValidate(u);
}

// ---- Budget : génération des occurrences ----
function pad(n) { return (n < 10 ? "0" : "") + n; }
function dateStr(y, m, d) { // m : 1..12
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${pad(m)}-${pad(Math.min(d, last))} 00:00:00.000Z`;
}

function datesOccurrences(b) {
  const debut = b.getString("date").slice(0, 10);
  if (!debut) return [];
  const y0 = parseInt(debut.slice(0, 4), 10), m0 = parseInt(debut.slice(5, 7), 10), d0 = parseInt(debut.slice(8, 10), 10);
  const rec = b.getString("recurrence") || "Aucune";
  if (rec === "Aucune") return [dateStr(y0, m0, d0)];

  const jour = b.getInt("jour_du_mois") || d0;
  let fin = b.getString("date_fin").slice(0, 10);
  const nbMax = b.getInt("nb_occurrences") || 0;
  if (!fin) { // horizon par défaut : 24 mois
    fin = `${y0 + 2}-${pad(m0)}-${pad(d0)}`;
  }
  const mois = getJSON(b, "mois") || [];
  const pas = rec === "Mensuelle" ? 1 : rec === "Trimestrielle" ? 3 : 12;

  const out = [];
  for (let i = 0; i < 600; i++) {
    const idx = (m0 - 1) + i;
    const y = y0 + Math.floor(idx / 12), m = (idx % 12) + 1;
    const ds = dateStr(y, m, jour);
    if (ds.slice(0, 10) > fin) break;
    if (ds.slice(0, 10) < debut) continue;
    const retenu = mois.length ? mois.indexOf(m) >= 0 : (i % pas === 0);
    if (!retenu) continue;
    out.push(ds);
    if (nbMax && out.length >= nbMax) break;
  }
  return out;
}

function regenererOccurrences(app, b) {
  const existantes = app.findRecordsByFilter("budget_occurrences", "budget = {:b}", "", 0, 0, { b: b.id });
  const conservees = {};
  for (const o of existantes) {
    if (o.getBool("realisee") || o.getBool("ignoree")) conservees[o.getString("date_prevue").slice(0, 10)] = true;
    else app.delete(o);
  }
  const col = app.findCollectionByNameOrId("budget_occurrences");
  for (const ds of datesOccurrences(b)) {
    if (conservees[ds.slice(0, 10)]) continue;
    const o = new Record(col);
    o.set("budget", b.id);
    o.set("compte", b.getString("compte"));
    o.set("date_prevue", ds);
    o.set("debit", b.getInt("debit"));
    o.set("credit", b.getInt("credit"));
    o.set("realisee", false);
    app.save(o);
  }
}

// ---- Données par défaut d'un nouvel utilisateur ----
function seedUtilisateur(app, userId) {
  const cat = app.findCollectionByNameOrId("categories");
  const mp = app.findCollectionByNameOrId("modes_paiement");
  const cats = [
    ["Alimentation", "Courses et alimentation", "#e67e22", "shopping-cart", "Depense"],
    ["Logement", "Loyer, charges, énergie", "#8e44ad", "home", "Depense"],
    ["Transport", "Carburant, transports, entretien", "#2980b9", "car", "Depense"],
    ["Santé", "Santé et mutuelle", "#c0392b", "heart-pulse", "Depense"],
    ["Loisirs", "Sorties, vacances, sport", "#16a085", "party-popper", "Depense"],
    ["Impôts", "Impôts et taxes", "#7f8c8d", "landmark", "Depense"],
    ["Divers", "Dépenses diverses", "#95a5a6", "shapes", "Depense"],
    ["Salaire", "Salaires et traitements", "#27ae60", "briefcase", "Revenu"],
    ["Autres revenus", "Remboursements, aides, ventes", "#2ecc71", "piggy-bank", "Revenu"],
  ];
  for (const c of cats) {
    const r = new Record(cat);
    r.set("nom_court", c[0]); r.set("nom_long", c[1]); r.set("couleur", c[2]);
    r.set("icone", c[3]); r.set("type", c[4]); r.set("owner", userId);
    app.save(r);
  }
  const modes = [
    ["CBC", "CB", "Carte bancaire", false],
    ["CHQ", "Chèque", "Chèque", true],
    ["VIR", "Virement", "Virement", false],
    ["PRL", "Prélèvement", "Prélèvement", false],
    ["ESP", "Espèces", "Espèces", false],
  ];
  for (const m of modes) {
    const r = new Record(mp);
    r.set("code", m[0]); r.set("nom_court", m[1]); r.set("nom_long", m[2]);
    r.set("est_cheque", m[3]); r.set("owner", userId);
    app.save(r);
  }
}

// ---- Virements : écriture miroir liée ----
function virement(app, id, autoriserCreation) {
  const src = app.findRecordById("ecritures", id);
  const dest = src.getString("compte_destinataire");
  const lieeId = src.getString("ecriture_liee");

  let mode = src.getString("mode_paiement");
  if (mode) {
    try { if (app.findRecordById("modes_paiement", mode).getBool("est_cheque")) mode = ""; } catch (_) { mode = ""; }
  }
  const v = {
    compte: dest,
    compte_destinataire: src.getString("compte"),
    date: src.getString("date"),
    debit: src.getInt("credit"),
    credit: src.getInt("debit"),
    libelle: src.getString("libelle"),
    description: src.getString("description"),
    tiers: src.getString("tiers"),
    categorie: src.getString("categorie"),
    sous_categorie: src.getString("sous_categorie"),
    classeur: src.getString("classeur"),
    mode_paiement: mode,
  };

  if (!dest && lieeId) {
    app.db().newQuery("UPDATE ecritures SET ecriture_liee = '' WHERE id = {:a} OR id = {:b}").bind({ a: src.id, b: lieeId }).execute();
    try { app.delete(app.findRecordById("ecritures", lieeId)); } catch (_) {}
    return;
  }
  if (!dest) return;

  if (!lieeId) {
    if (!autoriserCreation) return;
    const m = new Record(app.findCollectionByNameOrId("ecritures"));
    for (const k in v) m.set(k, v[k]);
    m.set("ecriture_liee", src.id);
    app.save(m);
    app.db().newQuery("UPDATE ecritures SET ecriture_liee = {:m} WHERE id = {:s}").bind({ m: m.id, s: src.id }).execute();
    return;
  }

  let m;
  try { m = app.findRecordById("ecritures", lieeId); } catch (_) { return; }
  let diff = false;
  for (const k in v) {
    const cur = (k === "debit" || k === "credit") ? m.getInt(k) : m.getString(k);
    if (String(cur) !== String(v[k])) { diff = true; m.set(k, v[k]); }
  }
  if (diff) app.save(m);
}

module.exports = {
  virement,
  getJSON, droitCompte, peutEcrire, ibanValide, controleMontants, majInvites,
  datesOccurrences, regenererOccurrences, seedUtilisateur,
};
