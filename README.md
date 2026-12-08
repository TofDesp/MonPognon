# Mon Pognon

Application web de gestion de finances personnelles : comptes, écritures (ventilées, virements, chèques), budget et échéancier, rapprochement bancaire, partage de comptes entre membres de la famille.

- **Backend** : [PocketBase](https://pocketbase.io) 0.40.6 (un seul exécutable, base SQLite intégrée, API REST, temps réel)
- **Frontend** : React + Vite + TypeScript, installable en PWA (PC, tablette, mobile)
- **Données** : dossier `pb_data/`, créé au premier lancement

---

## 1. Démarrage en local (sur votre poste)

| Système | Action |
|---|---|
| **Windows** | Double-cliquez sur `demarrer.bat` |
| **Mac / Linux** | Lancez `./demarrer.sh` dans un terminal |

Au premier lancement, le script télécharge PocketBase (environ 15 Mo), puis ouvre http://127.0.0.1:8090.

1. **Créez votre compte** dans l'application (« Créer un compte »). Des catégories et des modes de paiement par défaut sont créés pour vous.
2. **Facultatif : compte administrateur** (console `/_/`, sauvegardes). Au premier lancement, PocketBase affiche dans le terminal un lien pour le créer. Vous pouvez aussi lancer :
   `./pocketbase superuser upsert vous@exemple.fr MotDePasseSolide`

> Pour que d'autres appareils de la maison accèdent à l'application, remplacez `127.0.0.1:8090` par `0.0.0.0:8090` dans le script, puis ouvrez `http://<ip-du-pc>:8090` depuis ces appareils.

## 2. Déploiement sur un serveur (VPS Linux)

```bash
# 1. Utilisateur et dossier
sudo useradd -r -s /usr/sbin/nologin monpognon
sudo mkdir -p /opt/monpognon && sudo chown monpognon: /opt/monpognon

# 2. Copier pb_hooks/, pb_migrations/, pb_public/ dans /opt/monpognon, puis télécharger PocketBase
cd /opt/monpognon
sudo -u monpognon curl -fLO https://github.com/pocketbase/pocketbase/releases/download/v0.40.6/pocketbase_0.40.6_linux_amd64.zip
sudo -u monpognon unzip -o pocketbase_0.40.6_linux_amd64.zip pocketbase && rm pocketbase_*.zip

# 3. Service systemd
sudo cp deploy/monpognon.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now monpognon

# 4. HTTPS avec Caddy (apt install caddy), après avoir pointé votre domaine vers le VPS
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile   # remplacez le nom de domaine dans le fichier
sudo systemctl reload caddy

# 5. Compte administrateur
sudo -u monpognon ./pocketbase superuser upsert vous@exemple.fr MotDePasseSolide
```

**Inscriptions** : par défaut, n'importe qui peut créer un compte (les données restent cloisonnées). Pour réserver l'accès à la famille, dans la console `/_/` › Collections › `users` › API Rules, videz la règle *Create*. Créez ensuite les comptes vous-même depuis la console.

## 3. Sauvegardes et mises à jour

- **Sauvegarde** : copiez le dossier `pb_data/`, application arrêtée de préférence. Vous pouvez aussi utiliser la console `/_/` › Settings › Backups (sauvegardes planifiées, envoi possible vers S3, restauration en un clic).
- **Mise à jour de l'application** : remplacez `pb_hooks/`, `pb_migrations/` et `pb_public/`, puis redémarrez. Les migrations s'appliquent automatiquement au démarrage.
- **Mise à jour de PocketBase** : faites d'abord une sauvegarde, lisez le [changelog](https://github.com/pocketbase/pocketbase/releases) (la 0.x peut casser la compatibilité), puis remplacez l'exécutable. Gardez la même version partout.

## 4. Développement du front

```bash
cd web
npm install
npm run dev        # http://localhost:5173 (l'API est relayée vers :8090, lancez PocketBase à côté)
npm run build      # régénère ../pb_public
```

## 5. Organisation

```
pb_migrations/   schéma (collections, champs, index, règles d'accès)
pb_hooks/        règles de gestion + routes /api/mp/*
  main.pb.js       hooks et routes
  mp_utils.js      fonctions partagées (IBAN, ventilations, virements, budget…)
pb_public/       front compilé (servi par PocketBase)
web/             sources React
deploy/          service systemd + Caddyfile
```

## 6. Règles de gestion implémentées

| Sujet | Comportement |
|---|---|
| Montants | Stockés en **centimes** (entiers). Débit et crédit exclusifs, strictement positifs |
| Cloisonnement | Chaque utilisateur ne voit que ses données ; règles API contrôlées côté serveur |
| Partage | Par compte, en lecture ou en lecture/écriture (le propriétaire choisit l'e-mail). L'invité voit aussi les référentiels du propriétaire |
| IBAN | Contrôle du format et de la clé modulo 97 |
| Chèques | Numéro proposé = dernier + 1, par compte et par mode de paiement chèque (onglet Chéquiers) |
| Ventilation | Les lignes doivent totaliser le montant de l'écriture (contrôle bloquant) |
| Virements | Écriture miroir créée sur le compte destinataire, liée, synchronisée dans les deux sens et supprimée avec l'originale. Exclue des statistiques de dépenses et de revenus |
| Rapprochement | Pointage → statut E ; validation possible si écart = 0 → statut R et relevé verrouillé ; annulation possible. B (en banque) se bascule depuis la liste |
| Relevés | Contrôle : précédent − débit + crédit = final ; solde précédent repris du relevé précédent |
| Budget | Récurrence mensuelle, trimestrielle, annuelle ou ponctuelle, avec choix des mois. Occurrences générées sur 24 mois (ou jusqu'à la date de fin ou au nombre max). Une occurrence « réalisée » crée l'écriture |
| Soldes | Réel, pointé (B+E+R), rapproché (R), projeté à une date (réel + échéances non réalisées) |

### Écarts assumés par rapport au cahier des charges

- **Ventilations** stockées dans un champ JSON de l'écriture, et non dans une collection séparée : l'enregistrement est atomique et le contrôle d'équilibre est garanti.
- **Vues SQL** (soldes, statistiques) exposées par des routes `/api/mp/soldes` et `/api/mp/stats` plutôt que par des collections *View*, pour gérer finement les droits de partage.
- **Sauvegarde/restauration** : passe par la console d'administration (réservée au superutilisateur) et non par un écran de l'application.
