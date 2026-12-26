/// <reference path="../pb_data/types.d.ts" />
// Coordonnées des tiers (adresse, contact, SIRET) — pour reprendre les données
// de l'ancienne base (TiersAdresse, TiersInstruction).
migrate((app) => {
  const col = app.findCollectionByNameOrId("tiers");
  const names = ["adresse", "code_postal", "ville", "pays", "telephone", "email", "siret", "instructions"];
  for (const name of names) {
    if (!col.fields.getByName(name)) {
      col.fields.add(new TextField({ name }));
    }
  }
  app.save(col);
}, (app) => {
  const col = app.findCollectionByNameOrId("tiers");
  const names = ["adresse", "code_postal", "ville", "pays", "telephone", "email", "siret", "instructions"];
  for (const name of names) {
    const f = col.fields.getByName(name);
    if (f) col.fields.removeById(f.id);
  }
  app.save(col);
});
