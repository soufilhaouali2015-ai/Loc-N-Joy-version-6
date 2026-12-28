# Loc'N'Joy · Location de voitures à Paris

Site vitrine one page de location de voitures (agence à Paris), en vanilla HTML/CSS/JS (zéro dépendance).
Direction artistique « route de nuit » : asphalte bleu nuit, ambre des phares, rouge feux arrière.

## Lancer le site

Aucun build nécessaire :

```bash
python3 -m http.server 8080
# puis ouvrir http://localhost:8080
```

Ou simplement ouvrir `index.html` dans un navigateur. Pour l'espace particulier/admin
et l'enregistrement des réservations, il faut PHP : `php -S localhost:8080`.

## Ce qu'il contient

- **Loader compteur de vitesse** : aiguille, arc et check-list de départ animés.
- **Hero génératif** : canvas « autoroute de nuit » (marquage défilant, phares et feux arrière), le pointeur braque le point de fuite.
- **Recherche de disponibilité** : ville, dates, catégorie → filtre la flotte et pré-remplit le calculateur.
- **Catalogue flotte** (11 voitures : citadines premium en boîte automatique, citadines petit budget avec caution de 300 €) : cartes 3D tilt en rangées de 3, carrousel photo automatique par carte, fiche technique complète en modale façon constructeur (une seule photo). Voir `images/README.md`.
- **Espace Loc'N'Joy** (`espace.html`, hors référencement) : portail à deux entrées, compte particulier avec suivi des réservations, espace admin protégé avec KPI, filtres, recherche, changement de statut et export CSV. Les demandes envoyées depuis le site arrivent dans l'espace admin, enregistrées sur le serveur (PHP).
- **Calculateur de prix** : durée, options, remise longue durée (−10 % dès 7 jours), total en direct.
- **Mini-jeu « Le Slalom »** : évitez les cônes sur 800 m et gagnez un code promo (clavier, swipe, d-pad).
- **Signature** : ligne médiane de route dessinée au scroll avec marqueur-voiture, scroll inertiel avec inclinaison sur ordinateur (allégé : animations en pause hors écran), traînée de phares derrière le curseur, marquee, textes scramble, compteurs, accordéons, avis rotatifs, réservation par email, stickers draggables, easter egg (tapez `vroom`).

## Images

Les photos des voitures sont dans `images/`, une par dossier de modèle. Elles ont
été traitées pour effacer les plaques d'immatriculation et flouter les enseignes
des professionnels (voir `images/README.md`). Chaque visuel possède un **secours
génératif intégré** (dégradé + silhouette SVG) : si une photo manque, le site
reste impeccable, aucune image cassée possible.

### Retraiter les photos

Le script de traitement (recadrage, effacement des plaques, floutage) se relance avec :

```bash
pip install pillow numpy
python3 scripts/process-photos.py
```

## Réservations par email

Le formulaire « Réserver » (véhicule, agence d'Aubervilliers ou livraison, dates et
heures, extras, coordonnées) envoie chaque demande à **locnjoy75@gmail.com** via
[FormSubmit](https://formsubmit.co), sans serveur à gérer.

**À faire une seule fois** : à la toute première demande envoyée depuis le site en
ligne, FormSubmit envoie à locnjoy75@gmail.com un email « Activate Form ». Cliquez sur
le lien : les demandes suivantes arrivent directement. Tant que ce n'est pas fait, le
client voit un bouton pour envoyer sa demande par email lui-même.

Les extras et leurs prix se modifient dans la liste `EXTRAS` en haut de la section
« 9. RÉSERVATION » de `js/main.js`.

## Espace et stockage des données

`espace.html` sert à la fois le compte particulier et l'espace admin. Les comptes
et les réservations sont enregistrés sur le serveur du site par `api/index.php`
(PHP, aucune base de données à créer) : on les retrouve depuis n'importe quel
appareil.

- Les données sont rangées dans `api/data/`, créé tout seul à la première
  utilisation et illisible depuis internet. **Ne jamais supprimer ce dossier sur
  l'hébergement** en remettant le site en ligne : il contient les comptes et les
  réservations.
- Mots de passe chiffrés (`password_hash`), connexion admin vérifiée par le
  serveur, limite d'essais en cas d'erreurs répétées.
- Mot de passe admin : changeable depuis l'espace admin (« Changer le mot de passe »). Le changer
  déconnecte tous les autres appareils.
- Connexion admin en deux étapes : mot de passe, puis code à 6 chiffres envoyé à
  locnjoy75@gmail.com (fonction `mail()` de l'hébergement, valable 10 min, 5 essais).
  Code de secours (SECOURS-XXXX-XXXX, une seule fois) si l'email n'arrive pas ; un nouveau
  se crée depuis l'admin (bouton « Code de secours »). En dernier recours, mettre
  `ADMIN_2FA = false` dans `api/config.php`.
- Anciennes demandes (reçues seulement par email) : bouton « Importer d'anciennes
  demandes » dans l'admin. Coller le texte des emails, ou choisir un fichier .mbox
  (Google Takeout) / .eml. Elles arrivent « En attente », marquées « importée », sans
  refus automatique ; un même email importé deux fois n'est pas dupliqué.
- Demande sans réponse de l'admin sous 3 h : refusée automatiquement (« Refusée (sans
  réponse) » dans l'admin, « Refusée » côté client). L'admin affiche le temps restant.
- Session admin : fermée après 2 h sans activité (12 h au maximum). 5 erreurs de mot de
  passe = blocage 15 min par adresse, 30 erreurs/h toutes adresses confondues ; la
  connexion précédente et les essais ratés sont affichés à l'admin.
- Une réservation faite sans être connecté s'ajoute au compte avec sa référence
  (même email que le compte).
- Vérifier que PHP marche sur l'hébergement : ouvrir `/api/index.php?a=ping`,
  la page doit afficher `{"ok":true}`.
- Tester en local : `php -S localhost:8080` à la racine du site.

## Accessibilité & robustesse

- `prefers-reduced-motion` respecté (canvas et animations désactivés).
- Fallbacks tactiles (d-pad du jeu, scroll natif, pas de curseur custom).
- Navigation clavier : focus visibles, modale fermable à Échap, ARIA sur menus/accordéons/onglets.
- Responsive jusqu'à 360 px, sans débordement horizontal.
