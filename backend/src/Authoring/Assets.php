<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Database\Connection;
use App\Exceptions\ApiException;
use App\Middleware\JwtAuthMiddleware;
use App\Services\ContentFileService;
use DomainException;
use finfo;
use RuntimeException;

final readonly class Assets
{
    public const ROOT = __DIR__ . '/../../storage/drafts';
    public const ADDRESS_SECONDS = 600;
    private const PREVIEW_EDGE = 768;
    private const TOKEN_PURPOSE = 'asset-preview';

    public function __construct(private Access $access)
    {
    }

    /**
     * Das eigene Archiv bleibt dem Owner vorbehalten. Mitspielende sehen den veröffentlichten Bestand und Weltmedien.
     */
    private function inventory(string $world, ?string $id = null, array $context = [], bool $forRequest = false, bool $releaseOnly = false): array
    {
        $params = [$world];
        $released = [];
        if (isset($context['draft_id'])) {
            $this->access->draft($world, $context['draft_id']);
            $scope = $this->access->draftAssets($world, $context['draft_id']);
            $owned = $scope === null ? 'owner_id = ? AND contribution_id IS NULL OR world_use = 1' : 'owner_id = ? AND contribution_id = ?';
            $params[] = $this->access->accountId;
            if ($scope !== null) {
                $params[] = $scope['contribution_id'];
                $released = $scope['release_assets'];
            }
        } else {
            $owned = '0';
            if (!$releaseOnly) {
                try {
                    if (isset($context['release_id'])) {
                        $this->access->sourceRelease($world, $context['release_id']);
                    } else {
                        $this->access->ownWorld($world);
                    }
                    $owned = 'owner_id = ? AND contribution_id IS NULL OR world_use = 1';
                    $params[] = $this->access->accountId;
                } catch (DomainException $error) {
                    if ($error->getMessage() !== 'not_found') {
                        throw $error;
                    }
                }
            }
            if ($owned === '0') {
                $release = $this->access->assetRelease($world, read: !$forRequest, release: $releaseOnly ? $context['release_id'] : null);
                if (isset($context['release_id']) && $context['release_id'] !== $release['release_id']) {
                    throw new DomainException('not_found');
                }
                $manifest = json_decode($release['manifest'], true, flags: JSON_THROW_ON_ERROR);
                $released = array_map('strval', array_keys($manifest['asset_hashes'] ?? []));
            }
        }
        if ($released) {
            $owned .= ' OR asset_id IN (' . implode(',', array_fill(0, count($released), '?')) . ')';
            array_push($params, ...$released);
        }
        $query = Connection::pdo()->prepare(
            "SELECT asset_id, roles, origin, license, metadata, status, LOWER(HEX(sha256)) AS sha256
             FROM world_assets WHERE world_id = ? AND ($owned OR shared = 1) AND status = 'ready'"
             . ($id === null ? '' : ' AND asset_id = ?') . ' ORDER BY asset_id',
        );
        if ($id !== null) {
            $params[] = $id;
        }
        $query->execute($params);
        $items = [];
        foreach ($query as $item) {
            foreach (['roles', 'metadata'] as $field) {
                $item[$field] = json_decode($item[$field], true, flags: JSON_THROW_ON_ERROR);
            }
            if (($item['metadata']['usage'] ?? null) === $world && trim($item['license']) !== ''
                && trim($item['origin']) !== '' && ($id === null || $id === $item['asset_id'])) {
                $items[] = $item;
            }
        }
        return $items;
    }

    /** Cross-world library visibility is limited to normal account ownership or
     * playable/community access, even if an operator has additional maintenance powers. */
    private function libraryWorlds(string $scope): array
    {
        $this->access->requireScope(\App\Auth\Scopes::READ);
        $query = Connection::pdo()->prepare("SELECT w.world_id FROM worlds w
          WHERE w.blocked=0 AND w.status IN ('reserved','active') AND
          (w.owner_id=? OR (?='accessible' AND w.status='active' AND w.active_release_id IS NOT NULL AND
            (w.visibility='community' OR EXISTS(SELECT 1 FROM world_grants g WHERE g.world_id=w.world_id AND g.user_id=? AND g.permission='play' AND g.status='active'))))
          ORDER BY w.world_id");
        $query->execute([$this->access->accountId,$scope,$this->access->accountId]);
        return $query->fetchAll(\PDO::FETCH_COLUMN);
    }

    public function search(?string $world, ?string $role = null, array $tags = [], string $query = '', ?string $cursor = null, ?string $scope = null, ?bool $needsKeywords = null): array
    {
        if (($world === null && !in_array($scope, ['own','accessible'], true)) || ($world !== null && $scope !== null)) {
            throw new DraftError('invalid_target', '/arguments', hint:'world_id oder scope own/accessible angeben.');
        }
        if ($role !== null) {
            AssetValidator::limit($role);
        }
        $terms = AssetKeywords::terms($query);
        $tags = AssetKeywords::tags($tags);
        $ranked = [];
        $worlds = $world !== null ? [$world] : $this->libraryWorlds($scope);
        foreach ($worlds as $source) {
            foreach ($this->inventory($source) as $item) {
                if ($role !== null && !in_array($role, $item['roles'], true)) {
                    continue;
                }
                $score = AssetKeywords::score($item, $terms, $tags);
                if ($score === null) {
                    continue;
                }
                $item['world_id'] = $source;
                $item['metadata_hash'] = AssetKeywords::revision($item['metadata']);
                $item['needs_keywords'] = $item['metadata']['needs_keywords'] ?? empty($item['metadata']['tags']);
                if ($needsKeywords !== null && $item['needs_keywords'] !== $needsKeywords) {
                    continue;
                }
                $ranked[] = ['score' => $score,'item' => $item];
            }
        }
        usort($ranked, static fn (array $a, array $b): int => ($b['score'] <=> $a['score'])
            ?: strcmp($a['item']['world_id'], $b['item']['world_id'])
            ?: strcmp($a['item']['asset_id'], $b['item']['asset_id']));
        return (new DraftReader($this->access))->page(
            array_column($ranked, 'item'),
            ['assets',$world,$scope,$role,$tags,$terms,$needsKeywords],
            $cursor
        );
    }

    /** Metadata only, never changes asset identity, image, roles, source, permissions or license. */
    public function updateKeywords(string $world, string $id, array $args): array
    {
        $this->access->requireScope('assets:write');
        $db = Connection::pdo();
        $db->beginTransaction();
        try {
            $query = $db->prepare("SELECT a.metadata FROM world_assets a JOIN worlds w ON w.world_id=a.world_id
                WHERE a.world_id=? AND a.asset_id=? AND a.owner_id=? AND a.status='ready'
                AND w.blocked=0 AND w.status IN ('reserved','active') FOR UPDATE");
            $query->execute([$world,$id,$this->access->accountId]);
            $raw = $query->fetchColumn();
            if ($raw === false) {
                throw new DomainException('not_found');
            }
            $meta = AssetKeywords::patch(json_decode($raw, true, flags:JSON_THROW_ON_ERROR), $args);
            $db->prepare("UPDATE world_assets SET metadata=? WHERE world_id=? AND asset_id=? AND owner_id=? AND status='ready'")
                ->execute([json_encode($meta, JSON_THROW_ON_ERROR),$world,$id,$this->access->accountId]);
            if ($this->access->actorId !== $this->access->accountId) {
                (new Audit($db))->record($this->access->actorId, 'asset.keywords', $id, $world);
            }
            $db->commit();
            return ['world_id' => $world,'asset_id' => $id,'metadata' => $meta,'metadata_hash' => AssetKeywords::revision($meta)];
        } finally {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
        }
    }

    public function get(string $world, array $context, string $id, bool $preview = false): array
    {
        $item = $this->inventory($world, $id, $context)[0] ?? throw new DomainException('not_found');
        $item['world_id'] = $world;
        $item['metadata_hash'] = AssetKeywords::revision($item['metadata']);
        $item['needs_keywords'] = $item['metadata']['needs_keywords'] ?? empty($item['metadata']['tags']);
        if ($preview) {
            $this->access->requireScope('preview:read');
            if (($_ENV['APP_ENV'] ?? '') !== 'local') {
                throw new DomainException('forbidden');
            }
            $item['preview'] = base64_encode(self::bytes($item));
        }
        return $item;
    }

    /** Visual check of a regular or explicitly granted version. The ticket revalidates the grant on every retrieval. */
    public function look(string $world, array $context, string $id): array
    {
        $this->access->requireScope('preview:read');
        $item = isset($context['library'])
            ? (new AssetVersions($this->access))->get($world, $id, $context['version_asset_id'] ?? null)
            : $this->get($world, $context, $id);
        $data = self::bytes($item);
        $item['url'] = rtrim($_ENV['MCP_ISSUER'], '/') . '/asset-previews/' . JwtAuthMiddleware::fromEnvironment()->issue([
            'purpose' => self::TOKEN_PURPOSE, 'account' => $this->access->accountId, 'world' => $world,
            'actor' => $this->access->actorId,
            'context' => $context, 'asset' => $id, 'exp' => time() + self::ADDRESS_SECONDS,
        ]);
        $item['expires_in'] = self::ADDRESS_SECONDS;
        if (str_starts_with($item['metadata']['mime'], 'image/') && $item['metadata']['mime'] !== 'image/svg+xml') {
            [$item['width'], $item['height']] = getimagesizefromstring($data) ?: throw new DomainException('not_found');
            $item['_content'] = [self::thumbnail($data)];
        }
        return $item;
    }

    /** Löst eine Leseadresse auf und liefert das Original aus. */
    public static function open(string $token): never
    {
        try {
            $claims = JwtAuthMiddleware::fromEnvironment()->verify($token);
        } catch (ApiException $error) {
            throw $error->statusCode() === 401 ? new DomainException('not_found') : $error;
        }
        // Mit demselben Schlüssel sind auch Sitzungen signiert.
        if (($claims['purpose'] ?? null) !== self::TOKEN_PURPOSE) {
            throw new DomainException('not_found');
        }
        $access = Access::ticket($claims['account'], $claims['actor'] ?? null);
        $access->requireScope('preview:read');
        $context = (array) $claims['context'];
        $item = isset($context['library'])
            ? (new AssetVersions($access))->get($claims['world'], $claims['asset'], $context['version_asset_id'] ?? null)
            : (new self($access))->get($claims['world'], $context, $claims['asset']);
        $data = self::bytes($item);
        header("Content-Security-Policy: default-src 'none'; sandbox");
        (new ContentFileService())->deliver($item['asset_id'], $data, self::mime($item));
    }

    private static function thumbnail(string $data): array
    {
        $source = imagecreatefromstring($data) ?: throw new DomainException('not_found');
        $width = imagesx($source);
        $height = imagesy($source);
        $scale = min(1, self::PREVIEW_EDGE / max($width, $height));
        $image = imagecreatetruecolor(max(1, (int) ($width * $scale)), max(1, (int) ($height * $scale)));
        imagealphablending($image, false);
        imagesavealpha($image, true);
        imagecopyresampled($image, $source, 0, 0, 0, 0, imagesx($image), imagesy($image), $width, $height);
        $mime = function_exists('imagewebp') ? 'image/webp' : 'image/png';
        ob_start();
        $mime === 'image/webp' ? imagewebp($image, null, 85) : imagepng($image);
        return ['type' => 'image', 'data' => base64_encode((string) ob_get_clean()), 'mimeType' => $mime];
    }

    public function worldReference(string $world, string $release, string $id, bool $forRequest = false): array
    {
        return $this->inventory($world, $id, ['release_id' => $release], $forRequest, releaseOnly: true)[0]
            ?? throw new DomainException('not_found');
    }

    /** Bytes nur für die Eingaben eines selbst übernommenen Auftrags: Szenentexturen und Bildreferenzen. */
    public function jobInput(?string $world, array $context, string $id, string $job, string $family): array
    {
        $row = $this->access->leasedMediaJob($job, $family);
        $input = json_decode($row['input'], true, flags: JSON_THROW_ON_ERROR);
        if (($world !== null && $world !== $row['world_id'])
            || ($context && $context !== (isset($row['draft_id']) ? ['draft_id' => $row['draft_id']] : ['release_id' => $input['release_id'] ?? null]))
            || !in_array($row['type'], ['image', 'scene_compile'], true)) {
            throw new DomainException('not_found');
        }
        $isTexture = $row['type'] === 'scene_compile';
        if (!in_array($id, $isTexture ? $input['params']['materials'] ?? [] : $input['references'] ?? [], true)) {
            throw new DomainException('not_found');
        }
        $assets = new self($this->access->jobRequester((int) $row['user_id']));
        $item = $row['draft_id'] === null
            ? $assets->worldReference($row['world_id'], $input['release_id'], $id)
            : $assets->get($row['world_id'], ['draft_id' => $row['draft_id']], $id);
        if ($isTexture && !in_array('texture', $item['roles'], true)) {
            throw new DomainException('not_found');
        }
        return $item + ['preview' => base64_encode(self::bytes($item))];
    }

    public static function bytes(array $item): string
    {
        $id = $item['asset_id'];
        if (!preg_match(AssetValidator::ID, $id)) {
            throw new DomainException('not_found');
        }
        $path = self::ROOT . '/' . $id;
        $data = is_link($path) ? false : @file_get_contents($path);
        if (!$data || strlen($data) !== $item['metadata']['size']
            || hash('sha256', $data) !== $item['sha256']
            || AssetValidator::detect($data) !== self::mime($item)) {
            throw new DomainException('not_found');
        }
        return $data;
    }

    private static function mime(array $item): string
    {
        $mime = $item['metadata']['mime'];
        return $mime === 'audio/x-wav' ? 'audio/wav' : $mime;
    }

    public function reference(string $world, array $context, string $id, string $role, bool $full): array
    {
        $item = $this->get($world, $context, $id);
        if (!in_array($role, $item['roles'], true)) {
            throw new DomainException('not_found');
        }
        AssetValidator::limit($role, self::mime($item));
        if ($full) {
            self::bytes($item);
        }
        return $item;
    }

    public function fixtures(string $world): array
    {
        if (PHP_SAPI !== 'cli' || ($_ENV['APP_ENV'] ?? '') !== 'local') {
            throw new DomainException('forbidden');
        }
        $this->access->ownWorld($world, true);
        $existing = [];
        foreach ($this->inventory($world) as $item) {
            $existing[$item['metadata']['fixture'] ?? ''] = $item;
        }
        if (!is_dir(self::ROOT) && !mkdir(self::ROOT, 0700, true)) {
            throw new RuntimeException('storage');
        }
        $result = [];
        foreach (['map','illustration','cover','sprite','background','answer','answer','answer','card','prop','level','achievement','voice'] as $i => $role) {
            $tag = "neutral-v1-$i";
            if (isset($existing[$tag])) {
                self::bytes($existing[$tag]);
                $result[$role][] = $existing[$tag]['asset_id'];
                continue;
            }
            if ($role === 'voice') {
                $pcm = '';
                for ($n = 0; $n < 4000; ++$n) {
                    $pcm .= pack('v', (int) (2000 * sin(2 * M_PI * 440 * $n / 16000)));
                }
                $data = 'RIFF' . pack('V', 36 + strlen($pcm)) . 'WAVEfmt '
                    . pack('VvvVVvv', 16, 1, 1, 16000, 32000, 2, 16) . 'data' . pack('V', strlen($pcm)) . $pcm;
            } else {
                $image = imagecreatetruecolor(256, 256);
                imagefill($image, 0, 0, imagecolorallocate($image, 20 * $i, 125, 230 - 15 * $i));
                ob_start();
                imagepng($image);
                $data = ob_get_clean();
            }
            $mime = (new finfo(FILEINFO_MIME_TYPE))->buffer($data);
            $id = bin2hex(random_bytes(16)) . match ($mime) {
                'image/png' => '.png',
                'audio/x-wav', 'audio/wav' => '.wav',
                default => throw new RuntimeException('mime'),
            };
            $meta = ['fixture' => $tag, 'usage' => $world, 'mime' => $mime, 'size' => strlen($data), 'tags' => ['neutral', $tag]];
            $path = self::ROOT . '/' . $id;
            $file = fopen($path, 'xb');
            if (!$file || fwrite($file, $data) !== strlen($data) || !fclose($file)) {
                throw new RuntimeException('storage');
            }
            $insert = Connection::pdo()->prepare(
                "INSERT INTO world_assets (asset_id, world_id, owner_id, sha256, roles, origin, license, metadata, status, mime, bytes)
                 VALUES (?,?,?,?,?,'Questoria GD/PCM v1','CC0-1.0',?,'ready',?,?)",
            );
            $insert->execute([$id, $world, $this->access->accountId, hash('sha256', $data, true),
                json_encode([$role]), json_encode($meta, JSON_THROW_ON_ERROR), $mime, strlen($data)]);
            $result[$role][] = $id;
        }
        return $result;
    }
}
