<?php
// Loads config/.env (never hard-code credentials).
function env_load(string $file): array {
    $vars = [];
    if (!is_file($file)) {
        return $vars;
    }
    foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#' || strpos($line, '=') === false) {
            continue;
        }
        [$k, $v] = array_map('trim', explode('=', $line, 2));
        $vars[$k] = $v;
    }
    return $vars;
}

$env = env_load(__DIR__ . '/.env');

function cfg(string $key, $default = null) {
    global $env;
    return $env[$key] ?? $default;
}

define('SUBSCRIPTION_PRICE_PKR', 6000);
define('TRIAL_DAYS', 30);