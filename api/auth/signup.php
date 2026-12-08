<?php
// POST: create a hospital (tenant) + its admin user, with a 30-day trial.
require_once __DIR__ . '/../bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_error('Method not allowed', 405);
require_csrf();

$d = body();
required($d, ['hospital_name', 'owner_name', 'email', 'password']);

$email = filter_var(trim($d['email']), FILTER_VALIDATE_EMAIL);
if (!$email) json_error('Enter a valid email.', 422);
if (strlen($d['password']) < 8) json_error('Password must be at least 8 characters.', 422);

$pdo = db();
$exists = $pdo->prepare('SELECT id FROM users WHERE email = ? UNION SELECT id FROM tenants WHERE owner_email = ?');
$exists->execute([$email, $email]);
if ($exists->fetch()) json_error('This email is already registered.', 409);

$pdo->beginTransaction();
try {
    $ends = date('Y-m-d H:i:s', strtotime('+' . TRIAL_DAYS . ' days'));
    $pdo->prepare('INSERT INTO tenants (hospital_name, owner_email, status, subscription_ends_at) VALUES (?,?,?,?)')
        ->execute([trim($d['hospital_name']), $email, 'trial', $ends]);
    $tid = (int) $pdo->lastInsertId();

    $pdo->prepare('INSERT INTO users (tenant_id, full_name, email, password_hash, role) VALUES (?,?,?,?,?)')
        ->execute([$tid, trim($d['owner_name']), $email, password_hash($d['password'], PASSWORD_DEFAULT), 'admin']);
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    json_error('Could not create account. Please try again.', 500);
}

json_out(['ok' => true, 'message' => 'Account created. Your 30-day trial has started. Please log in.']);