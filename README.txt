ECOLEDIRECTE NOVA — VERSION 2 (MENUS ETENDUS)
================================================

CONTENU DU ZIP
- index.html : interface web responsive.
- api/ed.js : fonction serveur Vercel (connexion, session sécurisée, récupération des données et téléchargement Cloud).
- vercel.json : configuration de la fonction API.

MENUS INTEGRES
- Accueil, Emploi du temps, Cahier de textes, Notes et Vie scolaire : routes déjà présentes dans la version précédente ; elles restent à tester avec le compte.
- Manuels et ressources : récupération de la liste des manuels et ouverture des liens externes fournis par ÉcoleDirecte.
- Messagerie : liste des messages reçus et lecture du détail d'un message.
- Cloud : affichage de l'arborescence, ouverture des dossiers et téléchargement des fichiers.
- Formulaires et sondages : affichage des formulaires, questions, choix et données de sondages lorsqu'ils sont renvoyés par l'API.

LIMITES IMPORTANTES
- Ce projet utilise l'API privée/non officielle d'ÉcoleDirecte, et non une API publique garantie par l'éditeur.
- Aucune connexion réelle n'a été exécutée dans ce paquet. Le fonctionnement dépend des droits du compte, de l'établissement et de la version de l'API.
- La messagerie est en lecture seule : pas d'envoi, de réponse ou de suppression de message.
- Les formulaires sont en lecture seule : l'envoi des réponses n'est pas intégré.
- Le Cloud permet de parcourir et télécharger ; l'envoi, le renommage et la suppression de fichiers ne sont pas intégrés.
- Les manuels s'ouvrent dans le service externe indiqué par ÉcoleDirecte ; Nova ne contourne aucun accès éditeur.
- L'accès au Cloud ou aux manuels peut être désactivé pour certains comptes/établissements.

INSTALLATION SUR VERCEL
1. Décompresser le ZIP.
2. Remplacer les fichiers correspondants dans le dépôt GitHub par ceux du dossier.
3. Dans Vercel > Settings > Environment Variables, ajouter NOVA_SESSION_SECRET avec une valeur aléatoire longue (au moins 32 caractères). Ne pas la publier et ne pas la communiquer.
4. Facultatif : définir ED_API_VERSION si la version utilisée par ÉcoleDirecte change. Par défaut, le code utilise 4.75.0 pour le flux GTK/QCM documenté dans la documentation communautaire.
5. Redéployer le projet sur Vercel.

SECURITE
- Ne jamais envoyer tes identifiants, mots de passe, cookies ou secrets dans une conversation ou dans un dépôt public.
- Utilise uniquement ton propre compte et demande l'accord d'un parent avant de connecter un compte scolaire à une application personnelle.
- Déconnecte-toi après utilisation sur un appareil partagé.

DOCUMENTATION TECHNIQUE CONSULTEE
- Documentation communautaire EduWireApps : https://github.com/EduWireApps/ecoledirecte-api-docs
- Documentation communautaire docsDirecte : https://docsdirecte.scolup.qzz.io/

Ce logiciel est indépendant et n'est ni officiel ni affilié à ÉcoleDirecte.
