<?php
// POST: update the logged-in user's name and/or password.
require_once __DIR__ . '/../bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_error('Method not allowed', 405);
require_csrf();

$u = require_login();
$d = body();
$pdo = db();

// Only hospital users have a row in `users`; super admins are edited elsewhere.
if ($u['role'] === 'superadmin') json_error('Platform owner details are managed separately.', 403);

$name = isset($d['name']) ? trim($d['name']) : null;
$newPass = $d['new_password'] ?? null;

if ($name !== null) {
    if ($name === '' || mb_strlen($name) > 120) json_error('Enter a valid name.', 422);
    $pdo->prepare('UPDATE users SET full_name = ? WHERE id = ?')->execute([$name, $u['id']]);
    $_SESSION['user']['name'] = $name;
}

if ($newPass !== null && $newPass !== '') {
    if (strlen($newPass) < 8) json_error('New password must be at least 8 characters.', 422);
    $cur = $pdo->prepare('SELECT password_hash FROM users WHERE id = ?');
    $cur->execute([$u['id']]);
    $row = $cur->fetch();
    if (!$row || !password_verify((string) ($d['current_password'] ?? ''), $row['password_hash'])) {
        json_error('Current password is incorrect.', 401);
    }
    $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
        ->execute([password_hash($newPass, PASSWORD_DEFAULT), $u['id']]);
    session_regenerate_id(true);
}

json_out(['ok' => true, 'message' => 'Profile saved.', 'user' => $_SESSION['user']]);