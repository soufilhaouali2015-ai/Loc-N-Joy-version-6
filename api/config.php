<?php
/* Loc'N'Joy : réglages du serveur (espace particulier, espace admin, réservations).
   Ce fichier ne contient aucun mot de passe en clair : seulement son empreinte. */
if (!defined('LNJ')) { http_response_code(404); exit; }

const ADMIN_EMAIL = 'locnjoy75@gmail.com';
// Empreinte du mot de passe admin de départ. Il peut être changé depuis l'espace admin.
const ADMIN_INITIAL_HASH = '$2y$10$CnIFARCmxNwrMB5Xh2aZF.DB6ZACzoQA/MhaYQZnwjg49QxLythWa';
