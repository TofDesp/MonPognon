/// <reference path="../pb_data/types.d.ts" />
// Nom de l'application (onglets de la console /_/ et e-mails) : "Acme" par défaut dans PocketBase -> "MonPognon db" pour distinguer la console de l app.
migrate((app) => {
  const s = app.settings();
  s.meta.appName = "MonPognon db";
  app.save(s);
}, (app) => {
  const s = app.settings();
  s.meta.appName = "Acme";
  app.save(s);
});
