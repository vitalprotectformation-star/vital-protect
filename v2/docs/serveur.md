# Vital Protect V2 · Fonctionnement du pilote privé

## Séparation des modes

La branche `v2-reseau-independant` du projet Vercel Vital Protect est la seule cible connectée. Le serveur vérifie le projet, la branche, le type de déploiement, le nom d’hôte Vercel et la référence Supabase. L’accès Vercel reste protégé. Le build refuse une configuration incomplète sur cette branche et toute cible de production. Le développement local sans variables utilise exclusivement des exemples dans le navigateur.

Dans Vercel, `VP_V2_ENABLED=1` et `VP_V2_SUPABASE_PUBLISHABLE_KEY` sont limités à la prévisualisation de la branche. Les variables serveur existantes `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` fournissent l’accès aux six fonctions V2. La clé de service donne des droits étendus au serveur. Aucune clé ne doit entrer dans un fichier du dépôt, un journal ou le répertoire statique. Seul le booléen de mode est remplacé dans la copie construite du client.

## Base

Le script `v2/server/pilote.sql` installe une seule fois les objets du pilote. Il est transactionnel, refuse toute collision et exige un unique administrateur historique confirmé, actif dans Auth. Le script alternatif `001_reseau.sql` est une ancienne variante pour base vierge sans rattachement web. Ne pas exécuter les deux sur la même base.

Après le socle, appliquer une seule fois `v2/server/activation.sql`. Cette extension ajoute trois points d’entrée au pilote et deux fonctions privées. Aucun déclencheur ni changement de schéma sur les données historiques.

Le pilote partage les identités Auth avec le site existant. L’acceptation d’une candidature écrit exclusivement dans la V2. Une nouvelle inscription initiée par le candidat crée une identité dans Auth. L’authentification peut mettre à jour les sessions et le dernier accès de l’utilisateur. Les tables métier V1 restent indépendantes. Les deux tables privées V2 sont protégées par RLS, sans accès direct des utilisateurs. La liaison avec Auth utilise l’identifiant unique du compte. Aucun rôle n’est déduit d’une candidature ou des métadonnées éditables du compte. La suppression d’un utilisateur Auth ne supprime pas automatiquement sa fiche V2.

Seul le serveur appelle les six fonctions publiques, exécutées avec les droits de l’appelant.

| Fonction | Effet |
| --- | --- |
| `vp_v2_read` | Détermine le rôle et renvoie le document au serveur pour filtrage. |
| `vp_v2_compare_swap` | Vérifie de nouveau le rôle, puis enregistre si la révision lue correspond. |
| `vp_v2_link_trainer` | Vérifie l’administrateur actif et rattache un seul compte confirmé, non banni, non supprimé, non anonyme. Crée la fiche privée sans habilitation dans la même transaction. |
| `vp_v2_accept_trainer` | Contrôle l’administrateur actif, la révision, l’adresse de la candidature et la fiche vierge. Rattache une identité confirmée ou réserve la fiche. |
| `vp_v2_signup_status` | Vérifie l’empreinte du lien, son échéance et l’adresse du dossier, puis réserve la tentative pendant 90 secondes en l’absence de compte. |
| `vp_v2_activate_trainer` | À la connexion, retrouve par son identifiant l’identité confirmée dans Auth et rattache la fiche réservée pour cette adresse. |

Les fonctions privées de rattachement ont un chemin de recherche vide et un droit d’exécution limité au serveur. Elles n’écrivent jamais dans Auth.

Un double rattachement n’ajoute aucune fiche. Après un conflit d’écriture, le serveur relit le document et rejoue les contrôles métier. Cela évite de vendre deux fois la dernière place. Une réponse incertaine après une coupure réseau n’entraîne aucune nouvelle écriture automatique.

## Sessions de formation

Après `activation.sql`, appliquer une fois `v2/server/sessions.sql`. La contrainte de format du seul document privé autorise une cinquième collection facultative `sessions`. Les documents à quatre collections continuent à fonctionner. Cette étape ne modifie aucune ligne métier ni aucun droit d’accès. La première création de session initialise la collection.

Les inscriptions sont stockées dans la session par référence au dossier. L’API contrôle à chaque écriture le rôle, la compatibilité des modules, le tarif, la disponibilité, les chevauchements pour une même personne et les limites de capacité. Elle recalcule les places après chaque conflit de révision. Une session avec des inscrits conserve ses horaires, ses tarifs, ses modules et son lieu. Un désistement libère la place et reste traçable.

Les vues visiteur ne contiennent que les dates publiées de formation initiale à venir et leurs disponibilités. Les formateurs ont aussi accès aux dates de recyclage et au suivi de leurs propres inscriptions. Seule l’administration reçoit la liste complète. Les dates suivent le fuseau Europe/Paris. Le recyclage associé à une session exige une présence confirmée et une session terminée avant validation. Les dossiers sans choix de date ni historique de réservation conservent le traitement manuel du pilote.

## Inscription sur invitation

L’API génère 32 octets aléatoires et conserve dans le document uniquement leur empreinte SHA-256, l’échéance et, après une tentative d’inscription, sa date. Le lien affiché à l’administrateur contient le secret dans le fragment. L’application le retire de la barre d’adresse dès l’ouverture. Seul un envoi de formulaire explicite soumet le secret au serveur. L’adresse de connexion doit correspondre à la candidature. Les coordonnées professionnelles, modifiables, ne servent jamais à identifier le compte. Ni la candidature initiale ni les notes internes ne figurent dans les réponses des formateurs.

