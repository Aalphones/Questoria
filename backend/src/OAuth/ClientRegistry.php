<?php

declare(strict_types=1);

namespace App\OAuth;

use PDO;
use Respect\Validation\Validator;

final readonly class ClientRegistry
{
    public function __construct(private PDO $pdo)
    {
    }

    public function register(array $input): array
    {
        $uris = $input['redirect_uris'] ?? [];
        $name = $input['client_name'] ?? 'MCP-Client';
        if (!is_array($uris) || !array_is_list($uris) || !$uris || count($uris) > 10
            || !Validator::stringType()->length(1, 120)->validate($name)
            || ($input['token_endpoint_auth_method'] ?? 'none') !== 'none') {
            throw new OAuthError('invalid_client_metadata', 'Öffentlicher Client mit Rücksprungadresse erforderlich.');
        }
        foreach ($uris as $uri) {
            if (!is_string($uri) || strlen($uri) > 500 || !filter_var($uri, FILTER_VALIDATE_URL)
                || !preg_match('~^http://(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:/[^#\\\\]*)?$~D', $uri)
                    && !(str_starts_with($uri, 'https://') && in_array($uri, explode(',', $_ENV['MCP_HTTPS_REDIRECTS'] ?? ''), true))) {
                self::logRejected($uri);
                throw new OAuthError('invalid_redirect_uri', 'Rücksprungadresse nicht zugelassen.');
            }
            if (!in_array(parse_url($uri, PHP_URL_SCHEME), ['http', 'https'], true)
                || str_contains($uri, '#') || parse_url($uri, PHP_URL_USER) !== null) {
                self::logRejected($uri);
                throw new OAuthError('invalid_redirect_uri', 'Ungültige Rücksprungadresse.');
            }
        }
        $id = bin2hex(random_bytes(16));
        $this->pdo->prepare('INSERT INTO oauth_clients (client_id, name, redirect_uris) VALUES (?, ?, ?)')
            ->execute([$id, $name, json_encode($uris, JSON_THROW_ON_ERROR)]);

        return ['client_id' => $id, 'client_name' => $name, 'redirect_uris' => $uris,
            'token_endpoint_auth_method' => 'none', 'grant_types' => ['authorization_code', 'refresh_token'],
            'response_types' => ['code']];
    }

    private static function logRejected(mixed $uri): void
    {
        $parts = is_string($uri) ? parse_url($uri) : false;
        $host = $parts['host'] ?? '';
        $origin = isset($parts['scheme']) && preg_match('/^[a-z0-9.\[\]:-]+$/iD', $host)
            ? $parts['scheme'] . '://' . $host : 'unbekannt';
        error_log('OAuth: Rücksprung abgelehnt für ' . $origin);
    }

    public function validate(string $id, string $redirect): string
    {
        $query = $this->pdo->prepare('SELECT * FROM oauth_clients WHERE client_id = ?');
        $query->execute([$id]);
        $client = $query->fetch();
        if (!$client || $client['client_id'] !== $id || !in_array($redirect, json_decode($client['redirect_uris'], true), true)) {
            throw new OAuthError('invalid_request', 'Client und Rücksprungadresse passen nicht zusammen.');
        }

        return $client['name'];
    }
}
