<?php

declare(strict_types=1);

namespace App\OAuth;

use App\Auth\Scopes;

/**
 * Discovery-Dokumente (RFC 9728, RFC 8414) und der `WWW-Authenticate`-Hinweis des MCP-Endpunkts; reine Funktionen ohne Datenbank.
 */
final class Discovery
{
    private const RESOURCE_PATH = '/mcp';
    private const METADATA_PATH = '/.well-known/oauth-protected-resource/mcp';

    /**
     * @param array<string, mixed> $config
     * @return array<string, mixed>
     */
    public static function protectedResource(array $config): array
    {
        return [
            'resource' => self::resource($config),
            'authorization_servers' => [self::issuer($config)],
            'scopes_supported' => Scopes::available(),
            'bearer_methods_supported' => ['header'],
            'resource_name' => 'Questoria',
        ];
    }

    /**
     * @param array<string, mixed> $config
     * @return array<string, mixed>
     */
    public static function authorizationServer(array $config): array
    {
        $issuer = self::issuer($config);

        return [
            'issuer' => $issuer,
            'authorization_endpoint' => $issuer . '/oauth/authorize',
            'token_endpoint' => $issuer . '/oauth/token',
            'revocation_endpoint' => $issuer . '/oauth/revoke',
            'response_types_supported' => ['code'],
            'grant_types_supported' => ['authorization_code', 'refresh_token'],
            'code_challenge_methods_supported' => ['S256'],
            'token_endpoint_auth_methods_supported' => ['none'],
            'revocation_endpoint_auth_methods_supported' => ['none'],
            'scopes_supported' => [...Scopes::available(), 'offline_access'],
            'registration_endpoint' => $issuer . '/oauth/register',
            'authorization_response_iss_parameter_supported' => true,
        ];
    }

    /**
     * Wert des `WWW-Authenticate`-Kopfs bei 401; `error` nur, wenn ein Token vorlag.
     *
     * @param array<string, mixed> $config
     */
    public static function challengeHeader(array $config, ?string $error): string
    {
        $parameters = [];
        if ($error !== null) {
            $parameters[] = sprintf('error="%s"', $error);
        }
        $parameters[] = sprintf('resource_metadata="%s"', self::base($config) . self::METADATA_PATH);
        $parameters[] = sprintf('scope="%s"', implode(' ', Scopes::available()));

        return 'Bearer ' . implode(', ', $parameters);
    }

    public static function base(array $config): string
    {
        return rtrim((string) ($config['base_url'] ?? ''), '/');
    }

    /** Aussteller der Tokens: Domain plus `base_path`. */
    public static function issuer(array $config): string
    {
        return self::base($config) . (string) ($config['base_path'] ?? '');
    }

    /** Adresse des MCP-Endpunkts; Tokens gelten nur für sie (`resource`, RFC 8707). */
    public static function resource(array $config): string
    {
        return self::base($config) . self::RESOURCE_PATH;
    }
}
