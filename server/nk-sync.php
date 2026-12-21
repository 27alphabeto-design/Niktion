<?php
/* Niktion · cassetta di sincronizzazione.
   Conserva solo dati cifrati sul dispositivo (AES-256-GCM): il server non può leggerli.
   Ogni "spazio" è un codice casuale di 32 caratteri; l'accesso richiede un gettone derivato dalla password,
   di cui qui si salva solo l'impronta SHA-256. */
$ALLOW = ['https://27alphabeto-design.github.io'];
$MAX = 60 * 1024 * 1024;
$o = $_SERVER['HTTP_ORIGIN'] ?? '';
if (in_array($o, $ALLOW, true)) { header('Access-Control-Allow-Origin: ' . $o); header('Vary: Origin'); }
header('Access-Control-Allow-Methods: GET, PUT, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-Space, X-Token, X-Base');
header('Access-Control-Expose-Headers: X-Rev');
header('Access-Control-Max-Age: 86400');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
$m = $_SERVER['REQUEST_METHOD'];
if ($m === 'OPTIONS') { http_response_code(204); exit; }
function out($c, $a = []) { http_response_code($c); header('Content-Type: application/json'); echo json_encode($a); exit; }
$space = $_SERVER['HTTP_X_SPACE'] ?? ''; $tok = $_SERVER['HTTP_X_TOKEN'] ?? '';
if (!preg_match('/^[a-f0-9]{32}$/', $space) || !preg_match('/^[a-f0-9]{64}$/', $tok)) out(400, ['e' => 'richiesta non valida']);
$dir = __DIR__ . '/nkdata';
if (!is_dir($dir)) { mkdir($dir, 0700, true); file_put_contents("$dir/.htaccess", "Require all denied\nDeny from all\n"); file_put_contents("$dir/index.html", ''); }
$meta = "$dir/$space.json"; $blob = "$dir/$space.bin"; $lock = fopen("$dir/$space.lock", 'c'); flock($lock, LOCK_EX);
$cur = is_file($meta) ? json_decode(file_get_contents($meta), true) : null;
$h = hash('sha256', $tok);
if ($cur && !hash_equals($cur['h'], $h)) { usleep(400000); out(403, ['e' => 'password o codice non corretti']); }
if ($m === 'GET') {
  if (!$cur || !is_file($blob)) out(404, ['rev' => 0]);
  header('X-Rev: ' . $cur['rev']); header('Content-Type: application/octet-stream'); readfile($blob); exit;
}
if ($m === 'PUT') {
  $base = intval($_SERVER['HTTP_X_BASE'] ?? '-1'); $rev = $cur ? intval($cur['rev']) : 0;
  if ($base !== $rev) { header('X-Rev: ' . $rev); out(409, ['rev' => $rev]); }
  $body = file_get_contents('php://input', false, null, 0, $MAX + 1);
  if ($body === false || strlen($body) < 28) out(400, ['e' => 'dati mancanti']);
  if (strlen($body) > $MAX) out(413, ['e' => 'troppo grande']);
  file_put_contents("$blob.tmp", $body); rename("$blob.tmp", $blob);
  $rev++; file_put_contents($meta, json_encode(['h' => $h, 'rev' => $rev, 't' => time()]));
  header('X-Rev: ' . $rev); out(200, ['rev' => $rev]);
}
out(405, ['e' => 'metodo non consentito']);
