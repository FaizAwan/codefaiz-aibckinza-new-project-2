<?php
// POST: save a service inquiry (public). Validated, honeypot-protected, prepared statements.
require_once __DIR__ . '/../bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_error('Method not allowed', 405);
require_csrf();

$d = body();

// Honeypot: real users leave this empty; bots fill it in. Pretend success.
if (!empty($d['website'])) json_out(['ok' => true, 'message' => 'Thank you! We will contact you soon.']);

required($d, ['service_slug', 'name', 'email', 'message']);

$email = filter_var(trim($d['email']), FILTER_VALIDATE_EMAIL);
if (!$email) json_error('Enter a valid email.', 422);

$slug = strtolower(trim($d['service_slug']));
if (!preg_match('/^[a-z0-9-]{1,80}$/', $slug)) json_error('Unknown service.', 422);

$name = mb_substr(trim($d['name']), 0, 120);
$phone = mb_substr(trim((string) ($d['phone'] ?? '')), 0, 40);
$company = mb_substr(trim((string) ($d['company'] ?? '')), 0, 190);
$message = mb_substr(trim($d['message']), 0, 2000);
if (mb_strlen($message) < 10) json_error('Message should be at least 10 characters.', 422);

// Simple per-session rate limit (max 5 inquiries per 10 minutes)
$now = time();
$_SESSION['inquiry_times'] = array_values(array_filter($_SESSION['inquiry_times'] ?? [], fn($t) => $t > $now - 600));
if (count($_SESSION['inquiry_times']) >= 5) json_error('Too many requests. Please wait a few minutes.', 429);

try {
    db()->prepare(
        'INSERT INTO service_inquiries (service_slug, name, email, phone, company, message) VALUES (?,?,?,?,?,?)'
    )->execute([$slug, $name, $email, $phone ?: null, $company ?: null, $message]);
} catch (Throwable $e) {
    json_error('Could not save your request right now. Please try again later.', 500);
}

$_SESSION['inquiry_times'][] = $now;
json_out(['ok' => true, 'message' => 'Thank you! Your request has been received. We will contact you soon.']);