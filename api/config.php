<?php
/* Loc'N'Joy : réglages du serveur (espace particulier, espace admin, réservations).
   Ce fichier ne contient aucun mot de passe en clair : seulement son empreinte. */
if (!defined('LNJ')) { http_response_code(404); exit; }

const ADMIN_EMAIL = 'locnjoy75@gmail.com';
// Empreinte du mot de passe admin. Il peut être changé depuis l'espace admin.
// Si cette ligne change, elle remplace le mot de passe choisi dans l'admin.
// Double vérification : après le mot de passe, un code à 6 chiffres est envoyé à ADMIN_EMAIL.
// En cas de souci d'email impossible à régler, mettre false ici (sur IONOS) pour revenir au mot de passe seul.
const ADMIN_2FA = true;
// Empreinte du code de secours de départ (utilisable une fois si l'email n'arrive pas).
// Un nouveau code de secours peut être créé depuis l'espace admin.
const ADMIN_BACKUP_INITIAL_HASH = '$2y$10$tMeNpj3MOfwtASGu66d9bO6Cjd/97XaXLmd.OFe/vMwcyVuvB2oQq';
const ADMIN_INITIAL_HASH = '$2y$12$CD71juC58ARe60qKMjeSAOxcsXaFIU/D/E1N8L1qCN784Bo1TbfHS';
