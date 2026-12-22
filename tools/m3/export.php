<?php

declare(strict_types=1);

// Schreibt je Welt und Release die Weltkonfiguration, wie der Spieler sie über /api/content/themes/{id} erhält.
use App\Authoring\Access;
use App\Services\ContentReader;
use App\Services\ReleaseSource;

require __DIR__ . '/lib.php';

$_ENV['JWT_SECRET'] = bin2hex(random_bytes(24));
$out = $argv[1] ?? WORK . '/cfg';
@mkdir($out, 0777, true);
$pdo = App\Database\Connection::pdo();
$rows = $pdo->query('SELECT world_id, release_id FROM world_releases ORDER BY world_id, created_at, release_id')->fetchAll(PDO::FETCH_ASSOC);
$count = [];
foreach ($rows as $row) {
    $count[$row['world_id']] = ($count[$row['world_id']] ?? 0) + 1;
    $row['number'] = $count[$row['world_id']];
    $owner = (int) $pdo->query("SELECT owner_id FROM worlds WHERE world_id = '{$row['world_id']}'")->fetchColumn();
    $name = $pdo->query("SELECT username FROM users WHERE id = $owner")->fetchColumn();
    $login = (new App\Services\AuthService())->login("$name@example.invalid", 'probe-passwort-' . $name);
    $access = Access::session($login['token']);
    $world = (new ContentReader(new ReleaseSource($access, $row['world_id'], $row['release_id'])))->world();
    $file = "$out/{$row['world_id']}_r{$row['number']}.json";
    file_put_contents($file, json_encode(['world_id' => $row['world_id'], 'release_id' => $row['release_id'], 'number' => (int) $row['number'], 'config' => $world], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    say("$file");
}
