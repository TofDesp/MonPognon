# Préférences données à Claude pour ce projet

Ce fichier liste les instructions personnelles données à Claude concernant ce projet (MonPognon), pour s'en souvenir facilement. Claude les a aussi enregistrées dans sa mémoire persistante (voir emplacement ci-dessous), mais ce fichier sert de rappel humain.

## Instructions données

1. **Compte GitHub du projet** : utiliser `christophe.despagne78@gmail.com` (utilisateur GitHub `TofDesp`) pour pousser/tirer ce dépôt — dépôt : https://github.com/TofDesp/MonPognon.git
2. **Navigateur** : toujours lancer **Google Chrome** (jamais le navigateur par défaut du système) quand un navigateur doit être ouvert pour ce projet.

## Où Claude a enregistré ces infos

Claude stocke sa mémoire persistante par projet dans un dossier lié au chemin du répertoire de travail :

```
C:\Users\cdespagne\.claude\projects\c---TEMP-MonPognon\memory\
├── MEMORY.md                 (index)
├── github_account.md         (compte GitHub à utiliser)
└── browser_preference.md     (préférence navigateur)
```

Ces fichiers sont relus automatiquement par Claude dans les futures conversations sur ce même projet.


## Pour lancer l'Appli en redémarrant de 0

### 1. API PocketBase (depuis la racine du projet)
cd C:\_TEMP\MonPognon
.\pocketbase.exe serve --http 127.0.0.1:8090

### 2. Front (dans un autre terminal)
cd C:\_TEMP\MonPognon\web
npm run dev
Puis ouvrir http://localhost:5173 dans le navigateur.