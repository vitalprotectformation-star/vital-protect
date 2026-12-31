# Vital Protect · Réseau V2

Branche de prévisualisation autonome du site Vital Protect. Le site en production et son historique restent sur main. Ne pas fusionner cette branche de démonstration directement en production. Le dossier de prévisualisation a son propre ensemble de fichiers pour éviter d’exécuter les fonctions de paiement, les courriels ou les autres traitements du site historique.

## Essayer la V2

Le bouton « Tester les rôles » donne accès au site public, aux profils des formateurs et à l’administration. Les comptes, les dates et les lieux sont fictifs. L’état est conservé dans le navigateur, par origine. Saisir exclusivement des données fictives. Les nouveaux liens de stage et de profil reflètent ces données locales. La réinitialisation remet les exemples de départ.

- Depuis l’espace formateur, créer une date, saisir un lieu, le tarif et la capacité, puis publier. Ouvrir la fiche et inscrire une personne. Contrôler sa présence dans Inscriptions et enregistrer un désistement pour restituer la place.
- L’habilitation pro de Camille expire dans 65 jours. Créer une date au-delà de l’échéance et conserver son brouillon. Depuis Mes habilitations, demander un recyclage. Dans l’administration, valider le module concerné après évaluation et traiter la demande. Reprendre le brouillon.
- Sélectionner un à trois modules et soumettre une candidature. Vérifier les demandes en administration. Les paiements de formation et les relances ne sont pas activés.
- Le site ne transmet aucun essai à l’ancien Supabase. Une photo est conservée localement. Les liens de contact ouvrent uniquement le logiciel de messagerie ou le téléphone à la demande du visiteur.

## Vérification locale

Node 22 ou 24. Aucune dépendance externe pour exécuter le site.

    npm test
    npm run build
    python3 -m http.server 8200 --directory dist

## Périmètre

La carte s’appuie sur les contours Natural Earth et affiche la métropole et la Corse. La liste accepte aussi les autres territoires. Les photos et le logo proviennent du dépôt Vital Protect. Police Inter sous OFL, licence dans v2/public/fonts.

Le serveur et ses tests sont dans api et v2/server. Les étapes pour un pilote connecté figurent dans v2/docs/serveur.md. Le serveur est volontairement désactivé sur le déploiement de démonstration. Un pilote multi-utilisateur nécessitera une instance de test dédiée, des comptes, un paramétrage des accès, puis les vérifications en ligne. Avant tout basculement, prévoir notamment la reprise des habilitations, le traitement des réservations et versements historiques, la validation des fiches pédagogiques, les pages légales, les modalités des formations et du recyclage ainsi que les tests d’envoi et d’encaissement. Aucun paiement ne transite par le site pour les stages indépendants.
