<?php

declare(strict_types=1);

use App\Authoring\Access;
use App\Exceptions\ApiException;
use App\Http\JsonResponse;
use App\Http\SessionCookie;
use App\Services\ContentFileService;
use Dotenv\Dotenv;

header('Cache-Control: private, no-store');
require __DIR__ . '/../vendor/autoload.php';

ini_set('display_errors', '0');
error_reporting(E_ALL & ~E_DEPRECATED);

Dotenv::createImmutable(__DIR__ . '/..')->safeLoad();

set_exception_handler(static function (Throwable $failure): never {
    if ($failure instanceof ApiException) {
        JsonResponse::error($failure->statusCode(), $failure->getMessage());
    }

    JsonResponse::error(500, 'Internal Server Error');
});

$sessionToken = SessionCookie::read();

if ($sessionToken === null) {
    JsonResponse::error(403, 'Kein Zugriff');
}

if (!in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD'], true)) {
    JsonResponse::error(405, 'Methode nicht erlaubt');
}

$access = Access::session($sessionToken);
$path = rawurldecode(explode('?', $_SERVER['REQUEST_URI'] ?? '', 2)[0]);
(new ContentFileService())->serve($access, $path);
