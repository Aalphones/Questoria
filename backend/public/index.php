<?php

declare(strict_types=1);

use App\Auth\Scopes;
use App\Authoring\Access;
use App\Controllers\AccountController;
use App\Controllers\AchievementController;
use App\Controllers\ArtworkController;
use App\Controllers\AuthController;
use App\Controllers\BackupController;
use App\Controllers\ConceptController;
use App\Controllers\ContentController;
use App\Controllers\DevelopmentController;
use App\Controllers\DraftPreviewController;
use App\Controllers\GuideController;
use App\Controllers\HealthController;
use App\Controllers\LearningController;
use App\Controllers\MigrateController;
use App\Controllers\MusicController;
use App\Controllers\ProfileController;
use App\Controllers\ReportController;
use App\Controllers\SavegameController;
use App\Controllers\SetupController;
use App\Controllers\StatisticsController;
use App\Controllers\UserAdminController;
use App\Controllers\WorldGuideController;
use App\Database\Connection;
use App\Exceptions\ApiException;
use App\Http\JsonResponse;
use App\Http\SessionCookie;
use App\Middleware\CorsMiddleware;
use App\Migrations\AutoMigrator;
use App\OAuth\AuthorEndpoint;
use App\Services\AuthService;
use Dotenv\Dotenv;
use FastRoute\Dispatcher;
use FastRoute\RouteCollector;
use Monolog\Handler\StreamHandler;
use Monolog\Level;
use Monolog\Logger;

require __DIR__ . '/../vendor/autoload.php';

ini_set('display_errors', '0');
error_reporting(E_ALL & ~E_DEPRECATED);

// safeLoad statt load: ein fehlendes .env darf keine Ausnahme werfen, sonst
// antwortet ein frisch hochgeladener Server mit einer weissen Seite statt mit
// einer Auskunft, die genau dieses Problem benennt.
Dotenv::createImmutable(__DIR__ . '/..')->safeLoad();

$logger = new Logger('questoria');
$logger->pushHandler(new StreamHandler(__DIR__ . '/../logs/app.log', Level::Warning));

$failWithServerError = static function (Throwable $failure) use ($logger): never {
    try {
        $logger->error($failure->getMessage(), [
            'type' => $failure::class,
            'file' => $failure->getFile(),
            'line' => $failure->getLine(),
        ]);
    } catch (Throwable) {
        // Ein nicht beschreibbarer Log-Ordner darf die Antwort nicht ebenfalls
        // zum Absturz bringen — die Anfrage bekommt trotzdem ihre 500.
    }

    JsonResponse::error(500, 'Internal Server Error');
};

set_exception_handler(static function (Throwable $failure) use ($failWithServerError): never {
    if ($failure instanceof ApiException) {
        JsonResponse::error($failure->statusCode(), $failure->getMessage());
    }

    $failWithServerError($failure);
});

// Nur Meldungen eskalieren, die error_reporting auch durchlaesst. Ohne diese
// Bedingung wuerde auf PHP 8.5 jede Veralterungswarnung aus einer Bibliothek zu
// einer 500 — der Server laeuft eine Version ueber dem, was der Code verlangt.
set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
    if ((error_reporting() & $severity) === 0) {
        return false;
    }

    throw new ErrorException($message, 0, $severity, $file, $line);
});

$requestMethod = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

$corsMiddleware = new CorsMiddleware($_ENV['CORS_ORIGINS'] ?? '');
$corsMiddleware->handle($requestMethod, $_SERVER['HTTP_ORIGIN'] ?? null);

// Alles unter /api/ verlangt eine gueltige Sitzung — bis auf diese fuenf. Die
// Liste steht bewusst an einer einzigen Stelle: verstreute Ausnahmen im Code
// sind der Weg, auf dem ein Endpunkt still ungeschuetzt bleibt.
//
// /api/setup/user steht hier, weil es den ERSTEN Account anlegt — es kann keine
// Sitzung voraussetzen, sonst gaebe es nie eine. Geschuetzt ist es stattdessen
// ueber ein eigenes Token im Kopf; ohne das antwortet es 404 (SetupController).
const OPEN_ROUTES = [
    'POST /api/auth/login',
    'GET /api/backup/db',
    'GET /api/health',
    'POST /api/migrate',
    'POST /api/setup/user',
];

