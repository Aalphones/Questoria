<?php

declare(strict_types=1);

// Verbindet das Backend mit der Wegwerf-MySQL aus testdb.ps1. Pruefskripte binden diese Datei
// ein; direkt aufgerufen legt sie die Datenbank an und spielt die Migrationen ein.
// backend/.env wird bewusst nicht geladen, sie zeigt auf die Produktivdatenbank.

use App\Database\Connection;
use App\Migrations\MigrationRunner;

require __DIR__ . '/../../backend/vendor/autoload.php';

$testDatabase = 'questoria_test';

$_ENV = array_merge($_ENV, [
    'APP_ENV' => 'probe',
    'DB_HOST' => '127.0.0.1',
    'DB_PORT' => '3399',
    'DB_NAME' => $testDatabase,
    'DB_USER' => 'root',
    'DB_PASS' => '',
]);

if (realpath($_SERVER['SCRIPT_FILENAME']) !== __FILE__) {
    return;
}

$server = new PDO('mysql:host=127.0.0.1;port=3399', 'root', '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
if (in_array('--fresh', $argv, true)) {
    $server->exec("DROP DATABASE IF EXISTS {$testDatabase}");
}
$server->exec("CREATE DATABASE IF NOT EXISTS {$testDatabase} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");

$results = (new MigrationRunner(Connection::pdo()))->run();
$applied = array_filter($results, static fn (array $result): bool => $result['status'] === 'applied');

echo sprintf("%d Migrationen, davon %d neu angewendet.\n", count($results), count($applied));
