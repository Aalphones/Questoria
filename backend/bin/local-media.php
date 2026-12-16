<?php

declare(strict_types=1);

use App\Authoring\Access;
use App\Authoring\Assets;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use Dotenv\Dotenv;

if (PHP_SAPI !== 'cli') {
    exit(1);
}
require __DIR__ . '/../vendor/autoload.php';
Dotenv::createImmutable(dirname(__DIR__))->safeLoad();

try {
    $account = $argv[2] ?? '';
    if (($_ENV['APP_ENV'] ?? '') !== 'local' || ($_ENV['DB_HOST'] ?? '') !== '127.0.0.1'
        || ($_ENV['DB_NAME'] ?? '') !== 'questoria_m1_local' || ($_ENV['DB_USER'] ?? '') !== 'questoria_m1_local'
        || ($_ENV['DB_PORT'] ?? '3306') !== '3306' || !in_array($account, ['a', 'b'], true)) {
        throw new DomainException('invalid_target');
    }
    $password = getenv('QUESTORIA_LOCAL_' . strtoupper($account)) ?: throw new DomainException('missing_login');
    $access = Access::cli("m1-$account@example.invalid", $password);
    $result = match (true) {
        $argc === 4 && $argv[1] === 'fixtures' => (new Assets($access))->fixtures($argv[3]),
        $argc === 6 && $argv[1] === 'validate' && ctype_digit($argv[4])
            => (new DraftValidator($access))->validate($argv[3], (int) $argv[4], $argv[5]),
        default => throw new DomainException('invalid_arguments'),
    };
    echo json_encode($result, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . PHP_EOL;
    exit(empty($result['blockers']) ? 0 : 1);
} catch (DraftError $error) {
    fwrite(STDERR, $error->getMessage() . ' ' . $error->path . PHP_EOL);
} catch (Throwable) {
    fwrite(STDERR, "Lokales Ziel, Anmeldung, Rechte und Parameter prüfen.\n");
}
exit(1);
