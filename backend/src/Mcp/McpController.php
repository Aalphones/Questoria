<?php

declare(strict_types=1);

namespace App\Mcp;

use App\Auth\Audit;
use App\Auth\McpAuth;
use App\Http\JsonResponse;
use App\OAuth\Discovery;
use JsonException;

final class McpController
{
    private const INFO = ['name' => 'questoria', 'version' => '2.0.0-m1'];

    public static function handle(McpAuth $auth, array $config): never
    {
        $grant = $auth->authenticate();
        if (!$grant) {
            header('WWW-Authenticate: ' . Discovery::challengeHeader($config, null));
            JsonResponse::send(401, ToolResult::denied());
        }
        if (isset($grant['retry_after'])) {
            header('Retry-After: ' . $grant['retry_after']);
            JsonResponse::send(429, ToolResult::error('RATE_LIMITED', 'Zu viele Anfragen.', 'Wartezeit beachten.') + [
                'retry_after' => $grant['retry_after'],
            ]);
        }
        Audit::fromMcp();
        $registry = new Registry($grant);
        $id = null;
        try {
            $body = file_get_contents('php://input', false, null, 0, 524289);
            if (strlen($body) > 524288) {
                JsonResponse::send(413, ToolResult::error('ASSET_LIMIT_EXCEEDED', 'Anfrage zu groß.', 'PUT verwenden.'));
            }
            $message = json_decode($body, true, 32, JSON_THROW_ON_ERROR);
            $method = $message['method'] ?? null;
            $params = $message['params'] ?? [];
            if (($message['jsonrpc'] ?? '') !== '2.0' || !is_string($method) || !is_array($params)) {
                throw new ProtocolError(ProtocolError::INVALID_REQUEST, 'Ungültige Anfrage.');
            }
            if (!array_key_exists('id', $message)) {
                http_response_code(202);
                exit;
            }
            if (!is_string($message['id']) && !is_int($message['id'])) {
                throw new ProtocolError(ProtocolError::INVALID_REQUEST, 'Ungültige ID.');
            }
            $id = $message['id'];
            $era = Protocol::negotiate($message);
            $capabilities = ['tools' => (object) []];
            $result = match ($method) {
                'initialize' => [
                    'protocolVersion' => $era['version'], 'capabilities' => $capabilities, 'serverInfo' => self::INFO,
                    'instructions' => $registry->instructions(),
                ],
                'server/discover' => [
                    'supportedVersions' => Protocol::supported(), 'capabilities' => $capabilities,
                    'instructions' => $registry->instructions(),
                ],
                'ping' => (object) [],
                'tools/list' => ['tools' => $registry->visible()],
                'tools/call' => ToolResult::wrap($registry->call($params)),
                default => throw new ProtocolError(ProtocolError::METHOD_NOT_FOUND, 'Unbekannte Methode.', 200),
            };
            if ($era['modern'] && is_array($result)) {
                $result['resultType'] = 'complete';
                // Ohne Frist halten Clients eine alte Werkzeugliste; sie hängt an den Rechten, darum private.
                if ($method === 'tools/list' || $method === 'server/discover') {
                    $result['ttlMs'] = 300000;
                    $result['cacheScope'] = 'private';
                }
                $result['_meta'][Protocol::META_SERVER_INFO] = self::INFO;
            }
            JsonResponse::send(200, ['jsonrpc' => '2.0', 'id' => $id, 'result' => $result]);
        } catch (JsonException|ProtocolError $error) {
            JsonResponse::send($error->httpStatus ?? 400, ['jsonrpc' => '2.0', 'id' => $id,
                'error' => ['code' => $error->rpcCode ?? ProtocolError::PARSE_ERROR, 'message' => 'Ungültige MCP-Anfrage.']]);
        }
    }
}
