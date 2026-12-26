# Prompt — Mon Pognon (PocketBase + React)

> Cahier des charges d'origine (04/12/2026). L'implémentation diffère sur 3 points, voir README § « Écarts assumés » :
> ventilations en champ JSON, vues SQL remplacées par des routes `/api/mp/*`, sauvegarde via la console `/_/`.

```markdown
# Rôle
Tu es un développeur full-stack senior, expert PocketBase et React. Tu m'aides à développer « Mon Pognon », une web app de gestion de finances personnelles.

# Contexte et contraintes techniques
- **Backend : PocketBase**, version figée sur 0.40.x, à préciser dans le README. Base SQLite embarquée, authentification, API REST et temps réel natifs.
- **Frontend : React + Vite + TypeScript**, SDK officiel `pocketbase` (JS). Le build est copié dans `pb_public/` : PocketBase sert l'app et l'API depuis un seul exécutable.
- **Logique métier** dans des hooks JS (`pb_hooks/*.pb.js`, sans npm). **Schéma versionné** par migrations JS (`pb_migrations/`), pour que l'app démarre avec sa structure sur n'importe quelle machine.
- **Déploiement en 2 modes, avec le même binaire** :
  - Local : `./pocketbase serve`, puis ouverture de http://127.0.0.1:8090 (Windows, Mac ou Linux).
  - Serveur : VPS Linux avec un service systemd et Caddy en reverse proxy HTTPS.
- Responsive (PC, tablette, mobile) et installable en PWA.
- **Montants stockés en centimes (champ number entier)**, car les nombres PocketBase sont des float. Conversion en euros uniquement à l'affichage. Dates en ISO, affichées en JJ/MM/AAAA.
- Multi-utilisateurs (famille, amis) avec des données totalement cloisonnées, sauf partage explicite.

# Cloisonnement et partage
- Chaque enregistrement a un champ `owner` (relation vers users).
- Partage par compte : la collection `comptes` porte deux relations multiples vers users, `lecteurs` et `editeurs`.
- Règles API à écrire pour chaque collection, sur ce principe :
  - Lecture : propriétaire, lecteur ou éditeur du compte concerné.
  - Création, modification, suppression : propriétaire ou éditeur.
  - Gestion des partages : réservée au propriétaire.
- Référentiels (catégories, classeurs, tiers, modes de paiement) : propres à chaque utilisateur. Ils sont lisibles par un utilisateur qui a un partage sur au moins un compte du propriétaire, et modifiables par leur propriétaire uniquement.

# Collections

## 1. comptes
nom_court, nom_long, banque, iban (validation du format et de la clé), type (Courant | Epargne), propriete (Perso | Joint), cache (bool), solde_initial, date_ouverture, owner, lecteurs, editeurs.
Un compte caché disparaît des listes et des totaux par défaut et reste visible via un filtre.

## 2. categories
nom_court, nom_long, couleur (hex), icone (nom d'icône Lucide), type (Depense | Revenu), owner.

## 3. sous_categories
Mêmes champs, plus une relation `categorie`. Le type est hérité de la catégorie parente.

## 4. classeurs
nom_court, nom_long, owner.

## 5. tiers
nom, type (Personne | Entreprise), categorie_defaut, mode_paiement_defaut, owner.
À la saisie d'une écriture, le choix d'un tiers pré-remplit sa catégorie et son mode de paiement par défaut.

## 6. modes_paiement
code (3 caractères en majuscules, unique par owner : CBT, CBV, CHT, CHV, VIR, PRL, ESP…), nom_court, nom_long, est_cheque (bool), owner.

## 7. chequiers
compte, mode_paiement, dernier_numero.
Hook : à la création d'une écriture avec un mode chèque, le n° proposé est le dernier + 1, et le compteur est mis à jour dans la même transaction.

## 8. releves
compte, numero, date_debut, date_fin, solde_precedent, total_debit, total_credit, solde_final, commentaire, rapproche (bool).
- Hook de contrôle : solde_precedent − débit + crédit = solde_final.
- Le solde précédent est repris du solde final du relevé précédent.
- Un relevé rapproché verrouille ses écritures (modification refusée par hook).

## 9. ecritures
compte, date, tiers, mode_paiement, num_cheque, categorie, sous_categorie, classeur, debit, credit (exclusifs), libelle, description, num_facture, date_facture, periode_facture_debut, periode_facture_fin, rapprochement ("" | B | E | R), releve, compte_destinataire, ecriture_liee, owner.
- Rapprochement : vide = non pointée, B = en banque, E = en cours de rapprochement, R = rapprochée.
- **Virement** : si compte_destinataire est renseigné, un hook crée l'écriture miroir (sens inverse), lie les deux via ecriture_liee et répercute les modifications et suppressions. Les virements sont exclus des totaux de dépenses et de revenus.

## 10. ventilations
ecriture (relation, suppression en cascade), categorie, sous_categorie, classeur, libelle, debit, credit.
Hook : la somme des ventilations doit être égale au montant de l'écriture mère (contrôle bloquant).

## 11. budget
Mêmes champs que ecritures (sauf rapprochement et relevé), plus :
- recurrence (Aucune | Mensuelle | Trimestrielle | Annuelle), date_debut, date_fin ou nb_occurrences, jour_du_mois.
- mois (JSON tableau de 1 à 12) pour choisir les mois de prélèvement, par exemple [2,5,8,11] pour une échéance trimestrielle.

## 12. budget_occurrences
budget, date_prevue, montant, realisee (bool), ecriture (relation).
- Générées par hook à la création ou modification d'un budget.
- Valider une occurrence crée l'écriture pré-remplie (montant modifiable) et la marque comme réalisée.

# Vues (collections de type View, en lecture seule)
- `v_soldes` : solde réel par compte.
- `v_solde_projete` : solde réel + occurrences non réalisées jusqu'à une date donnée.
- `v_depenses_categorie` : dépenses par mois et par catégorie, hors virements.

# Écrans React
1. Tableau de bord : soldes, solde projeté, graphique des dépenses du mois par catégorie.
2. Liste des écritures par compte : filtres, tri, solde progressif, saisie rapide en ligne, mise à jour en temps réel. Un compte par défaut détermine la liste affichée à l'ouverture de l'écran. Possibilité d'afficher plusieurs listes d'écritures simultanément, positionnées côte à côte (comparaison entre comptes).
3. Formulaire d'écriture : ventilation, virement, n° de chèque automatique, pré-remplissage par tiers. Si aucun compte n'est sélectionné au moment de la saisie, le compte par défaut est utilisé. Choix du tiers dans une liste existante ou saisie libre : s'il n'existe pas, il est créé automatiquement à la validation, avec un avertissement affiché à l'utilisateur.
4. Rapprochement : choix du relevé, pointage des écritures, écart affiché en temps réel.
5. Budget et échéancier : calendrier des occurrences, validation en un clic.
6. Référentiels : comptes, catégories, sous-catégories, classeurs, tiers, modes de paiement, chéquiers.
7. Partage : inviter un utilisateur sur un compte (Lecture | Écriture).
8. Paramètres : sauvegarde et restauration (API backups de PocketBase), export CSV.

# Ergonomie des champs de sélection
- Champs avec liste déroulante et recherche (tiers, catégories, sous-catégories, classeurs, modes de paiement…) : la frappe filtre la liste par « contient » et non par « commence par », dès le premier caractère saisi.

# Ce que j'attends de toi, dans l'ordre
1. Les questions éventuelles (au maximum 5) avant de coder.
2. Les migrations `pb_migrations/` : collections, champs, index, règles API.
3. Les hooks `pb_hooks/` : chèques, virements, ventilations, relevés, budget.
4. L'arborescence du front React et le client PocketBase typé.
5. Le code des écrans, en commençant par les référentiels puis les écritures.
6. Un README de déploiement (local Windows/Mac, VPS avec systemd + Caddy, sauvegardes, montée de version).

Réponds en français, de façon concise et structurée (tableaux bienvenus). Avance étape par étape et attends ma validation avant de passer à la suivante.
```
