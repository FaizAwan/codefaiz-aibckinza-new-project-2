<?php
// Shared API bootstrap: session, JSON helpers, CSRF, auth, tenant gate.
require_once __DIR__ . '/../config/db.php';

session_set_cookie_params([
    'httponly' => true,
    'samesite' => 'Lax',
    'secure' => !empty($_SERVER['HTTPS']),
]);
session_start();

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

function json_out($data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function json_error(string $msg, int $code = 400): void {
    json_out(['ok' => false, 'error' => $msg], $code);
}

function body(): array {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw, true);
    return is_array($data) ? $data : $_POST;
}

function csrf_token(): string {
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

// Every state-changing request must send the CSRF token in the X-CSRF-Token header.
function require_csrf(): void {
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!$sent || empty($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], $sent)) {
        json_error('Security token invalid. Refresh the page.', 419);
    }
}

function current_user(): ?array {
    return $_SESSION['user'] ?? null;
}

function require_login(array ...$roles): array {
    $u = current_user();
    if (!$u) {
        json_error('Please log in first.', 401);
    }
    if ($roles && !in_array($u['role'], $roles, true)) {
        json_error('You do not have permission for this action.', 403);
    }
    return $u;
}

// Returns the tenant id of the logged-in user. Super admins have no tenant here.
function tenant_id(): int {
    $u = require_login();
    if (empty($u['tenant_id'])) {
        json_error('No hospital is linked to this account.', 403);
    }
    return (int) $u['tenant_id'];
}

// Blocks a tenant whose subscription is unpaid/expired/blocked. Re-checked on every request.
function require_active_tenant(): void {
    $tid = tenant_id();
    $stmt = db()->prepare('SELECT status, subscription_ends_at FROM tenants WHERE id = ?');
    $stmt->execute([$tid]);
    $t = $stmt->fetch();
    if (!$t) {
        json_error('Hospital not found.', 403);
    }
    $expired = $t['subscription_ends_at'] && strtotime($t['subscription_ends_at']) < time();
    if (in_array($t['status'], ['unpaid', 'expired', 'blocked'], true) || $expired) {
        json_error('Subscription inactive. Please pay PKR 6,000 to continue.', 402);
    }
}

// Generic validation helper.
function required(array $data, array $fields): void {
    foreach ($fields as $f) {
        if (!isset($data[$f]) || trim((string) $data[$f]) === '') {
            json_error("Field '$f' is required.", 422);
        }
    }
}