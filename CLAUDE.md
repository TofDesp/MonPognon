# Mon Pognon — contexte pour Claude Code

App de finances personnelles multi-utilisateurs. Lire `README.md` (déploiement, règles de gestion) et `docs/PROMPT.md` (cahier des charges).

## Stack
- PocketBase **0.40.6** (figée) : `pb_migrations/` (schéma), `pb_hooks/` (règles métier + routes `/api/mp/*`)
- Front React + Vite + TS dans `web/`, build vers `pb_public/`

## Conventions à respecter
- Réponses et textes de l'UI en **français**.
- **Montants en centimes** (entiers) partout côté base et API ; conversion en euros uniquement à l'affichage (`web/src/pb.ts`).
- Toute modification de schéma = **nouvelle migration** dans `pb_migrations/` (jamais modifier une migration déjà appliquée, jamais via la console `/_/`).
- Hooks PocketBase : chaque handler est isolé → fonctions partagées dans `pb_hooks/mp_utils.js`, chargées par `require(\`${__hooks}/mp_utils.js\`)` dans le handler.
- Cloisonnement : ne jamais affaiblir les API rules ; les droits sur un compte passent par `owner` / `lecteurs` / `editeurs`.
- Ne jamais committer `pb_data*/` (données) ni le binaire `pocketbase`.

## Commandes
- API : `./pocketbase serve` (http://127.0.0.1:8090, console `/_/`)
- Front dev : `cd web && npm run dev` (http://localhost:5173, proxy `/api` vers 8090)
- Build : `cd web && npm run build` · Vérif types : `npm run typecheck`
