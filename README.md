# Vital Protect · Réseau V2

Cette branche contient le pilote privé du réseau de formateurs indépendants. La production reste sur `main`. Les stages suivent les programmes Vital Protect. Le formateur choisit sa date, son lieu, son tarif et sa capacité. Il encaisse directement les règlements. Aucune commission ni cotisation d’affiliation n’est prélevée.

## Accès au pilote

Ouvrir la prévisualisation protégée Vercel, puis « Mon espace ». Utiliser un compte Vital Protect confirmé et rattaché à la V2. L’administration et l’espace formateur partagent la même entrée. Les demandes, fiches, stages et inscriptions du pilote sont partagés entre les appareils.

1. L’administrateur rattache un formateur à partir de l’adresse de son compte confirmé. La fiche est masquée et les droits d’enseignement sont vides.
2. Le formateur renseigne ses coordonnées professionnelles. Il choisit si sa fiche apparaît dans l’annuaire. Un stage publié affiche toujours ses coordonnées de contact.
3. L’administrateur valide les modules évalués pour deux ans. Le formateur peut publier une date couverte par son habilitation ou conserver un brouillon.
4. Le formateur suit les inscriptions et les désistements. Les alertes à 60 et 30 jours apparaissent dans son espace. Il peut demander un recyclage unique pour ses modules. L’administrateur confirme l’évaluation avant le renouvellement groupé.

Le pilote ne crée pas de compte Auth et n’envoie ni invitation ni courriel de rappel. Aucune transaction de paiement n’est déclenchée. L’agenda et l’annuaire sont initialement vides. Les fiches historiques restent dans le site précédent.

## Démonstration locale

Avec Node 22 ou 24, exécuter les commandes suivantes sans variables de déploiement.

    npm test
    npm run build
    python3 -m http.server 8200 --directory dist

« Tester les rôles » apparaît uniquement en démonstration. Les données fictives restent dans le navigateur. Les essais locaux ne sont pas importés dans le pilote.

## Exploitation

Voir [le fonctionnement du serveur](v2/docs/serveur.md). Cette branche utilise un arbre de fichiers autonome et bloque le déploiement de production. Une mise en ligne demande un plan de reprise, une revue des accès, des contenus pédagogiques et des mentions du site, ainsi qu’une validation des parcours réels.

La carte utilise les contours Natural Earth pour la métropole et la Corse. La liste accepte aussi les autres territoires. Les photos et le logo proviennent du dépôt Vital Protect. Police Inter sous OFL, licence dans v2/public/fonts.

## Parcours publics

L’accueil présente les trois programmes et les deux parcours vers les stages ou la formation de formateur. Les titres courts des modules servent à l’orientation. Les identifiants, les objectifs et les durées des programmes restent inchangés.

Une demande de stage peut être déposée depuis l’accueil, un programme, l’agenda, l’annuaire et la page de contact. Ce type de demande (`local`) conserve la ville, le module éventuel et les coordonnées dans le pilote. Le filtre de l’administration regroupe les villes saisies sans distinguer accents et casse. Ces demandes ne sont ni des réservations ni des listes d’inscrits transmises aux formateurs.

Une inscription confirmée donne accès à un fichier calendrier individuel généré sur l’appareil avec les horaires de Paris, le lieu et la fiche du stage. Les données personnelles de l’inscrit en sont exclues. Une modification ultérieure du stage ne met pas à jour le calendrier importé.