La durée de sept jours s’applique à l’inscription par lien. Un renouvellement remplace l’empreinte. Une identité déjà confirmée est rattachée sans nouveau mot de passe. Une identité non confirmée conserve son mot de passe et doit terminer la confirmation d’origine. La connexion avec une identité confirmée permet de rattacher un dossier accepté même après expiration du lien. Pour retirer l’accord avant rattachement, rouvrir ou refuser le dossier. Cela invalide l’invitation et retire la fiche vierge, sans supprimer d’identité Auth.

Le serveur soumet l’inscription à Supabase Auth avec la clé publiable. Il demande une redirection vers la prévisualisation stable, avec `/?confirmation=1`. Une connexion explicite est requise. Aucune session issue du lien ou de l’inscription n’est reprise par le pilote. Les réglages de confirmation, de messagerie SMTP et de redirection sont partagés avec le site existant et restent inchangés. Tester la réception sur une adresse autorisée et vérifier la redirection avant toute diffusion. Une personne sans accès Vercel ne peut pas ouvrir le pilote protégé. Les mots de passe et les liens ne doivent jamais être consignés.

## Navigateur et droits

Le navigateur appelle `/api/reseau` sur la même origine HTTPS. Les POST exigent une origine conforme et du JSON de moins de 1 Mio. Les réponses privées ne sont pas mises en cache. Les identifiants passent par l’API du pilote vers Supabase Auth. Le navigateur conserve un cookie HttpOnly, Secure et SameSite Strict valable au plus une heure. Aucun jeton de renouvellement n’est conservé. La déconnexion ferme la session locale. Une session révoquée ou expirée impose une nouvelle connexion.

- Un visiteur consulte les fiches publiques, dépose une demande et peut réserver une place. Il ne voit ni la liste des inscrits ni les demandes.
- Un formateur complète son profil, prépare et publie ses stages, consulte ses inscriptions et sollicite un recyclage. Il n’accorde aucune habilitation.
- Un administrateur rattache des comptes confirmés, gère les habilitations, suit et classe les demandes. Il confirme l’évaluation de recyclage par une action distincte. Un module retiré entre la demande et la validation bloque le renouvellement groupé.

Les échéances suivent le calendrier de Paris. Les alertes sont affichées dans l’espace formateur. Aucune relance n’est envoyée par courriel. Une habilitation doit couvrir la date du stage. Les modules expirés ne permettent plus de nouvelles publications.

## Paiements Stripe en environnement de test

L’intégration est désactivée par défaut. Elle est réservée à la prévisualisation privée. Elle ignore les variables Stripe historiques et refuse les clés réelles. Elle ne contient aucune instruction de transfert ou de prélèvement de commission. La simulation locale fonctionne sans Stripe.

1. Vérifier le propriétaire du compte Vital Protect et sélectionner son environnement de test dédié. Dans les variables serveur de la prévisualisation de branche, définir `VP_V2_STRIPE_TEST_ACCOUNT` avec l’identifiant du compte de test et `VP_V2_STRIPE_TEST_KEY` avec une clé restreinte de test. Autoriser la lecture du compte courant et la création et lecture des sessions Checkout.
2. Préparer sur l’adresse stable de cette branche la réception de notifications signées par POST sur `/api/stripe-test`. Conserver la protection du pilote. Vérifier que le canal de livraison autorisé atteint cette fonction et conserve le corps brut. Si la protection Vercel intercepte les appels Stripe, laisser le paiement désactivé jusqu’à la mise en place d’un canal adapté.
3. Sélectionner les événements de ce compte de test `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded` et `checkout.session.async_payment_failed`. Placer le secret de cette destination dans `VP_V2_STRIPE_TEST_WEBHOOK`. Définir `VP_V2_STRIPE_READY=test` uniquement après ces vérifications, reconstruire le pilote et contrôler la livraison signée et le parcours de bout en bout avec des données de test. En cas d’échec, désactiver le pilote de paiement, reconstruire et révoquer la clé de test concernée.

Le serveur vérifie le compte avant de créer une session et récupère le montant depuis l’inscription confirmée. Un retour navigateur ne prouve aucun règlement. Le serveur relit la session Stripe, vérifie le mode, la référence, la tentative, la devise et le montant. Les confirmations répétées ne doivent rien changer. Un montant incohérent impose un contrôle manuel. Si une création est interrompue, reprendre le même paiement. Après 23 heures sans identifiant de session, contrôler la tentative dans Stripe avant toute intervention manuelle.

Les statuts et dates de mise à jour sont visibles par le titulaire et l’administration. Une session de paiement ouverte, en traitement, à contrôler ou réglée empêche le retrait de l’inscrit et l’annulation de la formation. Une expiration ou un échec confirmé permet un nouvel essai. Aucun remboursement automatique n’est prévu.

## Contrôles et limites

Lancer `npm test`. Vérifier ensuite le build privé et la réponse visiteur de l’API, les droits avec un compte habilité et l’absence de données privées côté visiteur. Utiliser uniquement des identités fictives dans les simulations.

Le document JSON partagé avec verrouillage de révision convient au petit volume du pilote. Avant une ouverture nationale, prévoir la séparation des données métier en tables paginées, un stockage privé des photos, une politique d’archivage, la distribution des invitations, la protection des formulaires publics et une revue de la gestion des sessions. Revoir la reprise des anciens dossiers, réservations, consentements et habilitations. Valider les mentions, les contenus et les conditions des formations. Les stages des indépendants se règlent directement auprès de l’organisateur.

Pour retirer le pilote, restreindre le déploiement dans Vercel et retirer les variables de branche avant de reconstruire. Les variables modifiées ne désactivent pas les déploiements antérieurs. Si une coupure immédiate est requise, révoquer dans une transaction dédiée les droits d’exécution du rôle serveur sur les six fonctions V2, en conservant les données. Ne pas supprimer le schéma historique.
