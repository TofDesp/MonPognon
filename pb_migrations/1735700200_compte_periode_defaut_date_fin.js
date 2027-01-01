/// <reference path="../pb_data/types.d.ts" />
// Borne de fin de la période d'affichage par défaut d'un compte, pour la période "personnalisee"
// (date de début + date de fin choisies librement). Complète 1735700100_compte_periode_defaut.js.
migrate((app) => {
  const comptes = app.findCollectionByNameOrId("comptes");
  if (!comptes.fields.getByName("periode_defaut_date_fin")) {
    comptes.fields.add(new DateField({ name: "periode_defaut_date_fin" }));
    app.save(comptes);
  }
}, (app) => {
  const comptes = app.findCollectionByNameOrId("comptes");
  const f = comptes.fields.getByName("periode_defaut_date_fin");
  if (f) { comptes.fields.removeById(f.id); app.save(comptes); }
});
