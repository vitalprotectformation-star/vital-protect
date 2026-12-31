# Vital Protect V2 · Fonctionnement du pilote privé

## Séparation des modes

La branche `v2-reseau-independant` du projet Vercel Vital Protect est la seule cible connectée. Le serveur vérifie le projet, la branche, le type de déploiement, le nom d’hôte Vercel et la référence Supabase. L’accès Vercel reste protégé. Le build refuse une configuration incomplète sur cette branche et toute cible de production. Le développement local sans variables utilise exclusivement des exemples dans le navigateur.

Dans Vercel, `VP_V2_ENABLED=1` et `VP_V2_SUPABASE_PUBLISHABLE_KEY` sont limités à la prévisualisation de la branche. Les variables serveur existantes `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` fournissent l’accès aux trois fonctions V2. La clé de service donne des droits étendus au serveur. Aucune clé ne doit entrer dans un fichier du dépôt, un journal ou le répertoire statique. Seul le booléen de mode est remplacé dans la copie construite du client.

## Base

Le script `v2/server/pilote.sql` installe une seule fois les objets du pilote. Il est transactionnel, refuse toute collision et exige un unique administrateur historique confirmé, actif dans Auth. Le script alternatif `001_reseau.sql` est une ancienne variante pour base vierge sans rattachement web. Ne pas exécuter les deux sur la même base.

Le pilote lit les identités Auth existantes. L’authentification peut mettre à jour les sessions et le dernier accès de l’utilisateur. Les tables métier V1 restent indépendantes. Les deux tables privées V2 sont protégées par RLS, sans accès direct des utilisateurs. La liaison avec Auth utilise l’identifiant unique du compte. Aucun rôle n’est déduit d’une candidature ou des métadonnées éditables du compte. La suppression d’un utilisateur Auth ne supprime pas automatiquement sa fiche V2.

Seul le serveur appelle les trois fonctions publiques, exécutées avec les droits de l’appelant.

| Fonction | Effet |
| --- | --- |
| `vp_v2_read` | Détermine le rôle et renvoie le document au serveur pour filtrage. |
| `vp_v2_compare_swap` | Vérifie de nouveau le rôle, puis enregistre si la révision lue correspond. |
| `vp_v2_link_trainer` | Vérifie l’administrateur actif et rattache un seul compte confirmé, non banni, non supprimé, non anonyme. Crée la fiche privée sans habilitation dans la même transaction. |

Un double rattachement n’ajoute aucune fiche. Après un conflit d’écriture, le serveur relit le document et rejoue les contrôles métier. Cela évite de vendre deux fois la dernière place. Une réponse incertaine après une coupure réseau n’entraîne aucune nouvelle écriture automatique.

## Navigateur et droits

Le navigateur appelle `/api/reseau` sur la même origine HTTPS. Les POST exigent une origine conforme et du JSON de moins de 1 Mio. Les réponses privées ne sont pas mises en cache. Les identifiants passent par l’API du pilote vers Supabase Auth. Le navigateur conserve un cookie HttpOnly, Secure et SameSite Strict valable au plus une heure. Aucun jeton de renouvellement n’est conservé. La déconnexion ferme la session locale. Une session révoquée ou expirée impose une nouvelle connexion.

- Un visiteur consulte les fiches publiques, dépose une demande et peut réserver une place. Il ne voit ni la liste des inscrits ni les demandes.
- Un formateur complète son profil, prépare et publie ses stages, consulte ses inscriptions et sollicite un recyclage. Il n’accorde aucune habilitation.
- Un administrateur rattache des comptes confirmés, gère les habilitations, suit et classe les demandes. Il confirme l’évaluation de recyclage par une action distincte. Un module retiré entre la demande et la validation bloque le renouvellement groupé.

Les échéances suivent le calendrier de Paris. Les alertes sont affichées dans l’espace formateur. Aucune relance n’est envoyée par courriel. Une habilitation doit couvrir la date du stage. Les modules expirés ne permettent plus de nouvelles publications.

## Contrôles et limites

Lancer `npm test`. Vérifier ensuite le build privé et la réponse visiteur de l’API, les droits avec un compte habilité et l’absence de données privées côté visiteur. Utiliser uniquement des identités fictives dans les simulations.

Le document JSON partagé avec verrouillage de révision convient au petit volume du pilote. Avant une ouverture nationale, prévoir la séparation des données métier en tables paginées, un stockage privé des photos, une politique d’archivage, le parcours d’invitation, la protection des formulaires publics et une revue de la gestion des sessions. Revoir la reprise des anciens dossiers, réservations, consentements et habilitations. Valider les mentions, les contenus et les conditions des formations. Les stages des indépendants se règlent directement auprès de l’organisateur.

Pour retirer le pilote, restreindre le déploiement dans Vercel et retirer les variables de branche avant de reconstruire. Les variables modifiées ne désactivent pas les déploiements antérieurs. Si une coupure immédiate est requise, révoquer dans une transaction dédiée les droits d’exécution du rôle serveur sur les trois fonctions V2, en conservant les données. Ne pas supprimer le schéma historique.
