<?php

declare(strict_types=1);

use App\Database\Connection;
use App\Migrations\MigrationRunner;
use Dotenv\Dotenv;

if (PHP_SAPI !== 'cli') {
    exit(1);
}

require __DIR__ . '/../vendor/autoload.php';

function stopSetup(string $reason): never
{
    fwrite(STDERR, $reason . PHP_EOL);
    exit(1);
}

Dotenv::createImmutable(dirname(__DIR__))->safeLoad();
$action = $argv[2] ?? '';
if (($argv[1] ?? '') !== '--confirm=questoria_m1_local'
    || ($_ENV['APP_ENV'] ?? '') !== 'local'
    || ($_ENV['DB_HOST'] ?? '') !== '127.0.0.1'
    || ($_ENV['DB_PORT'] ?? '3306') !== '3306'
    || ($_ENV['DB_NAME'] ?? '') !== 'questoria_m1_local'
    || ($_ENV['DB_USER'] ?? '') !== 'questoria_m1_local'
    || !in_array($action, ['init', 'grant', 'revoke'], true)
    || $argc !== ($action === 'init' ? 3 : 4)) {
    stopSetup('Lokales Ziel oder Auftrag nicht bestätigt.');
}

try {
    $db = Connection::pdo();
    if ($db->query('SELECT DATABASE()')->fetchColumn() !== 'questoria_m1_local') {
        stopSetup('Falsche Datenbank.');
    }

    $accounts = ['a', 'b', 'c'];
    if ($action === 'init') {
        foreach ($accounts as $letter) {
            $password = getenv('QUESTORIA_LOCAL_' . strtoupper($letter));
            if (!$password) {
                stopSetup('Lokale Kennwörter fehlen.');
            }
            $passwords[$letter] = $password;
        }
        if (count(array_unique($passwords)) !== 3) {
            stopSetup('Drei verschiedene Kennwörter erforderlich.');
        }
        (new MigrationRunner($db))->run();
    }

    $db->beginTransaction();
    $find = $db->prepare('SELECT id, username, password_hash FROM users WHERE email = ? FOR UPDATE');
    $profile = $db->prepare('SELECT display_name FROM player_profiles WHERE user_id = ?');
    foreach ($accounts as $letter) {
        $name = 'm1-' . $letter;
        $email = $name . '@example.invalid';
        $find->execute([$email]);
        $row = $find->fetch();
        if (!$row && $action === 'init') {
            $db->prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)')->execute([
                $name, $email, password_hash($passwords[$letter], PASSWORD_DEFAULT), $letter === 'c' ? 'spieler' : 'elternteil',
            ]);
            $ids[$letter] = (int) $db->lastInsertId();
            $db->prepare('INSERT INTO player_profiles (user_id, display_name) VALUES (?, ?)')->execute([$ids[$letter], $name]);
            continue;
        }
        if (!$row || $row['username'] !== $name
            || ($action === 'init' && !password_verify($passwords[$letter], $row['password_hash']))) {
            throw new RuntimeException();
        }
        $ids[$letter] = (int) $row['id'];
        $profile->execute([$row['id']]);
        if ($profile->fetchAll(PDO::FETCH_COLUMN) !== [$name]) {
            throw new RuntimeException();
        }
    }

    if ($action !== 'init') {
        $owner = $db->prepare('SELECT owner_id FROM worlds WHERE world_id = ? FOR UPDATE');
        $owner->execute([$argv[3]]);
        if (!in_array((int) $owner->fetchColumn(), [$ids['a'], $ids['b']], true)) {
            throw new RuntimeException();
        }
        $status = $action === 'grant' ? 'active' : 'revoked';
        $db->prepare(
            "INSERT INTO world_grants (world_id, user_id, permission, status) VALUES (?, ?, 'play', ?)
             ON DUPLICATE KEY UPDATE status = ?, revoked_at = IF(? = 'revoked', CURRENT_TIMESTAMP, NULL)",
        )->execute([$argv[3], $ids['c'], $status, $status, $status]);
    }
    $db->commit();
    echo "Lokaler Auftrag abgeschlossen. A und B verwenden denselben Wunschslug m1-insel.\n";
} catch (Throwable) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    stopSetup('Einrichtung fehlgeschlagen. Lokale Verbindung, Migrationsstand und Fixture-Identitäten prüfen.');
}
