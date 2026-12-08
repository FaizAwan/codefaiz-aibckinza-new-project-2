<?php
require_once __DIR__ . '/../bootstrap.php';
require_csrf();
$_SESSION = [];
session_destroy();
json_out(['ok' => true]);