$dispatcher = FastRoute\simpleDispatcher(static function (RouteCollector $routes): void {
    AuthorEndpoint::register($routes);
    $routes->addRoute('GET', '/api/backup/db', [BackupController::class, 'database']);
    $routes->addRoute('GET', '/api/health', [HealthController::class, 'handle']);
    $routes->addRoute('POST', '/api/migrate', [MigrateController::class, 'handle']);
    $routes->addRoute('POST', '/api/setup/user', [SetupController::class, 'createUser']);
    $routes->addRoute('POST', '/api/auth/login', [AuthController::class, 'login']);
    $routes->addRoute('POST', '/api/auth/logout', [AuthController::class, 'logout']);
    $routes->addRoute('GET', '/api/auth/me', [AuthController::class, 'me']);
    $routes->addRoute('PATCH', '/api/account', [AccountController::class, 'update']);
    $routes->addRoute('PUT', '/api/account/password', [AccountController::class, 'password']);
    $routes->addRoute('GET', '/api/admin/users', [UserAdminController::class, 'index']);
    $routes->addRoute('POST', '/api/admin/users', [UserAdminController::class, 'create']);
    $routes->addRoute('PATCH', '/api/admin/users/{id:[0-9]+}', [UserAdminController::class, 'update']);
    $routes->addRoute('PUT', '/api/admin/users/{id:[0-9]+}/password', [UserAdminController::class, 'password']);
    $routes->addRoute('DELETE', '/api/admin/users/{id:[0-9]+}', [UserAdminController::class, 'delete']);
    $routes->addRoute('GET', '/api/admin/profiles/{profileId}/learning-state', [LearningController::class, 'adminState']);
    $routes->addRoute(
        'PUT',
        '/api/admin/profiles/{profileId}/learning-rules/{objectiveId}',
        [LearningController::class, 'adminRule'],
    );
    $routes->addRoute('PUT', '/api/admin/profiles/{profileId}/learning-game-rule', [LearningController::class, 'adminGameRule']);
    $routes->addRoute('GET', '/api/account/apps', [AccountController::class, 'apps']);
    $routes->addRoute('PATCH', '/api/account/apps/{family}', [AccountController::class, 'permission']);
    $routes->addRoute('DELETE', '/api/account/apps/{family}', [AccountController::class, 'disconnect']);
    $routes->addRoute('GET', '/api/concepts', [ConceptController::class, 'index']);
    $routes->addRoute('POST', '/api/concepts', [ConceptController::class, 'create']);
    $routes->addRoute('GET', '/api/concepts/{id}', [ConceptController::class, 'show']);
    $routes->addRoute('PUT', '/api/concepts/{id}', [ConceptController::class, 'update']);
    $routes->addRoute('DELETE', '/api/concepts/{id}', [ConceptController::class, 'delete']);
    $routes->addRoute('GET', '/api/concepts/{id}/versions/{version:[0-9]{1,9}}', [ConceptController::class, 'version']);
    $routes->addRoute('PUT', '/api/concepts/{id}/files', [ConceptController::class, 'addFile']);
    $routes->addRoute('GET', '/api/concepts/{id}/files/{fileId}', [ConceptController::class, 'file']);
    $routes->addRoute('DELETE', '/api/concepts/{id}/files/{fileId}', [ConceptController::class, 'deleteFile']);
    $routes->addRoute('GET', '/api/guides', [GuideController::class, 'index']);
    $routes->addRoute('GET', '/api/authoring/world-guides', [WorldGuideController::class, 'index']);
    $routes->addRoute('GET', '/api/authoring/world-guides/{world}', [WorldGuideController::class, 'show']);
    $routes->addRoute('GET', '/api/authoring/world-guides/{world}/versions/{revision:[0-9]{1,9}}', [WorldGuideController::class, 'version']);
    $routes->addRoute('PUT', '/api/authoring/world-guides/{world}', [WorldGuideController::class, 'save']);
    $routes->addRoute('GET', '/api/guides/{slug}', [GuideController::class, 'show']);
    $routes->addRoute('PUT', '/api/admin/guides/{slug}', [GuideController::class, 'save']);
    $routes->addRoute('DELETE', '/api/admin/guides/{slug}', [GuideController::class, 'archive']);
    $routes->addRoute('GET', '/api/admin/guide-proposals', [GuideController::class, 'proposals']);
    $routes->addRoute('POST', '/api/admin/guide-proposals/{id}/decision', [GuideController::class, 'decide']);
    $routes->addRoute('GET', '/api/development/waiting', [DevelopmentController::class, 'waiting']);
    $routes->addRoute('GET', '/api/development/proposals', [DevelopmentController::class, 'proposals']);
    $routes->addRoute('GET', '/api/development/proposals/{id}', [DevelopmentController::class, 'proposal']);
    $routes->addRoute('POST', '/api/development/proposals/{id}/decision', [DevelopmentController::class, 'decideProposal']);
    $routes->addRoute('GET', '/api/development/jobs', [DevelopmentController::class, 'jobs']);
    $routes->addRoute('GET', '/api/development/workers', [DevelopmentController::class, 'workerStatus']);
    $routes->addRoute('POST', '/api/development/jobs', [DevelopmentController::class, 'createJob']);
    $routes->addRoute('GET', '/api/development/jobs/{id}', [DevelopmentController::class, 'job']);
    $routes->addRoute('GET', '/api/development/jobs/{id}/phoneme', [DevelopmentController::class, 'phonemePreview']);
    $routes->addRoute('POST', '/api/development/jobs/{id}/decision', [DevelopmentController::class, 'decideJob']);
    $routes->addRoute('GET', '/api/development/media-duplicates', [DevelopmentController::class, 'inspectMediaDuplicate']);
    $routes->addRoute('POST', '/api/development/media-duplicates', [DevelopmentController::class, 'removeMediaDuplicate']);
    $routes->addRoute('GET', '/api/profiles', [ProfileController::class, 'index']);
    $routes->addRoute('PATCH', '/api/profiles/{profileId}', [ProfileController::class, 'update']);
    $routes->addRoute('PUT', '/api/profiles/{profileId}/avatar', [ProfileController::class, 'avatar']);
    $routes->addRoute(
        'GET',
        '/api/profiles/{profileId}/savegames',
        [SavegameController::class, 'index'],
    );
    $routes->addRoute('GET', '/api/profiles/{profileId}/savegames/{themeId}', [SavegameController::class, 'show']);
    $routes->addRoute('GET', '/api/profiles/{profileId}/artworks', [ArtworkController::class, 'index']);
    $routes->addRoute('POST', '/api/profiles/{profileId}/artworks', [ArtworkController::class, 'create']);
    $routes->addRoute('GET', '/api/profiles/{profileId}/artworks/{id}/image', [ArtworkController::class, 'image']);
    $routes->addRoute('DELETE', '/api/profiles/{profileId}/artworks/{id}', [ArtworkController::class, 'delete']);
    $routes->addRoute('GET', '/api/profiles/{profileId}/music', [MusicController::class, 'index']);
    $routes->addRoute('POST', '/api/profiles/{profileId}/music', [MusicController::class, 'create']);
    $routes->addRoute('GET', '/api/profiles/{profileId}/music/{id}/audio', [MusicController::class, 'audio']);
    $routes->addRoute('DELETE', '/api/profiles/{profileId}/music/{id}', [MusicController::class, 'delete']);
    $routes->addRoute(
        'PUT',
        '/api/profiles/{profileId}/savegames/{themeId}',
        [SavegameController::class, 'upsert'],
    );
    $routes->addRoute(
        'GET',
        '/api/profiles/{profileId}/achievements',
        [AchievementController::class, 'index'],
    );
    $routes->addRoute(
        'POST',
        '/api/profiles/{profileId}/achievements',
        [AchievementController::class, 'unlock'],
    );
    $routes->addRoute(
        'GET',
        '/api/profiles/{profileId}/statistics',
        [StatisticsController::class, 'index'],
    );
    $routes->addRoute(
        'POST',
        '/api/profiles/{profileId}/statistics/{themeId}',
        [StatisticsController::class, 'addDeltas'],
    );
    $routes->addRoute(
        'POST',
        '/api/profiles/{profileId}/learning-results',
        [LearningController::class, 'store'],
    );
    $routes->addRoute('GET', '/api/profiles/{profileId}/learning-state', [LearningController::class, 'state']);
    $routes->addRoute('GET', '/api/profiles/{profileId}/task-sets', [LearningController::class, 'activeSets']);
    $routes->addRoute('GET', '/api/profiles/{profileId}/task-sets/{setId}', [LearningController::class, 'taskSet']);
    $routes->addRoute('GET', '/api/draft-preview/{token}', [DraftPreviewController::class, 'info']);
    $routes->addRoute('GET', '/api/draft-preview/{token}/themes/{themeId}', [DraftPreviewController::class, 'world']);
    $routes->addRoute(
        'GET',
        '/api/draft-preview/{token}/themes/{themeId}/manifest',
        [DraftPreviewController::class, 'manifest'],
    );
    $routes->addRoute(
        'GET',
        '/api/draft-preview/{token}/themes/{themeId}/episodes/{episodeId}',
        [DraftPreviewController::class, 'episode'],
    );
    $routes->addRoute(
        'GET',
        '/api/draft-preview/{token}/themes/{themeId}/events/{eventId}',
        [DraftPreviewController::class, 'event'],
    );
    $routes->addRoute(
        'GET',
        '/api/draft-preview/{token}/themes/{themeId}/data-pools/{poolId}',
        [DraftPreviewController::class, 'dataPool'],
    );
    $routes->addRoute('GET', '/api/draft-preview/{token}/media/{assetId}', [DraftPreviewController::class, 'media']);
    $routes->addRoute('POST', '/api/draft-preview/{token}/report', [DraftPreviewController::class, 'report']);
    $routes->addRoute('GET', '/api/content/themes/{themeId}/manifest', [ContentController::class, 'manifest']);
    $routes->addRoute('POST', '/api/reports', [ReportController::class, 'create']);
    $routes->addRoute('GET', '/api/content/themes', [ContentController::class, 'themes']);
    $routes->addRoute('GET', '/api/content/themes/{themeId}', [ContentController::class, 'world']);
    $routes->addRoute(
        'GET',
        '/api/content/themes/{themeId}/episodes/{episodeId}',
        [ContentController::class, 'episode'],
    );
    $routes->addRoute(
        'GET',
        '/api/content/themes/{themeId}/events/{eventId}',
        [ContentController::class, 'event'],
    );
    $routes->addRoute(
        'GET',
        '/api/content/themes/{themeId}/data-pools/{poolId}',
        [ContentController::class, 'dataPool'],
    );
});

