<?php
// Admit / discharge patients and manage bed occupancy.
// One bed = one active patient (enforced by DB unique key AND checked here).
require_once __DIR__ . '/bootstrap.php';

require_active_tenant();
$tid = tenant_id();
$pdo = db();
$action = $_GET['action'] ?? 'list';

if ($action === 'list') {
    require_login('admin', 'doctor', 'nurse', 'cashier');
    $s = $pdo->prepare(
        'SELECT a.id, a.admitted_at, a.discharged_at, a.diagnosis, p.full_name AS patient,
                b.bed_number, w.name AS ward, d.full_name AS doctor
         FROM admissions a
         JOIN patients p ON p.id = a.patient_id
         JOIN beds b ON b.id = a.bed_id
         JOIN wards w ON w.id = b.ward_id
         LEFT JOIN doctors d ON d.id = a.doctor_id
         WHERE a.tenant_id = ?
         ORDER BY a.id DESC LIMIT 200'
    );
    $s->execute([$tid]);
    json_out(['ok' => true, 'data' => $s->fetchAll()]);
}

if ($action === 'free_beds') {
    require_login('admin', 'nurse');
    $s = $pdo->prepare(
        "SELECT b.id, b.bed_number, w.name AS ward FROM beds b
         JOIN wards w ON w.id = b.ward_id
         WHERE b.tenant_id = ? AND b.status = 'free' ORDER BY w.name, b.bed_number"
    );
    $s->execute([$tid]);
    json_out(['ok' => true, 'data' => $s->fetchAll()]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_error('Method not allowed', 405);
require_csrf();
$d = body();

if ($action === 'admit') {
    require_login('admin', 'nurse');
    required($d, ['patient_id', 'bed_id']);

    $pdo->beginTransaction();
    try {
        // Lock the bed row so two nurses can never grab the same bed.
        $b = $pdo->prepare("SELECT id, status FROM beds WHERE id = ? AND tenant_id = ? FOR UPDATE");
        $b->execute([(int) $d['bed_id'], $tid]);
        $bed = $b->fetch();
        if (!$bed) throw new RuntimeException('Bed not found.');
        if ($bed['status'] !== 'free') throw new RuntimeException('This bed is already occupied.');

        $p = $pdo->prepare('SELECT id FROM patients WHERE id = ? AND tenant_id = ?');
        $p->execute([(int) $d['patient_id'], $tid]);
        if (!$p->fetch()) throw new RuntimeException('Patient not found.');

        $pdo->prepare('INSERT INTO admissions (tenant_id, patient_id, doctor_id, bed_id, diagnosis) VALUES (?,?,?,?,?)')
            ->execute([$tid, (int) $d['patient_id'], $d['doctor_id'] ?: null, (int) $d['bed_id'], $d['diagnosis'] ?? null]);
        $pdo->prepare("UPDATE beds SET status = 'occupied' WHERE id = ?")->execute([(int) $d['bed_id']]);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_error($e instanceof RuntimeException ? $e->getMessage() : 'Could not admit patient.', 409);
    }
    json_out(['ok' => true, 'message' => 'Patient admitted.']);
}

if ($action === 'discharge') {
    require_login('admin', 'nurse');
    required($d, ['admission_id']);

    $pdo->beginTransaction();
    try {
        $a = $pdo->prepare('SELECT id, bed_id, patient_id FROM admissions WHERE id = ? AND tenant_id = ? AND discharged_at IS NULL FOR UPDATE');
        $a->execute([(int) $d['admission_id'], $tid]);
        $adm = $a->fetch();
        if (!$adm) throw new RuntimeException('Active admission not found.');

        $pdo->prepare('UPDATE admissions SET discharged_at = NOW() WHERE id = ?')->execute([$adm['id']]);
        $pdo->prepare("UPDATE beds SET status = 'free' WHERE id = ?")->execute([$adm['bed_id']]);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_error($e instanceof RuntimeException ? $e->getMessage() : 'Could not discharge.', 409);
    }
    json_out(['ok' => true, 'message' => 'Patient discharged. Bed is free.']);
}

json_error('Unknown action.', 400);