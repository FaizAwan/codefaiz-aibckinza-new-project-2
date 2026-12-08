<?php
// POST: save a contact form message to the database.
require_once __DIR__ . '/../bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_error('Method not allowed', 405);
require_csrf();

$d = body();
required($d, ['name', 'email', 'message']);
$email = filter_var(trim($d['email']), FILTER_VALIDATE_EMAIL);
if (!$email) json_error('Enter a valid email.', 422);

db()->prepare('INSERT INTO contact_messages (name, email, message) VALUES (?,?,?)')
    ->execute([mb_substr(trim($d['name']), 0, 120), $email, mb_substr(trim($d['message']), 0, 2000)]);

json_out(['ok' => true, 'message' => 'Thank you! We will reply soon.']);