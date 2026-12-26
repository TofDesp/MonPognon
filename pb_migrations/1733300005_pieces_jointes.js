/// <reference path="../pb_data/types.d.ts" />
// Pièces jointes d'une écriture (factures, photos...), reprises de l'ancienne base
// (EcritureDocument). Mêmes règles d'accès que les autres collections rattachées
// à un compte (chequiers, releves...).
migrate((app) => {
  const comptes = app.findCollectionByNameOrId("comptes");
  const ecritures = app.findCollectionByNameOrId("ecritures");

  const AUTH = '@request.auth.id != ""';
  const CPT_READ = "compte.owner = @request.auth.id || compte.lecteurs.id ?= @request.auth.id || compte.editeurs.id ?= @request.auth.id";
  const CPT_WRITE = "compte.owner = @request.auth.id || compte.editeurs.id ?= @request.auth.id";

  const col = new Collection({
    type: "base",
    name: "pieces_jointes",
    listRule: CPT_READ,
    viewRule: CPT_READ,
    createRule: AUTH,
    updateRule: CPT_WRITE,
    deleteRule: CPT_WRITE,
    fields: [
      { name: "ecriture", type: "relation", collectionId: ecritures.id, maxSelect: 1, required: true, cascadeDelete: true },
      { name: "compte", type: "relation", collectionId: comptes.id, maxSelect: 1, required: true, cascadeDelete: true },
      { name: "fichier", type: "file", maxSelect: 1, maxSize: 20000000 },
      { name: "libelle", type: "text" },
      { name: "type", type: "select", values: ["Facture", "Autre", "Photo"], maxSelect: 1 },
      { name: "date", type: "date" },
      { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_pj_ecriture ON pieces_jointes (ecriture)"],
  });
  app.save(col);
}, (app) => {
  try { app.delete(app.findCollectionByNameOrId("pieces_jointes")); } catch (_) {}
});
