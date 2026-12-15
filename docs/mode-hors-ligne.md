# Mode hors ligne

Sur le terrain, le réseau disparaît : sous-sol, salle mécanique, zone rurale. TechIBase continue alors de s'ouvrir et de fonctionner pour l'essentiel de la journée, et envoie vos changements **tout seul** au retour du réseau.

## Ce qui marche sans réseau

| Action | Hors ligne |
|---|---|
| Ouvrir l'application | Oui, si elle a déjà été ouverte une fois avec du réseau (le navigateur garde ses fichiers) |
| Voir **Ma journée**, la liste des bons, les clients et leurs fiches (équipements, contacts, procédures, EPI, journal) | Oui, avec les **dernières données reçues** |
| **Démarrer**, **Terminer** ou remettre un bon à son état précédent depuis **Ma journée** ou l'accueil | Oui : le changement s'affiche tout de suite et part plus tard |
| Ajouter une **note** au journal d'un client depuis **Ma journée** | Oui : elle garde l'heure à laquelle vous l'avez écrite |
| Modifier une fiche, créer un client ou un bon, joindre une photo ou un document, rédiger ou signer un rapport, consulter les mots de passe | **Non** : il faut du réseau (un message le dit) |

Les mots de passe du coffre-fort, les documents et l'administration ne sont **jamais** gardés sur l'appareil.

## Ce que vous voyez

Une bande apparaît sous l'en-tête :

- **Hors ligne** (jaune) : vous voyez les dernières données reçues. S'il y a des changements en attente, leur nombre est indiqué.
- **Envoi en cours** (bleu) : le réseau est revenu, les changements partent dans l'ordre où vous les avez faits.
- **N changements n'ont pas pu être envoyés** (rouge) : le serveur a refusé un changement (par exemple, le bon a été annulé entre-temps). **Voir** liste ces changements ; vous choisissez **Réessayer** ou **Abandonner**.

Quand tout est parti, un message le confirme et la bande disparaît. Le bouton **Voir** montre à tout moment ce qui attend, et **Envoyer maintenant** force un essai.

## Comment ça marche

- Une **mémoire locale** (IndexedDB) garde les écrans consultés, **séparément pour chaque utilisateur**. Elle est **vidée à la déconnexion** : un téléphone partagé ne garde rien de la personne précédente.
- Les changements faits hors ligne forment une **file d'attente** conservée sur l'appareil, même si le navigateur est fermé. L'envoi se fait au retour du réseau, au retour sur l'onglet, et toutes les 30 secondes tant qu'il reste quelque chose.
- Chaque envoi porte une **clé d'idempotence** : si la connexion a coupé juste après l'envoi, le serveur reconnaît la répétition et ne crée ni note en double ni deuxième entrée au [journal d'audit](journal-d-audit.md).
- Un **service worker** garde les fichiers de l'application (jamais les données de l'API). Il est mis à jour à chaque nouvelle version.

## Limites à connaître

- **Dernier qui écrit gagne** : si un collègue modifie le même bon pendant que vous êtes hors ligne, le dernier envoi l'emporte, sauf refus du serveur (bon annulé, bon réassigné).
- Les écrans jamais ouverts avec du réseau n'ont rien à afficher hors ligne.
- Il faut **HTTPS** (ou `localhost`) pour que le navigateur accepte le service worker : voir [Installation](installation.md) pour le HTTPS facultatif. Sans HTTPS, l'application fonctionne comme avant, sans mode hors ligne.
- Un changement abandonné ou refusé n'est pas rejoué ; la déconnexion ne supprime pas la file d'attente (elle reprend à la prochaine connexion de la même personne).

## Installer comme une application

Sur téléphone, le menu du navigateur propose **Ajouter à l'écran d'accueil** : TechIBase s'ouvre alors en plein écran, avec son icône.
