<?php
// GET: who is logged in + a CSRF token for the page.
require_once __DIR__ . '/../bootstrap.php';
$u = current_user();
json_out(['ok' => true, 'user' => $u, 'csrf' => csrf_token()]);