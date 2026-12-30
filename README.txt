ÉcoleDirecte Nova — paquet complet de reconstruction
Contenu
`index.html` : interface web responsive.
`api/ed.js` : fonction serveur Vercel.
Aucun `vercel.json` : Vercel détecte automatiquement les fonctions placées dans `api/`.
Déploiement
Dans le dépôt GitHub, remplace `index.html` par celui-ci.
Remplace `api/ed.js` par celui-ci (conserve le dossier `api`).
Ne recrée pas `vercel.json` pour ce paquet.
Dans Vercel > Settings > Environment Variables, ajoute `NOVA_SESSION_SECRET` pour Production, Preview et Development selon tes besoins. Sa valeur doit être longue (au moins 32 caractères) et rester privée.
Redéploie le projet.
Authentification
Le code suit le flux classique décrit par la documentation communautaire non officielle : récupération GTK, login, conservation du jeton temporaire pendant le QCM, validation du choix, puis nouveau login avec `fa: [{cn, cv}]`.
Les requêtes vers `/v3/login.awp` n'envoient pas l'ancien en-tête `X-Token`; elles conservent le cookie GTK et l'en-tête `X-Gtk`. Le champ `sesouvenirdemoi` n'est pas ajouté au flux classique.
Limites importantes
ÉcoleDirecte ne fournit pas ici d'API publique garantie pour cette application. La documentation utilisée est communautaire et peut devenir obsolète.
Le paquet a été vérifié syntaxiquement, mais aucune connexion réelle à un compte ÉcoleDirecte n'a été exécutée. Il est donc impossible de promettre une authentification réussie avant un test autorisé.
Ne communique jamais ton identifiant, ton mot de passe, les réponses de sécurité, les cookies ou les jetons.
Demande l'accord d'un parent avant de connecter un compte scolaire à une application personnelle.
