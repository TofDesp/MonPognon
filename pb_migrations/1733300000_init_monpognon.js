/// <reference path="../pb_data/types.d.ts" />
// Mon Pognon — schéma initial (collections, champs, index, règles API)
// Montants : entiers en CENTIMES. Dates : champs date PocketBase.

migrate((app) => {
  const users = app.findCollectionByNameOrId("users");

  // users.invites = personnes avec qui l'utilisateur partage au moins un compte
  // (maintenu par hook) -> donne la lecture de ses référentiels.
  if (!users.fields.getByName("invites")) {
    users.fields.add(new RelationField({ name: "invites", collectionId: users.id, maxSelect: 999 }));
    app.save(users);
  }

  const AUTH = '@request.auth.id != ""';
  const OWN = "owner = @request.auth.id";
  const REF_READ = "owner = @request.auth.id || owner.invites.id ?= @request.auth.id";
  const CPT_READ = (p) =>
    `${p}owner = @request.auth.id || ${p}lecteurs.id ?= @request.auth.id || ${p}editeurs.id ?= @request.auth.id`;
  const CPT_WRITE = (p) => `${p}owner = @request.auth.id || ${p}editeurs.id ?= @request.auth.id`;

  const ts = [
    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
  ];
  const owner = { name: "owner", type: "relation", collectionId: users.id, maxSelect: 1, required: true };
  const txt = (name, extra) => Object.assign({ name, type: "text" }, extra || {});
  const int = (name) => ({ name, type: "number", onlyInt: true });
  const date = (name, required) => ({ name, type: "date", required: !!required });
  const bool = (name) => ({ name, type: "bool" });
  const sel = (name, values, required) => ({ name, type: "select", values, maxSelect: 1, required: !!required });
  const rel = (name, col, extra) =>
    Object.assign({ name, type: "relation", collectionId: col.id, maxSelect: 1 }, extra || {});

  const make = (def) => {
    const c = new Collection(Object.assign({ type: "base" }, def, { fields: def.fields.concat(ts) }));
    app.save(c);
    return c;
  };

  // ---------- Comptes ----------
  const comptes = make({
    name: "comptes",
    listRule: CPT_READ(""),
    viewRule: CPT_READ(""),
    createRule: `${AUTH} && @request.body.owner = @request.auth.id`,
    updateRule: OWN,
    deleteRule: OWN,
    fields: [
      txt("nom_court", { required: true, max: 30 }),
      txt("nom_long"),
      txt("banque"),
      txt("iban", { max: 40 }),
      sel("type", ["Courant", "Epargne"], true),
      sel("propriete", ["Perso", "Joint"], true),
      bool("cache"),
      int("solde_initial"),
      date("date_ouverture"),
      int("ordre"),
      owner,
      { name: "lecteurs", type: "relation", collectionId: users.id, maxSelect: 999 },
      { name: "editeurs", type: "relation", collectionId: users.id, maxSelect: 999 },
    ],
    indexes: ["CREATE INDEX idx_comptes_owner ON comptes (owner)"],
  });

  // ---------- Référentiels ----------
  const refRules = {
    listRule: REF_READ,
    viewRule: REF_READ,
    createRule: `${AUTH} && @request.body.owner = @request.auth.id`,
    updateRule: OWN,
    deleteRule: OWN,
  };

  const categories = make(Object.assign({
    name: "categories",
    fields: [
      txt("nom_court", { required: true, max: 30 }),
      txt("nom_long"),
      txt("couleur", { pattern: "^(#[0-9a-fA-F]{6})?$" }),
      txt("icone"),
      sel("type", ["Depense", "Revenu"], true),
      owner,
    ],
    indexes: ["CREATE INDEX idx_categories_owner ON categories (owner)"],
  }, refRules));

  const sousCategories = make(Object.assign({
    name: "sous_categories",
    fields: [
      txt("nom_court", { required: true, max: 30 }),
      txt("nom_long"),
      txt("couleur", { pattern: "^(#[0-9a-fA-F]{6})?$" }),
      txt("icone"),
      rel("categorie", categories, { required: true, cascadeDelete: true }),
      owner,
    ],
    indexes: ["CREATE INDEX idx_souscat_owner ON sous_categories (owner)"],
  }, refRules));

  const classeurs = make(Object.assign({
    name: "classeurs",
    fields: [txt("nom_court", { required: true, max: 30 }), txt("nom_long"), owner],
  }, refRules));

  const modes = make(Object.assign({
    name: "modes_paiement",
    fields: [
      txt("code", { required: true, pattern: "^[A-Z0-9]{3}$" }),
      txt("nom_court", { required: true, max: 30 }),
      txt("nom_long"),
      bool("est_cheque"),
      owner,
    ],
    indexes: ["CREATE UNIQUE INDEX idx_modes_owner_code ON modes_paiement (owner, code)"],
  }, refRules));

  const tiers = make(Object.assign({
    name: "tiers",
    fields: [
      txt("nom", { required: true }),
      sel("type", ["Personne", "Entreprise"], false),
      rel("categorie_defaut", categories),
      rel("sous_categorie_defaut", sousCategories),
      rel("mode_paiement_defaut", modes),
      owner,
    ],
    indexes: ["CREATE INDEX idx_tiers_owner ON tiers (owner)"],
  }, refRules));

  // ---------- Données rattachées à un compte ----------
  const cptRules = (p) => ({
    listRule: CPT_READ(p),
    viewRule: CPT_READ(p),
    createRule: AUTH, // droits vérifiés par hook (propriétaire ou éditeur du compte)
    updateRule: CPT_WRITE(p),
    deleteRule: CPT_WRITE(p),
  });

  make(Object.assign({
    name: "chequiers",
    fields: [
      rel("compte", comptes, { required: true, cascadeDelete: true }),
      rel("mode_paiement", modes, { required: true, cascadeDelete: true }),
      int("dernier_numero"),
    ],
    indexes: ["CREATE UNIQUE INDEX idx_chequiers ON chequiers (compte, mode_paiement)"],
  }, cptRules("compte.")));

  const releves = make(Object.assign({
    name: "releves",
    fields: [
      rel("compte", comptes, { required: true, cascadeDelete: true }),
      txt("numero", { required: true }),
      date("date_debut", true),
      date("date_fin", true),
      int("solde_precedent"),
      int("total_debit"),
      int("total_credit"),
      int("solde_final"),
      txt("commentaire"),
      bool("rapproche"),
    ],
    indexes: ["CREATE INDEX idx_releves_compte ON releves (compte, date_fin)"],
  }, cptRules("compte.")));

  const ecrFields = [
    rel("compte", comptes, { required: true, cascadeDelete: true }),
    date("date", true),
    rel("tiers", tiers),
    rel("mode_paiement", modes),
    txt("num_cheque"),
    rel("categorie", categories),
    rel("sous_categorie", sousCategories),
    rel("classeur", classeurs),
    int("debit"),
    int("credit"),
    txt("libelle"),
    txt("description"),
    txt("num_facture"),
    date("date_facture"),
    date("periode_facture_debut"),
    date("periode_facture_fin"),
    rel("compte_destinataire", comptes),
    { name: "ventilations", type: "json", maxSize: 200000 },
    owner,
  ];

  const ecritures = make(Object.assign({
    name: "ecritures",
    fields: ecrFields.concat([
      sel("rapprochement", ["B", "E", "R"], false),
      rel("releve", releves),
    ]),
    indexes: [
      "CREATE INDEX idx_ecritures_compte_date ON ecritures (compte, date)",
      "CREATE INDEX idx_ecritures_releve ON ecritures (releve)",
    ],
  }, cptRules("compte.")));
  ecritures.fields.add(new RelationField({ name: "ecriture_liee", collectionId: ecritures.id, maxSelect: 1 }));
  app.save(ecritures);

  const budget = make(Object.assign({
    name: "budget",
    fields: ecrFields.concat([
      sel("recurrence", ["Aucune", "Mensuelle", "Trimestrielle", "Annuelle"], true),
      date("date_fin"),
      int("nb_occurrences"),
      int("jour_du_mois"),
      { name: "mois", type: "json", maxSize: 1000 },
    ]),
    indexes: ["CREATE INDEX idx_budget_compte ON budget (compte)"],
  }, cptRules("compte.")));

  make(Object.assign({
    name: "budget_occurrences",
    fields: [
      rel("budget", budget, { required: true, cascadeDelete: true }),
      rel("compte", comptes, { required: true, cascadeDelete: true }),
      date("date_prevue", true),
      int("debit"),
      int("credit"),
      bool("realisee"),
      rel("ecriture", ecritures),
    ],
    indexes: ["CREATE INDEX idx_occ_compte_date ON budget_occurrences (compte, date_prevue)"],
  }, cptRules("compte.")));
}, (app) => {
  for (const n of ["budget_occurrences", "budget", "ecritures", "releves", "chequiers", "tiers",
    "modes_paiement", "classeurs", "sous_categories", "categories", "comptes"]) {
    try { app.delete(app.findCollectionByNameOrId(n)); } catch (_) {}
  }
});
