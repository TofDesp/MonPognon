/// <reference path="../pb_data/types.d.ts" />
// Compte par défaut de l'utilisateur : liste affichée à l'ouverture de l'écran Écritures,
// et compte utilisé à la création d'une écriture quand on n'est pas positionné dans un compte.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  const comptes = app.findCollectionByNameOrId("comptes");
  if (!users.fields.getByName("compte_defaut")) {
    users.fields.add(new RelationField({ name: "compte_defaut", collectionId: comptes.id, maxSelect: 1 }));
    app.save(users);
  }
}, (app) => {
  const users = app.findCollectionByNameOrId("users");
  const f = users.fields.getByName("compte_defaut");
  if (f) { users.fields.removeById(f.id); app.save(users); }
});
