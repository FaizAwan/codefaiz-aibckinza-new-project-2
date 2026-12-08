<?php
// Final bill: adds OPD fees, ward charges (per day), lab tests and pharmacy items.
require_once __DIR__ . '/bootstrap.php';

require_active_tenant();
$tid = tenant_id();
$pdo = db();
$action = $_GET['action'] ?? 'preview';

// Calculate totals for one patient (or one admission) from source tables.
function compute_bill(PDO $pdo, int $tid, int $patientId): array {
    $opd = $pdo->prepare(
        "SELECT COALESCE(SUM(d.opd_fee),0) FROM admissions a
         JOIN doctors d ON d.id = a.doctor_id WHERE a.tenant_id = ? AND a.patient_id = ?"
    );
    $opd->execute([$tid, $patientId]);

    $ward = $pdo->prepare(
        "SELECT COALESCE(SUM(
            GREATEST(1, CEIL(TIMESTAMPDIFF(HOUR, a.admitted_at, COALESCE(a.discharged_at, NOW())) / 24)) * w.per_day_charge
         ),0)
         FROM admissions a JOIN beds b ON b.id = a.bed_id JOIN wards w ON w.id = b.ward_id
         WHERE a.tenant_id = ? AND a.patient_id = ?"
    );
    $ward->execute([$tid, $patientId]);

    $lab = $pdo->prepare("SELECT COALESCE(SUM(price),0) FROM lab_tests WHERE tenant_id = ? AND patient_id = ?");
    $lab->execute([$tid, $patientId]);

    // Pharmacy total is stored when a pharmacist records a sale in dispense table (kept simple: medicine total stored on bills)
    $pharma = $pdo->prepare("SELECT COALESCE(SUM(pharmacy_total),0) FROM bills WHERE tenant_id = ? AND patient_id = ? AND status = 'open'");
    $pharma->execute([$tid, $patientId]);

    $o = (int) $opd->fetchColumn();
    $w = (int) $ward->fetchColumn();
    $l = (int) $lab->fetchColumn();
    $p = (int) $pharma->fetchColumn();
    return ['opd_total' => $o, 'ward_total' => $w, 'lab_total' => $l, 'pharmacy_total' => $p,
            'grand_total' => $o + $w + $l + $p];
}

if ($action === 'preview') {
    require_login('admin', 'cashier');
    $pid = (int) ($_GET['patient_id'] ?? 0);
    if (!$pid) json_error('patient_id is required.', 422);
    json_out(['ok' => true, 'data' => compute_bill($pdo, $tid, $pid)]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_error('Method not allowed', 405);
require_csrf();
$d = body();

if ($action === 'finalize') {
    require_login('admin', 'cashier');
    required($d, ['patient_id']);
    $pid = (int) $d['patient_id'];
    $totals = compute_bill($pdo, $tid, $pid);

    $pdo->beginTransaction();
    try {
        $adm = $pdo->prepare('SELECT id FROM admissions WHERE tenant_id = ? AND patient_id = ? ORDER BY id DESC LIMIT 1');
        $adm->execute([$tid, $pid]);
        $admissionId = $adm->fetchColumn() ?: null;

        $pdo->prepare(
            "INSERT INTO bills (tenant_id, patient_id, admission_id, opd_total, ward_total, lab_total, pharmacy_total, grand_total, status)
             VALUES (?,?,?,?,?,?,?,?,'paid')"
        )->execute([$tid, $pid, $admissionId, $totals['opd_total'], $totals['ward_total'],
                    $totals['lab_total'], $totals['pharmacy_total'], $totals['grand_total']]);
        $billId = (int) $pdo->lastInsertId();

        // Discharge any still-active admission so the bed is released.
        $active = $pdo->prepare('SELECT id, bed_id FROM admissions WHERE tenant_id = ? AND patient_id = ? AND discharged_at IS NULL FOR UPDATE');
        $active->execute([$tid, $pid]);
        foreach ($active->fetchAll() as $a) {
            $pdo->prepare('UPDATE admissions SET discharged_at = NOW() WHERE id = ?')->execute([$a['id']]);
            $pdo->prepare("UPDATE beds SET status = 'free' WHERE id = ?")->execute([$a['bed_id']]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_error('Could not finalize bill.', 500);
    }
    json_out(['ok' => true, 'bill_id' => $billId, 'data' => $totals, 'message' => 'Final bill created.']);
}

json_error('Unknown action.', 400);