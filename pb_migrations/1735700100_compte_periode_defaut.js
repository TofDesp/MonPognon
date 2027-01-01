/// <reference path="../pb_data/types.d.ts" />
// Période d'affichage par défaut d'un compte (proposée à l'ouverture de l'écran Écritures) :
// une des clés de PERIODE_OPTIONS (web/src/pages/Compte.tsx), éventuellement accompagnée
// d'une date de départ ("depuis") ou d'un nombre d'années à remonter ("depuis-ans").
migrate((app) => {
  const comptes = app.findCollectionByNameOrId("comptes");
  if (!comptes.fields.getByName("periode_defaut")) {
    comptes.fields.add(new TextField({ name: "periode_defaut", max: 20 }));
    comptes.fields.add(new DateField({ name: "periode_defaut_date" }));
    comptes.fields.add(new NumberField({ name: "periode_defaut_ans", onlyInt: true }));
    app.save(comptes);
  }
}, (app) => {
  const comptes = app.findCollectionByNameOrId("comptes");
  for (const n of ["periode_defaut", "periode_defaut_date", "periode_defaut_ans"]) {
    const f = comptes.fields.getByName(n);
    if (f) comptes.fields.removeById(f.id);
  }
  app.save(comptes);
});
