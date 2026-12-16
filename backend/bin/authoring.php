<?php

declare(strict_types=1);

use App\Auth\Scopes;
use App\Authoring\Access;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\LocalPreview;
use Dotenv\Dotenv;

if (PHP_SAPI !== 'cli') {
    exit(1);
}
require __DIR__ . '/../vendor/autoload.php';
Dotenv::createImmutable(dirname(__DIR__))->safeLoad();

try {
    $account = $argv[2] ?? '';
    if (!Scopes::local() || !in_array($account, ['a', 'b'], true)) {
        throw new DomainException('invalid_target');
    }
    $password = getenv('QUESTORIA_LOCAL_' . strtoupper($account)) ?: throw new DomainException('missing_login');
    $access = Access::cli("m1-$account@example.invalid", $password);
    $preview = new LocalPreview($access);
    $revision = $argc === 6 && ctype_digit($argv[4]) && strlen($argv[4]) <= 10;
    $result = match (true) {
        $revision && $argv[1] === 'validate' => (new DraftValidator($access))->validate($argv[3], (int) $argv[4], $argv[5]),
        $revision && $argv[1] === 'export' => $preview->export($argv[3], (int) $argv[4], $argv[5]),
        $argc === 5 && in_array($argv[1], ['preview-import', 'preview-reset'], true)
            => $preview->activate($argv[3], $argv[4] === 'none' ? null : $argv[4], $argv[1] === 'preview-reset'),
        default => throw new DomainException('invalid_arguments'),
    };
    echo json_encode($result, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES) . PHP_EOL;
    exit(empty($result['blockers']) ? 0 : 1);
} catch (DraftError $error) {
    fwrite(STDERR, $error->getMessage() . ' ' . $error->path . PHP_EOL);
} catch (Throwable) {
    fwrite(STDERR, "Lokales Ziel, Anmeldung, Rechte und Parameter prüfen.\n");
}
exit(1);
