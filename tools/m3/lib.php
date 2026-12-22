<?php

declare(strict_types=1);

use App\Database\Connection;
use App\Mcp\Registry;
use App\Repositories\UserRepository;

require __DIR__ . '/../testdb/bootstrap.php';

$_ENV['APP_ENV'] = 'probe';
$_ENV['MCP_ISSUER'] = 'http://127.0.0.1:18435';
putenv('APP_ENV=probe');

define('REPO', dirname(__DIR__, 2));
// Zwischenstände (state-Dateien, Weltkonfigurationen) liegen nie im Repository.
define('WORK', rtrim(str_replace('\\', '/', getenv('M3_WORK') ?: sys_get_temp_dir() . '/m3-probe'), '/'));
@mkdir(WORK, 0777, true);

function scopes(): array
{
    return ['content:read', 'draft:write', 'preview:read', 'assets:write', 'release:submit', 'release:publish',
        'release:rollback', 'world:share', 'community:publish', 'contribution:create', 'contribution:submit',
        'contribution:review', 'contribution:merge', 'jobs:work'];
}

function user(string $name): int
{
    $repo = new UserRepository();
    $email = "$name@example.invalid";
    $found = $repo->findByEmail($email);
    if ($found !== null) {
        return (int) $found['id'];
    }
    return (int) $repo->create($email, $name, password_hash('probe-passwort-' . $name, PASSWORD_DEFAULT), 'elternteil');
}

/** Ruft ein MCP-Werkzeug über die Registry auf und liefert die strukturierte Antwort. */
function call(int $user, string $tool, array $args = []): array
{
    $grant = ['user_id' => $user, 'client_id' => 'probe', 'family' => 'probe-' . $user, 'scopes' => scopes()];
    $result = (new Registry($grant))->call(['name' => $tool, 'arguments' => $args]);
    return $result['structuredContent'] ?? $result;
}

function need(array $result, string $what): array
{
    if (($result['ok'] ?? false) !== true) {
        fwrite(STDERR, "FEHLER $what: " . json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PARTIAL_OUTPUT_ON_ERROR) . "\n");
        exit(1);
    }
    return $result;
}

function say(string $line): void
{
    fwrite(STDOUT, $line . "\n");
    fflush(STDOUT);
}

function loadJson(string $path): array
{
    return json_decode(file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
}

/** Lädt jedes Medium aus $dir in den Entwurf und liefert Name => Asset-ID. */
function uploadMedia(int $user, string $draft, array $media, string $dir, string $origin): array
{
    $ids = [];
    foreach ($media as $name => $role) {
        $path = "$dir/$name";
        if (!is_file($path)) {
            throw new RuntimeException("Medium fehlt: $path");
        }
        $bytes = file_get_contents($path);
        $mime = (new finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
        $mime = $mime === 'audio/x-wav' ? 'audio/wav' : $mime;
        $ext = ['image/png' => 'png', 'image/webp' => 'webp', 'audio/wav' => 'wav', 'audio/x-wav' => 'wav', 'audio/mpeg' => 'mp3'][$mime]
            ?? throw new RuntimeException("Typ $mime von $name");
        $prepared = need(call($user, 'prepare_asset_upload', [
            'draft_id' => $draft, 'role' => $role, 'mime' => $mime, 'bytes' => strlen($bytes), 'sha256' => hash('sha256', $bytes),
        ]), "prepare $name");
        $assetId = bin2hex(random_bytes(16)) . '.' . $ext;
        $args = [
            'draft_id' => $draft,
            'upload_id' => $prepared['upload_id'],
            'metadata' => [
                'asset_id' => $assetId, 'roles' => [$role], 'tags' => ['m3-beispiel'],
                'origin' => $origin, 'license' => 'own',
            ],
            'idempotency_key' => 'media-' . $draft . '-' . $name,
        ];
        if (strlen($bytes) <= 262144) {
            $args['content_base64'] = base64_encode($bytes);
        } else {
            // Entspricht dem PUT auf die Upload-Adresse: Bytes in die Quarantäne, Status „received“.
            $quarantine = REPO . '/backend/storage/quarantine/';
            @mkdir($quarantine, 0700, true);
            file_put_contents($quarantine . $prepared['upload_id'], $bytes);
            Connection::pdo()->prepare("UPDATE asset_uploads SET status = 'received' WHERE upload_id = ?")->execute([$prepared['upload_id']]);
        }
        $done = need(call($user, 'finalize_asset_upload', $args), "finalize $name");
        $ids[$name] = $done['asset_id'] ?? $assetId;
    }
    return $ids;
}

/** Ersetzt Zeichenketten, die genau einem Schlüssel entsprechen, rekursiv. */
function substitute(mixed $value, array $map): mixed
{
    if (is_string($value)) {
        return $map[$value] ?? $value;
    }
    if (is_array($value)) {
        $out = [];
        foreach ($value as $key => $item) {
            $out[$key] = substitute($item, $map);
        }
        return $out;
    }
    return $value;
}
