# Vital Protect V2 · Serveur et essai isolé

**État livré** — La démonstration statique utilise des données fictives conservées dans le navigateur. `demo=true` dans `v2/public/db.mjs` coupe les appels à l’API. La fonction serveur est désactivée par défaut, y compris si des clés de l’ancien site existent dans l’environnement. Elle refuse les déploiements Vercel de type `preview`.

Les fichiers fournis préparent un futur essai sur une infrastructure distincte. Aucune base, aucun compte ni aucun déploiement n’est créé à la lecture de ces fichiers. Aucun envoi de mail ni encaissement ne part de cette API.

## Interface du navigateur

Le client appelle uniquement `/api/reseau` sur la même origine HTTPS, avec `credentials: 'same-origin'` et `cache: 'no-store'`. Chaque POST envoie l’objet JSON directement avec `Content-Type: application/json`. La fonction vérifie le domaine et l’origine. La taille maximale du corps est de 1 Mio.

| Appel | Objet envoyé | Réponse si succès |
| --- | --- | --- |
| GET | Aucun | `{actor, state}` |
| POST de connexion | `{type: 'login', email, password}` | `{actor, state}` et cookie de session |
| POST de déconnexion | `{type: 'logout'}` | `{actor, state}` en visiteur et suppression du cookie |
| POST métier | Action conforme à `act` dans `v2/public/model.mjs` | `{id, actor, state}` |

Le visiteur peut s’inscrire à un stage et déposer une demande. Le formateur gère son profil, ses stages et ses inscrits. Il peut demander un recyclage. L’administrateur contrôle les habilitations et traite les demandes. Le dépôt d’une demande ou sa clôture ne prolonge aucune habilitation. L’administrateur ajuste les dates séparément après validation.

Le serveur détermine `actor`. Il accepte les rôles `guest`, `trainer` avec son propre `trainerId`, et `admin`. Il renvoie uniquement la vue `snapshot(state, actor)`. Les champs `actor` et `role` fournis par un client sont refusés.

En cas d’erreur, lire `{error}`. Une session expirée (401) ou un accès retiré (403) exige une nouvelle connexion pour retrouver un espace privé. Un GET après suppression du cookie recharge la vue publique. Les erreurs de saisie métier utilisent 422. Après quatre conflits consécutifs (409), actualiser la vue. Si l’enregistrement est indiqué comme non confirmé (503), vérifier d’abord son résultat. Un renvoi automatique pourrait doubler une demande.

## Préparer un essai ultérieur

1. Créer un projet Supabase **vierge et dédié**. Conserver l’ancien projet intact. Le script `v2/server/001_reseau.sql` doit être relu puis appliqué une fois, par le propriétaire SQL, avant la création des comptes du projet d’essai. Il s’interrompt si le schéma public contient déjà des tables ou vues, s’il existe des utilisateurs Auth ou si son schéma privé existe déjà. Toutes les opérations sont regroupées dans une transaction.
2. Désactiver les inscriptions Auth ouvertes. Créer les comptes de test par invitation ou dans l’interface d’administration Supabase. Vérifier la confirmation de chaque adresse. L’application n’offre aucun accès par simple inscription.
3. Attribuer les rôles depuis l’éditeur SQL du projet dédié. Remplacer les adresses fictives ci-dessous par celles des utilisateurs de test et vérifier qu’une ligne est retournée par compte. L’administrateur reçoit un résultat nul. Le formateur reçoit l’identifiant de son nouveau profil caché, sans contact public ni habilitation. Le profil de connexion Auth reste séparé du contact professionnel.
4. Dans un projet Vercel indépendant, préparer une fonction Node 22 ou ultérieure à partir de `api/reseau.mjs`, avec le dépôt pour racine. Seul le contenu de `v2/public/` doit être servi comme fichiers statiques. Conserver l’API sur le même domaine et interdire tout accès statique aux sources serveur, SQL, tests et documents internes. Utiliser un domaine de test HTTPS distinct et un accès limité aux testeurs. La branche de démonstration reste en `demo=true`.
5. Pour cette seule construction d’essai intégrée, produire `db.mjs` avec `demo=false` et définir les paramètres serveur ci-dessous. Le mode de la page ne se change pas avec une adresse ou un paramètre d’URL. Un environnement Vercel nommé `preview` renverra toujours 404 pour l’API. L’essai intégré se fait donc sur le domaine principal du **projet de test séparé**.
6. Vérifier d’abord la lecture à vide, puis l’attribution des rôles et les scénarios ci-dessous avec des données fictives. Pour couper l’API, retirer `VP_V2_ENABLED` et redéployer le seul projet de test.

