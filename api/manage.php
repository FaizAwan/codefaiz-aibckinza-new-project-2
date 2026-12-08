<?php
// Admin read/update endpoints for service inquiries and contact messages.
// Every request needs a logged-in staff user with the admin role.
require_once __DIR__ . '/bootstrap.php';

$pdo = db();
$action = $_GET['action'] ?? 'list';
$resource = $_GET['resource'] ?? '';

$u = require_login('admin', 'superadmin');

// Only these two resources are exposed here.
$RESOURCES = [
    'inquiries' => ['table' => 'service_inquiries', 'search' => ['name', 'email', 'service_slug', 'message']],
    'contacts' => ['table' => 'contact_messages', 'search' => ['name', 'email', 'message']],
];
if (!isset($RESOURCES[$resource])) json_error('Unknown resource.', 400);
$cfg = $RESOURCES[$resource];

// Super admins are platform owners and have no hospital tenant, so they see no hospital rows.
if (($u['role'] ?? '') === 'superadmin') json_out(['ok' => true, 'data' => []]);

if ($action === 'list') {
    $q = trim($_GET['q'] ?? '');
    $sql = "SELECT * FROM {$cfg['table']}";
    $params = [];
    if ($q !== '') {
        $likes = array_map(fn($c) => "$c LIKE ?", $cfg['search']);
        $sql .= ' WHERE ' . implode(' OR ', $likes);
        foreach ($cfg['search'] as $_) $params[] = "%$q%";
    }
    $sql .= ' ORDER BY id DESC LIMIT 200';
    $s = $pdo->prepare($sql);
    $s->execute($params);
    json_out(['ok' => true, 'data' => $s->fetchAll()]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_error('Method not allowed', 405);
require_csrf();
$d = body();

// Mark an inquiry or contact message as handled, or note it. Only the whitelisted columns are touched.
if ($action === 'mark') {
    required($d, ['id', 'status']);
    $allowed = ['new', 'in_progress', 'resolved'];
    if (!in_array($d['status'], $allowed, true)) json_error('Invalid status.', 422);
    if ($resource === 'contacts') json_error('Contact messages use read/unread only.', 422);
    $pdo->prepare("UPDATE {$cfg['table']} SET status = ? WHERE id = ?")
        ->execute([$d['status'], (int) $d['id']]);
    json_out(['ok' => true, 'message' => 'Status updated.']);
}

json_error('Unknown action.', 400);