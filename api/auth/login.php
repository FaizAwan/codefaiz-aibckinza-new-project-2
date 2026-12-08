<?php
// POST: login for super admin, hospital staff and patients.
require_once __DIR__ . '/../bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_error('Method not allowed', 405);
require_csrf();

$d = body();
required($d, ['email', 'password']);
$email = strtolower(trim($d['email']));
$pdo = db();

// 1) Super admin
$s = $pdo->prepare('SELECT id, name, password_hash FROM super_admins WHERE email = ?');
$s->execute([$email]);
if ($row = $s->fetch()) {
    if (password_verify($d['password'], $row['password_hash'])) {
        session_regenerate_id(true);
        $_SESSION['user'] = ['id' => (int) $row['id'], 'name' => $row['name'], 'role' => 'superadmin', 'tenant_id' => null];
        json_out(['ok' => true, 'redirect' => '../superadmin/index.html']);
    }
    json_error('Email or password is incorrect.', 401);
}

// 2) Hospital user (admin, doctor, nurse, lab, pharmacist, cashier, patient)
$u = $pdo->prepare('SELECT id, tenant_id, full_name, password_hash, role, patient_id, is_active FROM users WHERE email = ?');
$u->execute([$email]);
$user = $u->fetch();
if (!$user || !password_verify($d['password'], $user['password_hash'])) {
    json_error('Email or password is incorrect.', 401);
}
if (!$user['is_active']) json_error('This account is disabled.', 403);

// Check the tenant subscription before letting them in.
$t = $pdo->prepare('SELECT status, subscription_ends_at FROM tenants WHERE id = ?');
$t->execute([$user['tenant_id']]);
$tenant = $t->fetch();
$expired = $tenant && $tenant['subscription_ends_at'] && strtotime($tenant['subscription_ends_at']) < time();
if (!$tenant || in_array($tenant['status'], ['unpaid', 'expired', 'blocked'], true) || $expired) {
    json_error('Your subscription is unpaid or expired. Please pay PKR 6,000 to continue.', 402);
}

session_regenerate_id(true);
$_SESSION['user'] = [
    'id' => (int) $user['id'],
    'name' => $user['full_name'],
    'role' => $user['role'],
    'tenant_id' => (int) $user['tenant_id'],
    'patient_id' => $user['patient_id'] ? (int) $user['patient_id'] : null,
];

// Paths are relative to the calling page (login.html sits at the project root).
$redirect = $user['role'] === 'patient' ? 'app/patient-portal.html' : 'app/dashboard.html';
json_out(['ok' => true, 'redirect' => $redirect]);