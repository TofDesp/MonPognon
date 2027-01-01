/// <reference path="../pb_data/types.d.ts" />
// Occurrence de budget ignorée : masquée définitivement de l'échéancier, sans créer d'écriture
// (distinct de "realisee", qui crée une écriture réelle dans le compte).
migrate((app) => {
  const occs = app.findCollectionByNameOrId("budget_occurrences");
  if (!occs.fields.getByName("ignoree")) {
    occs.fields.add(new BoolField({ name: "ignoree" }));
    app.save(occs);
  }
}, (app) => {
  const occs = app.findCollectionByNameOrId("budget_occurrences");
  const f = occs.fields.getByName("ignoree");
  if (f) { occs.fields.removeById(f.id); app.save(occs); }
});
