<?php

declare(strict_types=1);

namespace App\OAuth;

use App\Auth\McpAuth;
use App\Authoring\Assets;
use App\Authoring\AssetUploads;
use App\Authoring\DraftError;
use App\Database\Connection;
use App\Documents\ConceptFiles;
use App\Http\JsonResponse;
use App\Mcp\McpController;
use App\Mcp\ToolResult;
use DomainException;
use FastRoute\RouteCollector;
use Throwable;

final class AuthorEndpoint
{
    public static function register(RouteCollector $routes): void
    {
        if (empty($_ENV['MCP_ISSUER'])) {
            return;
        }
        $routes->addRoute('GET', '/.well-known/oauth-authorization-server', [self::class, 'server']);
        $routes->addRoute('GET', '/.well-known/oauth-protected-resource[/mcp]', [self::class, 'resource']);
        $routes->addRoute('POST', '/oauth/register', [self::class, 'register']);
        $routes->addRoute('GET', '/oauth/authorize', [self::class, 'begin']);
        $routes->addRoute('POST', '/oauth/authorize', [self::class, 'decide']);
        $routes->addRoute('POST', '/oauth/token', [self::class, 'exchange']);
        $routes->addRoute('POST', '/oauth/revoke', [self::class, 'revoke']);
        $routes->addRoute('POST', '/mcp', [self::class, 'mcp']);
        $routes->addRoute('PUT', '/upload/{key:[a-f0-9]{64}}', [self::class, 'upload']);
        $routes->addRoute('PUT', '/upload/concept/{key:[a-f0-9]{64}}', [self::class, 'conceptUpload']);
        $routes->addRoute('GET', '/concept-files/{token:[A-Za-z0-9_.-]+}', [self::class, 'conceptFile']);
        $routes->addRoute('GET', '/asset-previews/{token:[A-Za-z0-9_.-]+}', [self::class, 'assetPreview']);
    }

    public static function handle(string $action, array $params): never
    {
        header('Cache-Control: no-store');
        header('Referrer-Policy: no-referrer');
        header('X-Content-Type-Options: nosniff');
        $issuer = rtrim($_ENV['MCP_ISSUER'], '/');
        $config = ['base_url' => $issuer];
        if (!preg_match('~^(?:https://[a-zA-Z0-9.-]+|http://(?:localhost|127\.0\.0\.1))(?::[0-9]+)?$~D', $issuer)
            || $issuer !== parse_url($issuer, PHP_URL_SCHEME) . '://' . ($_SERVER['HTTP_HOST'] ?? '')
            || (isset($_SERVER['HTTP_ORIGIN']) && $_SERVER['HTTP_ORIGIN'] !== $issuer)) {
            JsonResponse::send(403, ToolResult::denied());
        }
        try {
            if ($action === 'server' || $action === 'resource') {
                JsonResponse::send(200, $action === 'server' ? Discovery::authorizationServer($config) : Discovery::protectedResource($config));
            }
            $pdo = Connection::pdo();
            if ($action === 'mcp') {
                McpController::handle(new McpAuth($pdo), $config);
            }
            if ($action === 'conceptFile') {
                try {
                    [$file, $bytes] = ConceptFiles::open($params['token']);
                } catch (DomainException) {
                    JsonResponse::error(404, 'Nicht gefunden');
                }
                ConceptFiles::send($file, $bytes);
            }
            if ($action === 'assetPreview') {
                try {
                    Assets::open($params['token']);
                } catch (DomainException) {
                    JsonResponse::error(404, 'Nicht gefunden');
                }
            }
            if ($action === 'upload' || $action === 'conceptUpload') {
                $isConcept = $action === 'conceptUpload';
                $auth = new McpAuth($pdo);
                $upload = $isConcept ? $auth->consumeConceptUpload($params['key']) : $auth->consumeUpload($params['key']);
                if (!$upload) {
                    JsonResponse::send(401, ToolResult::denied());
                }
                try {
                    if ($isConcept) {
                        $stored = (new ConceptFiles($upload['owner_id']))->receive($upload);
                        JsonResponse::send(200, ['ok' => true, 'concept_id' => $upload['document_id']] + $stored);
                    }
                    AssetUploads::receive($upload);
                } catch (DomainException $error) {
                    JsonResponse::send(
                        $error->getMessage() === 'ASSET_LIMIT_EXCEEDED' ? 413 : 400,
                        ToolResult::error(
                            $error->getMessage(),
                            'Upload abgelehnt.',
                            'Upload erneut vorbereiten.',
                            $error instanceof DraftError ? $error->path : '',
                        ),
                    );
                }
                JsonResponse::send(200, ['ok' => true, 'upload_id' => $upload['upload_id']]);
            }
            if ($action === 'register') {
                $body = json_decode(file_get_contents('php://input', false, null, 0, 16385), true, 8);
                if (!is_array($body)) {
                    throw new OAuthError('invalid_client_metadata', 'JSON-Objekt erforderlich.');
                }
                JsonResponse::send(201, (new ClientRegistry($pdo))->register($body));
            }
            $form = $action === 'begin' ? $_GET : $_POST;
            if (array_filter($form, 'is_array')) {
                throw new OAuthError('invalid_request', 'Textparameter erforderlich.');
            }
            if (isset($form['resource']) && $form['resource'] !== Discovery::resource($config)) {
                throw new OAuthError('invalid_target', 'Falsche MCP-Ressource.');
            }
            $response = match ($action) {
                'begin' => (new Consent($pdo, $issuer))->begin($form),
                'decide' => (new Consent($pdo, $issuer))->decide($form),
                'exchange' => (new GrantService($pdo))->exchange($form),
                'revoke' => (new GrantService($pdo))->revoke($form),
            };
            JsonResponse::send(200, $response);
        } catch (OAuthError $error) {
            JsonResponse::send($error->status, ['error' => $error->error, 'error_description' => $error->description]);
        } catch (Throwable $failure) {
            if (isset($pdo) && $pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('MCP ' . $action . ': ' . $failure::class . ' Zeile ' . $failure->getLine());
            JsonResponse::send(500, ToolResult::error('INTERNAL_ERROR', 'Verarbeitung fehlgeschlagen.', 'Serverkonfiguration prüfen.'));
        }
    }
}