// Der angefragte Pfad wird bewusst nicht um ein Verzeichnis gekuerzt: Die Bruecke
// im ausgelieferten Bereich liegt unter /api/, und genau so heissen die Routen
// auch. Eine Kuerzung wuerde das Praefix wegschneiden, das hier gebraucht wird.
$requestPath = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');

$route = $dispatcher->dispatch($requestMethod, $requestPath);

if ($route[0] === Dispatcher::NOT_FOUND) {
    JsonResponse::error(404, 'Not Found');
}

if ($route[0] === Dispatcher::METHOD_NOT_ALLOWED) {
    header('Allow: ' . implode(', ', $route[1]));

    JsonResponse::error(405, 'Method Not Allowed');
}

// Prueft bei jedem echten (gematchten) Request, ob eine SQL-Datei unter
// Migrations/sql/ noch nicht angewendet wurde, und holt das nach — ohne
// Kommandozeile auf dem Server ist das der einzige Weg, ein frisch
// hochgeladenes Schema in Kraft zu setzen. AUTO_MIGRATE=false in .env ist der
// Not-Aus, falls das je Aerger macht. Ein Ausfall hier (DB down, Migration
// kaputt) darf den eigentlichen Request nicht mitreissen — geloggt, nicht
// geworfen.
if (($_ENV['AUTO_MIGRATE'] ?? 'true') !== 'false') {
    try {
        (new AutoMigrator(Connection::pdo(), $logger))->runIfPending();
    } catch (Throwable $failure) {
        $logger->error('Auto-Migrate-Bootstrap fehlgeschlagen', ['message' => $failure->getMessage()]);
    }
}