```sql
select vp_v2_private.provision(id, 'admin')
from auth.users where email = 'admin@example.invalid';

select vp_v2_private.provision(id, 'trainer', 'Camille Test')
from auth.users where email = 'formateur@example.invalid';
```

Pour suspendre l’accès d’un compte, le propriétaire SQL peut mettre `active` à `false` sur la ligne correspondante de `vp_v2_private.accounts`. Une suspension bloque l’accès au compte dès le prochain contrôle. Examiner séparément le profil, les stages publiés et les participants à prévenir. Masquer un profil retire sa présence dans l’annuaire et laisse ses stages publiés en ligne.

| Paramètre serveur | Valeur attendue |
| --- | --- |
| `VP_V2_ENABLED` | `1` pour l’essai intégré uniquement |
| `VP_V2_ORIGIN` | Origine HTTPS canonique, sans chemin ni barre finale |
| `VP_V2_SUPABASE_REF` | Référence du projet dédié, 20 lettres minuscules |
| `VP_V2_SUPABASE_PUBLISHABLE_KEY` | Clé du projet dédié de type `sb_publishable_…` pour Auth |
| `VP_V2_SUPABASE_SECRET_KEY` | Clé serveur du projet dédié de type `sb_secret_…` pour les RPC |

N’inscrire aucune clé dans le dépôt, le HTML, les scripts publics, le stockage du navigateur ou les journaux. Le serveur construit le domaine Supabase à partir de la référence dédiée. Il bloque celle du site historique et les références déjà présentes dans les URL Supabase génériques de l’environnement. Le serveur refuse aussi une clé secrète réutilisée depuis les paramètres serveur historiques.

## Accès et concurrence

- Supabase Auth vérifie l’adresse et le mot de passe. Le jeton d’accès reste dans un cookie `__Host-vp-v2`, `HttpOnly`, `Secure`, `SameSite=Strict`, limité à une heure ou moins. Aucun jeton de renouvellement n’est conservé. Chaque requête portant une session est vérifiée auprès d’Auth. La déconnexion supprime le cookie et tente de fermer la session Auth courante.
- La table privée `accounts` relie l’identifiant Auth au rôle et, si nécessaire, au profil. Les métadonnées modifiables du compte sont ignorées. La table privée `document` contient quatre listes initialement vides et une révision. Les deux tables ont la sécurité par ligne activée. Aucune n’est directement accessible aux rôles de l’API.
- Seul le serveur utilise les deux fonctions PostgREST `vp_v2_read` et `vp_v2_compare_swap` avec sa clé secrète. La lecture récupère l’acteur et le document dans le même instantané. Le serveur valide chaque action avec `act`. L’écriture vérifie à nouveau le rôle sous verrou et ne réussit que si la révision est inchangée. Si une autre réservation a pris la dernière place, la relecture entraîne une nouvelle validation puis un refus. Les erreurs réseau n’entraînent aucun renvoi automatique.

## Vérification et limites

Depuis la racine du dépôt, lancer `node --test v2/server/reseau.test.mjs`. Ces tests remplacent les appels Auth et PostgREST en mémoire et utilisent le vrai modèle. Ils ne nécessitent ni clé ni accès Internet.

La migration a aussi été exécutée séparément sur une base locale éphémère PGlite 0.3.12 (PostgreSQL 17.5) avec des comptes fictifs. L’essai a vérifié les permissions SQL, les révocations et le parcours complet entre la fonction Node et les fonctions SQL en simulant les appels réseau. Deux demandes pour une seule place ont lu la même révision. Une seule a été acceptée. L’autre a été refusée après relecture. L’annulation a ensuite rendu la place disponible. **Le parcours sur Vercel avec Supabase Auth et PostgREST réels reste à valider sur le projet d’essai.**

Avant tout usage avec des personnes réelles, contrôler sur le projet isolé les refus d’accès directs aux RPC pour `anon` et `authenticated`, le cloisonnement entre deux formateurs, le retrait d’une habilitation, la révocation d’un compte et deux réservations simultanées pour une place. Tester aussi les limites de débit et la protection des formulaires publics, les sauvegardes, les délais de conservation et l’effacement des données.

Le document JSON unique convient à un essai de taille modeste. Chaque écriture recharge et remplace ce document, photos comprises. Mesurer le poids des réponses et la fréquence des conflits avant toute montée en charge. Pour un réseau important, prévoir des tables par entité, des requêtes paginées et un stockage dédié aux photos.
