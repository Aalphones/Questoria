<?php

declare(strict_types=1);

// Prueft eine wiederhergestellte Datenbank samt kopiertem storage/:
//   Zeilen je Tabelle, Welten mit Owner, Releases mit Grants, und ob jede Datei
//   eines Releases noch den Hash hat, den sein Manifest nennt.
// Aufruf:  php tools/backup/check-restore.php --storage=<Ordner storage/>
// Verbindung ueber die Umgebung: DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS.
// Ende mit Code 1, sobald etwas nicht stimmt. Laeuft nie gegen den Server:
// restore-probe.ps1 setzt die Umgebung auf die lokale Probe-Datenbank.

$options = getopt('', ['storage:']);
$storage = rtrim((string) ($options['storage'] ?? ''), '\\/');

if ($storage === '' || !is_dir($storage)) {
    fwrite(STDERR, "--storage=<Ordner> fehlt oder existiert nicht.\n");
    exit(1);
}

$name = (string) getenv('DB_NAME');

if ($name !== 'questoria_restore_probe') {
    fwrite(STDERR, "Abbruch: geprueft wird nur die Datenbank questoria_restore_probe.\n");
    exit(1);
}

$pdo = new PDO(
    sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', getenv('DB_HOST'), getenv('DB_PORT') ?: '3306', $name),
    (string) getenv('DB_USER'),
    (string) getenv('DB_PASS'),
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC],
);

$failures = 0;
$fail = static function (string $message) use (&$failures): void {
    $failures++;
    echo "  FEHLER: $message\n";
};

echo "Tabellen:\n";
foreach ($pdo->query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")->fetchAll(PDO::FETCH_NUM) as [$table]) {
    $count = $pdo->query('SELECT COUNT(*) FROM `' . $table . '`')->fetchColumn();
    echo sprintf("  %-24s %s\n", $table, $count);
}

echo "Welten:\n";
$worlds = $pdo->query(
    'SELECT w.world_id, w.status, w.active_release_id, u.username AS owner,
            (SELECT COUNT(*) FROM world_grants g WHERE g.world_id = w.world_id AND g.status = \'active\') AS grants,
            (SELECT COUNT(*) FROM world_releases r WHERE r.world_id = w.world_id) AS releases
       FROM worlds w LEFT JOIN users u ON u.id = w.owner_id ORDER BY w.world_id',
)->fetchAll();

foreach ($worlds as $world) {
    echo sprintf(
        "  %s  Owner %s  Status %s  aktiv %s  Grants %d  Releases %d\n",
        $world['world_id'],
        $world['owner'] ?? '(fehlt)',
        $world['status'],
        $world['active_release_id'] ?? '-',
        $world['grants'],
        $world['releases'],
    );

    if ($world['owner'] === null) {
        $fail('Welt ' . $world['world_id'] . ' hat keinen Owner');
    }
}

echo "Release-Dateien gegen Manifest:\n";
$checked = 0;

foreach ($pdo->query('SELECT release_id, world_id, manifest FROM world_releases ORDER BY release_id')->fetchAll() as $release) {
    $manifest = json_decode((string) $release['manifest'], true);

    if (!is_array($manifest)) {
        $fail('Manifest von ' . $release['release_id'] . ' ist kein JSON');

        continue;
    }

    $expected = [];

    if (isset($manifest['content_hash'])) {
        $expected['content.json'] = (string) $manifest['content_hash'];
    }

    foreach ((array) ($manifest['asset_hashes'] ?? []) as $file => $digest) {
        $expected[(string) $file] = (string) $digest;
    }

    foreach ($expected as $file => $digest) {
        $found = null;

        foreach (['releases', 'preview/releases'] as $base) {
            $path = $storage . '/' . $base . '/' . $release['release_id'] . '/' . $file;

            if (is_file($path)) {
                $found = $path;

                break;
            }
        }

        $checked++;

        if ($found === null) {
            $fail($release['release_id'] . '/' . $file . ' fehlt im storage/');
        } elseif (hash_file('sha256', $found) !== $digest) {
            $fail($release['release_id'] . '/' . $file . ' hat einen anderen Hash als das Manifest');
        }
    }

    // Auch der Asset-Datensatz muss zum Manifest passen.
    foreach ((array) ($manifest['asset_hashes'] ?? []) as $file => $digest) {
        $query = $pdo->prepare('SELECT 1 FROM world_assets WHERE world_id = ? AND asset_id = ? AND sha256 = UNHEX(?)');
        $query->execute([$release['world_id'], $file, $digest]);

        if ($query->fetchColumn() === false) {
            $fail('Asset ' . $file . ' von ' . $release['release_id'] . ' passt nicht zu world_assets');
        }
    }
}

echo "  $checked Dateien gegen Manifeste geprueft\n";
echo $failures === 0 ? "OK\n" : "$failures Fehler\n";

exit($failures === 0 ? 0 : 1);
