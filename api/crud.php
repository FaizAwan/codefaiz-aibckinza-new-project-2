<?php
// Generic tenant-safe CRUD + search + dashboard for the core data tables.
// Every query includes tenant_id from the session, never from the request.
require_once __DIR__ . '/bootstrap.php';

require_active_tenant();
$tid = tenant_id();
$pdo = db();

// Table => allowed columns (whitelist prevents SQL injection via column names)
$TABLES = [
    'patients' => [
        'roles' => ['admin', 'doctor', 'nurse', 'cashier'],
        'fields' => ['mrn', 'full_name', 'gender', 'dob', 'phone', 'address'],
        'search' => ['full_name', 'mrn', 'phone'],
        'required' => ['full_name'],
    ],
    'doctors' => [
        'roles' => ['admin'],
        'fields' => ['full_name', 'specialty', 'phone', 'opd_fee'],
        'search' => ['full_name', 'specialty'],
        'required' => ['full_name', 'specialty'],
    ],
    'wards' => [
        'roles' => ['admin'],
        'fields' => ['name', 'per_day_charge'],
        'search' => ['name'],
        'required' => ['name'],
    ],
    'beds' => [
        'roles' => ['admin'],
        'fields' => ['ward_id', 'bed_number', 'status'],
        'search' => ['bed_number'],
        'required' => ['ward_id', 'bed_number'],
    ],
    'lab_tests' => [
        'roles' => ['admin', 'doctor', 'lab'],
        'fields' => ['patient_id', 'test_name', 'price', 'result', 'status'],
        'search' => ['test_name'],
        'required' => ['patient_id', 'test_name'],
    ],
    'medicines' => [
        'roles' => ['admin', 'pharmacist'],
        'fields' => ['name', 'unit_price', 'stock'],
        'search' => ['name'],
        'required' => ['name'],
    ],
];

$table = $_GET['table'] ?? '';
$action = $_GET['action'] ?? 'list';
if ($action === 'dashboard') {
    // handled below
} elseif (!isset($TABLES[$table])) {
    json_error('Unknown table.', 400);
}

// Helper: make sure a foreign id belongs to THIS tenant (prevents cross-tenant linking).
function assert_owned(string $tbl, $id): void {
    global $pdo, $tid;
    $s = $pdo->prepare("SELECT id FROM $tbl WHERE id = ? AND tenant_id = ?");
    $s->execute([(int) $id, $tid]);
    if (!$s->fetch()) json_error("Invalid reference in $tbl.", 422);
}

// ---------- DASHBOARD ----------
if ($action === 'dashboard') {
    require_login();
    $count = fn(string $sql, array $p = []) => (function () use ($pdo, $sql, $p) {
        $s = $pdo->prepare($sql); $s->execute($p); return (int) $s->fetchColumn();
    })();
    json_out(['ok' => true, 'data' => [
        'patients' => $count('SELECT COUNT(*) FROM patients WHERE tenant_id = ?', [$tid]),
        'doctors' => $count('SELECT COUNT(*) FROM doctors WHERE tenant_id = ?', [$tid]),
        'beds_free' => $count("SELECT COUNT(*) FROM beds WHERE tenant_id = ? AND status = 'free'", [$tid]),
        'beds_occupied' => $count("SELECT COUNT(*) FROM beds WHERE tenant_id = ? AND status = 'occupied'", [$tid]),
        'admitted' => $count('SELECT COUNT(*) FROM admissions WHERE tenant_id = ? AND discharged_at IS NULL', [$tid]),
        'lab_pending' => $count("SELECT COUNT(*) FROM lab_tests WHERE tenant_id = ? AND status = 'ordered'", [$tid]),
        'revenue' => $count("SELECT COALESCE(SUM(grand_total),0) FROM bills WHERE tenant_id = ? AND status = 'paid'", [$tid]),
    ]]);
}

$u = require_login(...$TABLES[$table]['roles']);

// ---------- LIST / SEARCH ----------
if ($action === 'list') {
    $q = trim($_GET['q'] ?? '');
    $sql = "SELECT * FROM $table WHERE tenant_id = ?";
    $params = [$tid];
    if ($q !== '') {
        $likes = array_map(fn($c) => "$c LIKE ?", $TABLES[$table]['search']);
        $sql .= ' AND (' . implode(' OR ', $likes) . ')';
        foreach ($TABLES[$table]['search'] as $_) $params[] = "%$q%";
    }
    $sql .= ' ORDER BY id DESC LIMIT 200';
    $s = $pdo->prepare($sql);
    $s->execute($params);
    json_out(['ok' => true, 'data' => $s->fetchAll()]);
}

// Writes require POST + CSRF
if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_error('Method not allowed', 405);
require_csrf();
$d = body();

// Build clean field values from the whitelist
$values = [];
foreach ($TABLES[$table]['fields'] as $f) {
    if (array_key_exists($f, $d)) $values[$f] = $d[$f] === '' ? null : $d[$f];
}

// ---------- DELETE ----------
if ($action === 'delete') {
    required($d, ['id']);
    if ($table === 'beds') {
        $busy = $pdo->prepare('SELECT COUNT(*) FROM admissions WHERE bed_id = ? AND tenant_id = ? AND discharged_at IS NULL');
        $busy->execute([(int) $d['id'], $tid]);
        if ((int) $busy->fetchColumn() > 0) json_error('This bed is occupied. Discharge the patient first.', 409);
    }
    $s = $pdo->prepare("DELETE FROM $table WHERE id = ? AND tenant_id = ?");
    $s->execute([(int) $d['id'], $tid]);
    json_out(['ok' => true, 'message' => 'Deleted.']);
}

required($d, $TABLES[$table]['required']);

// Foreign-key ownership checks
if (isset($values['ward_id'])) assert_owned('wards', $values['ward_id']);
if (isset($values['patient_id'])) assert_owned('patients', $values['patient_id']);

// ---------- CREATE / UPDATE ----------
if ($action === 'create') {
    if ($table === 'patients' && empty($values['mrn'])) {
        $values['mrn'] = 'MRN' . date('ymd') . random_int(1000, 9999);
    }
    $values['tenant_id'] = $tid;
    $cols = array_keys($values);
    $sql = 'INSERT INTO ' . $table . ' (' . implode(',', $cols) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')';
    $pdo->prepare($sql)->execute(array_values($values));
    json_out(['ok' => true, 'id' => (int) $pdo->lastInsertId(), 'message' => 'Saved.']);
}

if ($action === 'update') {
    required($d, ['id']);
    if (empty($values)) json_error('Nothing to update.', 422);
    $sets = implode(', ', array_map(fn($c) => "$c = ?", array_keys($values)));
    $params = array_values($values);
    $params[] = (int) $d['id'];
    $params[] = $tid;
    $pdo->prepare("UPDATE $table SET $sets WHERE id = ? AND tenant_id = ?")->execute($params);
    json_out(['ok' => true, 'message' => 'Updated.']);
}

json_error('Unknown action.', 400);