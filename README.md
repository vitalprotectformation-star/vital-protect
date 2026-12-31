# Vital Protect · Réseau V2

Cette branche contient le pilote privé du réseau de formateurs indépendants. La production reste sur `main`. Les stages suivent les programmes Vital Protect. Le formateur choisit sa date, son lieu, son tarif et sa capacité. Il encaisse directement les règlements. Aucune commission ni cotisation d’affiliation n’est prélevée.

## Accès au pilote

Ouvrir la prévisualisation protégée Vercel, puis « Mon espace ». Utiliser un compte Vital Protect confirmé et rattaché à la V2. L’administration et l’espace formateur partagent la même entrée. Les demandes, fiches, stages et inscriptions du pilote sont partagés entre les appareils.

1. Dans **Demandes**, ouvrir une candidature et choisir **Retenir la candidature**. Confirmer l’adresse. Une nouvelle fiche reste privée et sans habilitation. Si un compte confirmé existe déjà, il est rattaché immédiatement. Une fiche existante et ses habilitations sont conservées.
2. Pour une nouvelle identité, copier le lien affiché et le remettre au candidat à l’adresse de sa candidature. Le candidat doit aussi avoir accès à la prévisualisation Vercel. Il choisit son mot de passe, confirme son adresse si demandé puis revient dans **Mon espace** pour se connecter.
3. Le formateur renseigne ses coordonnées professionnelles. Il choisit si sa fiche apparaît dans l’annuaire. Un stage publié affiche toujours ses coordonnées de contact.
4. L’administrateur valide les modules évalués pour deux ans. Le formateur peut publier une date couverte par son habilitation ou conserver un brouillon.
5. Le formateur suit les inscriptions et les désistements. Les alertes à 60 et 30 jours apparaissent dans son espace. Il peut demander un recyclage unique pour ses modules. L’administrateur confirme l’évaluation avant le renouvellement groupé.

Le lien d’inscription est valable sept jours et ne s’affiche qu’à sa création. Dans **Formateurs**, filtrer les profils **À activer** pour remplacer un lien perdu. L’ancien lien cesse de fonctionner. Avant rattachement, rouvrir ou refuser la candidature annule le lien et retire la fiche vierge. Une fois le compte rattaché, une suspension des publications reste possible.

Le pilote ne distribue pas les invitations et ne programme aucune relance. À la demande du candidat, l’inscription peut déclencher le courriel de confirmation de Supabase Auth. Le mot de passe d’un compte existant reste inchangé. Aucune transaction de paiement n’est déclenchée. L’agenda et l’annuaire sont initialement vides. Les fiches historiques restent dans le site précédent.

## Planning de formation

Dans **Administration → Sessions**, créer une formation initiale ou une journée de recyclage. Choisir les modules, les horaires de début et de fin, l’adresse, la capacité et les tarifs. Les prix proposés sont de 490, 590 ou 690 € pour un, deux ou trois modules et de 249 € pour le recyclage. Une date peut rester en brouillon. Une session publiée apparaît dans le pilote aux personnes concernées. Les stages organisés par les indépendants gardent leur propre agenda.

1. Le candidat indique éventuellement une date sur **Devenir formateur**. Un formateur choisit sa date de recyclage dans **Mes habilitations**. La demande ne réserve aucune place.
2. Examiner la demande. Pour une formation initiale, retenir la candidature. Dans la session, cliquer sur **Inscrire** puis confirmer, ou ouvrir le dossier et choisir **Inscrire à une session**. L’inscription est visible dans l’espace du formateur dès que son compte est rattaché.
3. En cas de changement, prévenir les personnes concernées directement. Pour déplacer une inscription, enregistrer le désistement puis confirmer une autre date. Fermer les inscriptions laisse les places déjà attribuées intactes. L’annulation conserve la liste et permet de proposer un autre créneau.
4. À partir du début de la session, ouvrir la liste pour l’émargement. Exporter le CSV si nécessaire. Après la fin du recyclage, vérifier la présence puis valider le dossier pour deux ans. Les habilitations initiales restent à valider module par module. Aucun paiement, message ou droit d’enseignement automatique ne découle d’une inscription.

## Paiement des formations

Seul le titulaire d’une inscription confirmée à une formation ou à un recyclage peut lancer un essai depuis **Mon espace → Mes habilitations**. Les tarifs proposés sont de 490 €, 590 € ou 690 € selon les modules et de 249 € pour le recyclage. Le montant retenu est celui de la réservation. Les stages des indépendants restent réglés directement auprès du formateur.

La démonstration locale simule le règlement sans carte. Sur la prévisualisation privée, le paiement est désactivé tant que l’environnement de test Vital Protect n’est pas raccordé. L’administration voit le suivi des essais dans la liste des inscrits et dans son export. Un essai en cours ou validé bloque le désistement en ligne. Aucun essai ne valide une présence ni une habilitation.

## Démonstration locale

Avec Node 22 ou 24, exécuter les commandes suivantes sans variables de déploiement.

    npm ci --ignore-scripts
    npm test
    npm run build
    python3 -m http.server 8200 --directory dist

« Tester les rôles » apparaît uniquement en démonstration. Les données fictives restent dans le navigateur. Les essais locaux ne sont pas importés dans le pilote. Pour une candidature fictive, **Simuler la première connexion** ouvre son profil sans créer d’identité Auth.

## Exploitation

Voir [le fonctionnement du serveur](v2/docs/serveur.md). Cette branche utilise un arbre de fichiers autonome et bloque le déploiement de production. Une mise en ligne demande un plan de reprise, une revue des accès, des contenus pédagogiques et des mentions du site, ainsi qu’une validation des parcours réels.

La carte utilise les contours Natural Earth pour la métropole et la Corse. La liste accepte aussi les autres territoires. Les photos et le logo proviennent du dépôt Vital Protect. Police Inter sous OFL, licence dans v2/public/fonts.

## Parcours publics

L’accueil présente les trois programmes et les deux parcours vers les stages ou la formation de formateur. Les titres courts des modules servent à l’orientation. Les identifiants, les objectifs et les durées des programmes restent inchangés.

Une demande de stage peut être déposée depuis l’accueil, un programme, l’agenda, l’annuaire et la page de contact. Ce type de demande (`local`) conserve la ville, le module éventuel et les coordonnées dans le pilote. Le filtre de l’administration regroupe les villes saisies sans distinguer accents et casse. Ces demandes ne sont ni des réservations ni des listes d’inscrits transmises aux formateurs.

Une inscription confirmée donne accès à un fichier calendrier individuel généré sur l’appareil avec les horaires de Paris, le lieu et la fiche du stage. Les données personnelles de l’inscrit en sont exclues. Une modification ultérieure du stage ne met pas à jour le calendrier importé.