if ($route[1][0] === AuthorEndpoint::class) {
    AuthorEndpoint::handle($route[1][1], $route[2]);
}

// Der Sitzungs-Schutz sitzt zwischen Routen-Treffer und Controller-Aufruf: erst
// hier steht fest, welche Route gemeint war, und noch hat kein Controller-Code
// gelaufen. Der geprueft Angemeldete wandert als Konstruktor-Argument weiter —
// kein Controller liest selbst am Cookie.
$authenticatedUser = null;

if (!in_array($requestMethod . ' ' . $requestPath, OPEN_ROUTES, true)) {
    header('Cache-Control: private, no-store');
    $sessionToken = SessionCookie::read();

    if ($sessionToken === null) {
        JsonResponse::error(401, 'Nicht angemeldet');
    }

    if (in_array($route[1][0], [
        ContentController::class, DraftPreviewController::class, ReportController::class, SavegameController::class, ArtworkController::class, MusicController::class,
    ], true)) {
        $authenticatedUser = Access::session($sessionToken);
    } else {
        $authenticatedUser = (new AuthService())->userFromToken($sessionToken);
        if ($authenticatedUser['role'] === Scopes::PLAYER
            && in_array($route[1][0], [ConceptController::class, DevelopmentController::class, GuideController::class, WorldGuideController::class], true)) {
            JsonResponse::error(403, 'Dieses Konto darf nur spielen');
        }
    }
}

[$controllerClass, $controllerMethod] = $route[1];

// Controller ohne Konstruktor-Parameter (Health, Migrate) bekommen den
// Benutzer nicht aufgedraengt — sonst traegt jede Klasse ein Feld, das sie nie
// benutzt.
$controllerConstructor = (new ReflectionClass($controllerClass))->getConstructor();
$controller = $controllerConstructor === null || $controllerConstructor->getNumberOfParameters() === 0
    ? new $controllerClass()
    : new $controllerClass($authenticatedUser);

$payload = $controller->{$controllerMethod}(...array_values($route[2]));

JsonResponse::send(200, $payload);
