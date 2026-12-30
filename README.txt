EDN - CORRECTION EXPERIMENTALE DU LOGIN

Remplacer le fichier api/ed.js du dépôt GitHub par api/ed.js contenu dans cette archive.
Ne pas remplacer index.html, ne pas réintroduire vercel.json si vous l'avez supprimé pour corriger l'erreur de fonction inutilisée.

Modification : ajout de sesouvenirdemoi: true aux deux requêtes login (initiale et après la question de sécurité).
La syntaxe JavaScript a été vérifiée avec node --check.

Cette modification est une piste issue de retours communautaires, pas une correction garantie. L'API ÉcoleDirecte est privée/non officielle et le fonctionnement doit être vérifié avec un compte autorisé. Ne jamais publier identifiant, mot de passe, cookies, jetons ou NOVA_SESSION_SECRET.
