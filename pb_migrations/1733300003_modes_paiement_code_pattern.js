/// <reference path="../pb_data/types.d.ts" />
// Assouplit le pattern du code des modes de paiement : les codes repris de l'ancienne
// base (AE, CHQT, PAYPAL...) font 2 à 6 caractères, pas exactement 3 comme à l'init.
migrate((app) => {
  const col = app.findCollectionByNameOrId("modes_paiement");
  const f = col.fields.getByName("code");
  f.pattern = "^[A-Z0-9]{2,10}$";
  app.save(col);
}, (app) => {
  const col = app.findCollectionByNameOrId("modes_paiement");
  const f = col.fields.getByName("code");
  f.pattern = "^[A-Z0-9]{3}$";
  app.save(col);
});
