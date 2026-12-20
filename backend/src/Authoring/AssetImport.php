<?php

declare(strict_types=1);

namespace App\Authoring;

final class AssetImport
{
    public static function hosts(): array
    {
        return array_values(array_filter(array_map('trim', explode(',', strtolower($_ENV['ASSET_IMPORT_HOSTS'] ?? '')))));
    }

    private static function address(string $host): string
    {
        $records = @dns_get_record($host . '.', DNS_A | DNS_AAAA);
        $addresses = [];
        foreach ($records ?: [] as $record) {
            $ip = $record['ip'] ?? $record['ipv6'] ?? null;
            if ($ip === null) {
                continue;
            }
            if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE | FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)
                || (str_contains($ip, ':') && !preg_match('/^[23][a-f0-9]{3}:/i', $ip))) {
                throw new DraftError('unsafe_address', '/source_url');
            }
            $addresses[] = str_contains($ip, ':') ? "[$ip]" : $ip;
        }
        return $addresses[0] ?? throw new DraftError('dns_failed', '/source_url');
    }

    public static function download(string $url, int $max): string
    {
        $deadline = microtime(true) + 20;
        $origin = null;
        for ($hop = 0; $hop <= 3; ++$hop) {
            // Der gemeinsame URL-Teil hat genau eine Interpretation für PHP und cURL.
            if (!preg_match('~^https://([a-z0-9.-]+\.[a-z][a-z0-9-]*)(?::443)?(?:[/?][^\x00-\x20\\\\#]*)?$~iD', $url, $parts)) {
                throw new DraftError('invalid_url', '/source_url');
            }
            $host = strtolower($parts[1]);
            $origin ??= $host;
            if ($origin !== $host || !in_array($host, self::hosts(), true)
                || !filter_var($host, FILTER_VALIDATE_DOMAIN, FILTER_FLAG_HOSTNAME)) {
                throw new DraftError('host_denied', '/source_url');
            }
            $address = self::address($host);
            $remaining = (int) (($deadline - microtime(true)) * 1000);
            if ($remaining <= 0) {
                throw new DraftError('import_timeout', '/source_url');
            }
            $data = '';
            $overflow = false;
            $curl = curl_init($url);
            $options = [
                CURLOPT_PROXY => '',
                // Bildhosts wie Wikimedia antworten ohne Kennung mit 403.
                CURLOPT_USERAGENT => 'Questoria-AssetImport/1.0 (+' . rtrim($_ENV['PUBLIC_BASE_URL'] ?? 'https://questoria.info', '/') . ')',
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_RESOLVE => ["$host:443:$address"],
                CURLOPT_TIMEOUT_MS => $remaining,
                CURLOPT_WRITEFUNCTION => static function ($handle, string $part) use (&$data, &$overflow, $max): int {
                    if (strlen($data) + strlen($part) > $max) {
                        $overflow = true;
                        return 0;
                    }
                    $data .= $part;
                    return strlen($part);
                },
            ];
            if (!curl_setopt_array($curl, $options) || !curl_exec($curl)) {
                throw new DraftError($overflow ? 'ASSET_LIMIT_EXCEEDED' : 'import_failed', '/source_url');
            }
            $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
            if ($status === 200) {
                return $data;
            }
            if (!in_array($status, [301, 302, 303, 307, 308], true)) {
                break;
            }
            $url = (string) curl_getinfo($curl, CURLINFO_REDIRECT_URL);
        }
        throw new DraftError('import_failed', '/source_url');
    }
}
