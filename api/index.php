<?php
/* ==========================================================================
   Loc'N'Joy — petit serveur des espaces (PHP, sans base de données)
   - comptes particuliers (mot de passe chiffré avec password_hash)
   - réservations envoyées depuis le site
   - espace admin protégé côté serveur
   Les données sont rangées dans api/data/ (créé tout seul, protégé).
   ========================================================================== */
define('LNJ', 1);
date_default_timezone_set('Europe/Paris');
require __DIR__ . '/config.php';

const DATA_DIR = __DIR__ . '/data';
const GUARD = "<?php http_response_code(404); exit; ?>\n";
const ADMIN_MAX = 12 * 3600;            // session admin : 12 h au maximum
const ADMIN_IDLE = 2 * 3600;            // … et fermée après 2 h sans activité
const CLIENT_TTL = 30 * 24 * 3600;      // session particulier : 30 jours
const PENDING_TTL = 3 * 3600;           // sans réponse sous 3 h : demande refusée automatiquement

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');

/* ---------- réponses ---------- */
function out($data, int $code = 200) { http_response_code($code); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
function fail(string $msg, int $code = 400) { out(['ok' => false, 'error' => $msg], $code); }

/* ---------- stockage : fichiers JSON verrouillés, illisibles depuis le web ---------- */
function ensure_data_dir() {
  if (!is_dir(DATA_DIR)) @mkdir(DATA_DIR, 0700, true);
  if (!is_dir(DATA_DIR . '/sessions')) @mkdir(DATA_DIR . '/sessions', 0700, true);
  $ht = DATA_DIR . '/.htaccess';
  if (!is_file($ht)) @file_put_contents($ht, "Require all denied\nDeny from all\n");
  $ix = DATA_DIR . '/index.html';
  if (!is_file($ix)) @file_put_contents($ix, '');
  if (!is_dir(DATA_DIR) || !is_writable(DATA_DIR)) fail("Le dossier api/data n'est pas accessible en écriture sur l'hébergement.", 500);
}
function store_path(string $name) { return DATA_DIR . '/' . $name . '.php'; }
function store_decode(string $raw) {
  if (strpos($raw, GUARD) === 0) $raw = substr($raw, strlen(GUARD));
  $d = json_decode($raw, true);
  return is_array($d) ? $d : [];
}
function store_read(string $name) {
  $f = store_path($name);
  if (!is_file($f)) return [];
  $h = fopen($f, 'r');
  if (!$h) return [];
  flock($h, LOCK_SH);
  $raw = stream_get_contents($h);
  flock($h, LOCK_UN); fclose($h);
  return store_decode($raw);
}
/* lit, modifie et réécrit sous verrou ; $fn reçoit les données par référence */
function store_update(string $name, callable $fn) {
  $h = fopen(store_path($name), 'c+');
  if (!$h) fail("Enregistrement impossible sur l'hébergement.", 500);
  flock($h, LOCK_EX);
  $data = store_decode(stream_get_contents($h));
  $result = $fn($data);
  rewind($h); ftruncate($h, 0);
  fwrite($h, GUARD . json_encode($data, JSON_UNESCAPED_UNICODE));
  fflush($h); flock($h, LOCK_UN); fclose($h);
  return $result;
}

/* ---------- anti-abus : limite d'essais par adresse IP ---------- */
function client_ip() { return $_SERVER['REMOTE_ADDR'] ?? '0'; }
function throttle(string $what, int $max, int $window, bool $perIp = true) {
  $key = hash('sha256', ($perIp ? client_ip() : '*') . '|' . $what);
  $now = time();
  $blocked = store_update('throttle', function (&$d) use ($key, $max, $window, $now) {
    foreach ($d as $k => $list) {                       // ménage
      $d[$k] = array_values(array_filter($list, fn($t) => $t > $now - 86400));
      if (!$d[$k]) unset($d[$k]);
    }
    $recent = array_filter($d[$key] ?? [], fn($t) => $t > $now - $window);
    if (count($recent) >= $max) return true;
    $d[$key][] = $now;
    return false;
  });
  if ($blocked) fail('Trop de tentatives. Réessayez dans quelques minutes.', 429);
}

/* vérifie le blocage SANS compter d'essai : à appeler avant de tester un mot de passe */
function throttle_check(string $what, int $max, int $window, bool $perIp = true) {
  $key = hash('sha256', ($perIp ? client_ip() : '*') . '|' . $what);
  $now = time();
  $recent = array_filter(store_read('throttle')[$key] ?? [], fn($t) => $t > $now - $window);
  if (count($recent) >= $max) fail('Trop de tentatives. Réessayez dans quelques minutes.', 429);
}

/* ---------- entrée ---------- */
function input() {
  $raw = file_get_contents('php://input');
  if (strlen($raw) > 20000) fail('Demande trop longue.', 413);
  $d = json_decode($raw ?: '{}', true);
  return is_array($d) ? $d : [];
}
function str($v, int $max) {
  $v = trim(is_scalar($v) ? (string)$v : '');
  return function_exists('mb_substr') ? mb_substr($v, 0, $max, 'UTF-8') : substr($v, 0, $max);
}
function email_ok(string $e) { return (bool)filter_var($e, FILTER_VALIDATE_EMAIL) && strlen($e) <= 160; }

/* ---------- session ---------- */
function start_session() {
  $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
  ini_set('session.gc_maxlifetime', (string)CLIENT_TTL);
  ini_set('session.use_strict_mode', '1');
  session_save_path(DATA_DIR . '/sessions');
  session_name('LNJSESS');
  session_set_cookie_params(['lifetime' => CLIENT_TTL, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Lax']);
  session_start();
}
function admin_gen() { return (int)(store_read('admin')['gen'] ?? 0); }
function is_admin() {
  if (empty($_SESSION['admin_at'])) return false;
  $now = time();
  $expired = $now - $_SESSION['admin_at'] > ADMIN_MAX
    || $now - ($_SESSION['admin_seen'] ?? 0) > ADMIN_IDLE
    || ($_SESSION['admin_gen'] ?? -1) !== admin_gen();
  if ($expired) { unset($_SESSION['admin_at'], $_SESSION['admin_seen'], $_SESSION['admin_gen'], $_SESSION['admin_sec']); return false; }
  $_SESSION['admin_seen'] = $now;
  return true;
}
function masked_ip() {
  $ip = client_ip();
  if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) return preg_replace('/\.\d+$/', '.x', $ip);
  $parts = explode(':', $ip);
  return implode(':', array_slice($parts, 0, 3)) . ':…';
}

/* demandes restées sans réponse 3 h : refusées automatiquement */
function expire_pending() {
  $now = time();
  $late = fn($r) => ($r['status'] ?? '') === 'wait' && ($t = strtotime($r['createdAt'] ?? '')) && $now - $t >= PENDING_TTL;
  if (!array_filter(store_read('reservations'), $late)) return;
  store_update('reservations', function (&$list) use ($late) {
    foreach ($list as &$r) {
      if (!$late($r)) continue;
      $r['status'] = 'no';
      $r['auto'] = true;
      $r['decidedAt'] = date('c', strtotime($r['createdAt']) + PENDING_TTL);
    }
  });
}
function need_admin() { if (!is_admin()) fail('Session admin expirée. Reconnectez-vous.', 401); }
function current_user() {
  $id = $_SESSION['uid'] ?? null;
  if (!$id) return null;
  foreach (store_read('users') as $u) if ($u['id'] === $id) return $u;
  return null;
}
function public_user(array $u) { return ['name' => $u['name'], 'email' => $u['email'], 'phone' => $u['phone'] ?? '', 'created' => $u['created'] ?? '']; }
function admin_hash() {
  $a = store_read('admin');
  return $a['hash'] ?? ADMIN_INITIAL_HASH;
}

/* ---------- protections des requêtes ---------- */
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = (string)($_GET['a'] ?? '');

if ($action === 'ping') out(['ok' => true]);

if ($method !== 'POST') fail('Méthode non autorisée.', 405);
// une page d'un autre site ne peut pas envoyer ces requêtes
if (($_SERVER['HTTP_X_LNJ'] ?? '') !== '1') fail('Requête refusée.', 403);
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$host = explode(':', (string)($_SERVER['HTTP_HOST'] ?? ''))[0];
if ($origin !== '' && strcasecmp((string)parse_url($origin, PHP_URL_HOST), $host) !== 0) fail('Requête refusée.', 403);

ensure_data_dir();
start_session();
$in = input();

switch ($action) {

  /* ======================= particulier ======================= */
  case 'signup': {
    throttle('signup', 10, 3600);
    $name = str($in['name'] ?? '', 100);
    $email = strtolower(str($in['email'] ?? '', 160));
    $phone = str($in['phone'] ?? '', 40);
    $pass = (string)($in['pass'] ?? '');
    if ($name === '' || !email_ok($email)) fail('Nom ou email invalide.');
    if (strlen($pass) < 6 || strlen($pass) > 200) fail('Le mot de passe doit faire au moins 6 caractères.');
    $user = [
      'id' => bin2hex(random_bytes(12)), 'name' => $name, 'email' => $email, 'phone' => $phone,
      'hash' => password_hash($pass, PASSWORD_DEFAULT), 'created' => date('Y-m-d'),
    ];
    $exists = store_update('users', function (&$users) use ($user) {
      foreach ($users as $u) if ($u['email'] === $user['email']) return true;
      $users[] = $user;
      return false;
    });
    if ($exists) fail('Un compte existe déjà avec cet email. Connectez-vous.', 409);
    session_regenerate_id(true);
    $_SESSION['uid'] = $user['id'];
    out(['ok' => true, 'user' => public_user($user)]);
  }

  case 'login': {
    $email = strtolower(str($in['email'] ?? '', 160));
    $pass = (string)($in['pass'] ?? '');
    throttle_check('login-fail', 8, 900);
    $found = null;
    foreach (store_read('users') as $u) if ($u['email'] === $email) { $found = $u; break; }
    if (!$found || !password_verify($pass, $found['hash'])) {
      throttle('login-fail', 1000, 900);
      fail('Email ou mot de passe incorrect.', 401);
    }
    session_regenerate_id(true);
    $_SESSION['uid'] = $found['id'];
    out(['ok' => true, 'user' => public_user($found)]);
  }

  case 'logout': {
    unset($_SESSION['uid']);
    out(['ok' => true]);
  }

  case 'me': {
    $u = current_user();
    if (!$u) out(['ok' => true, 'user' => null, 'admin' => is_admin()]);
    expire_pending();
    $mine = array_values(array_filter(store_read('reservations'), fn($r) => ($r['uid'] ?? '') === $u['id']));
    foreach ($mine as &$r) unset($r['uid']);
    out(['ok' => true, 'user' => public_user($u), 'reservations' => $mine, 'admin' => is_admin()]);
  }

  /* rattacher une réservation faite sans être connecté : référence + même email */
  case 'claim': {
    $u = current_user();
    if (!$u) fail('Connectez-vous d\'abord.', 401);
    $ref = strtoupper(str($in['ref'] ?? '', 40));
    $res = store_update('reservations', function (&$list) use ($ref, $u) {
      foreach ($list as &$r) {
        if ($r['id'] !== $ref) continue;
        if (strtolower($r['email'] ?? '') !== $u['email']) return 'email';
        if (!empty($r['uid']) && $r['uid'] !== $u['id']) return 'taken';
        $r['uid'] = $u['id'];
        return 'ok';
      }
      return 'none';
    });
    if ($res !== 'ok') {
      throttle('claim-fail', 10, 900);
      fail($res === 'email' ? 'Cette réservation a été faite avec un autre email.' : 'Référence introuvable.', 404);
    }
    out(['ok' => true]);
  }

  /* ======================= réservation (formulaire du site) ======================= */
  case 'reserve': {
    throttle('reserve', 15, 3600);
    $ref = strtoupper(str($in['id'] ?? '', 40));
    if (!preg_match('/^LNJ-[A-Z0-9]{6,24}$/', $ref)) fail('Référence invalide.');
    $email = strtolower(str($in['email'] ?? '', 160));
    if (!email_ok($email)) fail('Email invalide.');
    $u = current_user();
    $opts = array_slice(array_map(fn($o) => str($o, 80), is_array($in['options'] ?? null) ? $in['options'] : []), 0, 12);
    $r = [
      'id' => $ref,
      'uid' => ($u && $u['email'] === $email) ? $u['id'] : null,
      'car' => str($in['car'] ?? '', 80), 'cat' => str($in['cat'] ?? '', 80),
      'price' => (float)($in['price'] ?? 0), 'days' => (int)($in['days'] ?? 0), 'total' => (float)($in['total'] ?? 0),
      'options' => $opts,
      'name' => str($in['name'] ?? '', 120), 'email' => $email, 'phone' => str($in['phone'] ?? '', 40),
      'pickup' => str($in['pickup'] ?? '', 200),
      'dropoff' => str($in['dropoff'] ?? '', 260),
      'from' => str($in['from'] ?? '', 10), 'fromTime' => str($in['fromTime'] ?? '', 5),
      'to' => str($in['to'] ?? '', 10), 'toTime' => str($in['toTime'] ?? '', 5),
      'notes' => str($in['notes'] ?? '', 2000),
      'status' => 'wait', 'created' => date('Y-m-d'), 'createdAt' => date('c'),
    ];
    $dup = store_update('reservations', function (&$list) use ($r) {
      foreach ($list as $x) if ($x['id'] === $r['id']) return true;
      array_unshift($list, $r);
      return false;
    });
    if ($dup) fail('Réservation déjà enregistrée.', 409);
    out(['ok' => true, 'linked' => (bool)$r['uid']]);
  }

  /* ======================= admin ======================= */
  case 'admin_login': {
    $user = strtolower(str($in['user'] ?? '', 160));
    $pass = (string)($in['pass'] ?? '');
    throttle_check('admin-fail', 5, 900);                // cette adresse : 5 erreurs / 15 min
    throttle_check('admin-fail-all', 30, 3600, false);   // toutes adresses : 30 erreurs / h
    if ($user !== strtolower(ADMIN_EMAIL) || !password_verify($pass, admin_hash())) {
      store_update('admin', function (&$a) { $a['fails'] = (int)($a['fails'] ?? 0) + 1; });
      throttle('admin-fail-all', 1000, 3600, false);
      throttle('admin-fail', 1000, 900);
      fail('Identifiant ou mot de passe incorrect.', 401);
    }
    session_regenerate_id(true);
    $sec = store_update('admin', function (&$a) {
      $before = ['last' => $a['logins'][0] ?? null, 'fails' => (int)($a['fails'] ?? 0)];
      $a['fails'] = 0;
      $a['logins'] = array_slice(array_merge([['at' => date('c'), 'ip' => masked_ip()]], $a['logins'] ?? []), 0, 10);
      return $before;
    });
    $_SESSION['admin_at'] = $_SESSION['admin_seen'] = time();
    $_SESSION['admin_gen'] = admin_gen();
    $_SESSION['admin_sec'] = $sec;
    out(['ok' => true]);
  }

  case 'admin_logout': {
    unset($_SESSION['admin_at'], $_SESSION['admin_seen'], $_SESSION['admin_gen'], $_SESSION['admin_sec']);
    out(['ok' => true]);
  }

  case 'admin_list': {
    need_admin();
    expire_pending();
    $list = store_read('reservations');
    foreach ($list as &$r) unset($r['uid']);
    out(['ok' => true, 'reservations' => $list, 'pendingHours' => PENDING_TTL / 3600, 'security' => $_SESSION['admin_sec'] ?? null]);
  }

  case 'admin_update': {
    need_admin();
    $id = str($in['id'] ?? '', 40);
    $status = (string)($in['status'] ?? '');
    if (!in_array($status, ['ok', 'no', 'done'], true)) fail('Statut invalide.');
    $found = store_update('reservations', function (&$list) use ($id, $status) {
      foreach ($list as &$r) if ($r['id'] === $id) {
        $r['status'] = $status;
        $r['auto'] = false;
        $r['decidedAt'] = date('c');
        return true;
      }
      return false;
    });
    if (!$found) fail('Réservation introuvable.', 404);
    out(['ok' => true]);
  }

  case 'admin_delete': {
    need_admin();
    $id = str($in['id'] ?? '', 40);
    store_update('reservations', function (&$list) use ($id) {
      $list = array_values(array_filter($list, fn($r) => $r['id'] !== $id));
    });
    out(['ok' => true]);
  }

  case 'admin_password': {
    need_admin();
    throttle_check('admin-fail', 5, 900);
    $old = (string)($in['old'] ?? '');
    $new = (string)($in['new'] ?? '');
    if (!password_verify($old, admin_hash())) { throttle('admin-fail', 1000, 900); fail('Mot de passe actuel incorrect.', 401); }
    if (strlen($new) < 10 || strlen($new) > 200) fail('Le nouveau mot de passe doit faire au moins 10 caractères.');
    $gen = store_update('admin', function (&$a) use ($new) {
      $a['hash'] = password_hash($new, PASSWORD_DEFAULT);
      $a['gen'] = (int)($a['gen'] ?? 0) + 1;
      return $a['gen'];
    });
    $_SESSION['admin_gen'] = $gen;   // cet appareil reste connecté, les autres sont déconnectés
    out(['ok' => true]);
  }

  default:
    fail('Action inconnue.', 404);
}
