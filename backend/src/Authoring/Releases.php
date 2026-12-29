<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Scopes;
use App\Database\Connection;
use App\Mcp\ContentSchemaCatalog;
use DomainException;
use PDO;
use PDOStatement;
use Throwable;

final class Releases
{
    private const ROOT = __DIR__ . '/../../storage';
    private readonly PDO $db;
    private ?string $pending = null;
    private ?string $destination = null;
    private bool $running = false;

    public function __construct(private readonly Access $access)
    {
        $this->db = Connection::pdo();
    }

    public static function directory(string $kind, string $id): string
    {
        $path = self::ROOT . "/$kind/$id";
        $legacy = self::ROOT . "/preview/$kind/$id";
        return !is_dir($path) && Scopes::local() && is_dir($legacy) ? $legacy : $path;
    }

    private function query(string $sql, array $params): PDOStatement
    {
        $statement = $this->db->prepare($sql);
        $statement->execute($params);
        return $statement;
    }

    // Review, Zeiger, Audit und Wiederholungsantwort gehören zum selben Commit.
    public function transaction(callable $action): array
    {
        if ($this->running) {
            return $action();
        }
        $this->db->beginTransaction();
        $this->running = true;
        try {
            $result = $action();
            if ($this->pending !== null) {
                self::finish($this->pending, $this->destination);
            }
            $this->db->commit();
            return $result;
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $error;
        } finally {
            $this->running = false;
            // Nur das eigene flache Arbeitsverzeichnis entfernen, nie ein vorhandenes Ziel.
            if ($this->pending !== null && is_dir($this->pending)) {
                foreach (glob($this->pending . '/*') ?: [] as $file) {
                    unlink($file);
                }
                rmdir($this->pending);
            }
            $this->pending = $this->destination = null;
        }
    }

    public function lockWorld(string $world): ?string
    {
        $row = $this->query(
            "SELECT active_release_id FROM worlds WHERE world_id = ? AND owner_id = ? AND blocked = 0
             AND status IN ('reserved','active') FOR UPDATE",
            [$world, $this->access->accountId],
        )->fetch() ?: throw new DomainException('not_found');
        return $row['active_release_id'];
    }

    // Der Platz bleibt fest, damit Sichtbarkeitswechsel anderer Welten keinen Planeten verschieben.
    private function placeInGalaxy(string $world): void
    {
        $placed = $this->query('SELECT galaxy_slot FROM worlds WHERE world_id = ?', [$world])->fetchColumn();
        if ($placed !== null) {
            return;
        }
        // Gesperrte Zeile statt MAX(), dessen Indexabkürzung nicht verlässlich sperrt. Der UNIQUE-Index bleibt die letzte Sicherung.
        $top = $this->query(
            'SELECT galaxy_slot FROM worlds WHERE galaxy_slot IS NOT NULL ORDER BY galaxy_slot DESC LIMIT 1 FOR UPDATE',
            [],
        )->fetchColumn();
        $next = $top === false ? 0 : (int) $top + 1;
        $this->query('UPDATE worlds SET galaxy_slot = ? WHERE world_id = ? AND galaxy_slot IS NULL', [$next, $world]);
    }

    private function stage(string $destination): string
    {
        if ($this->pending !== null || file_exists($destination)) {
            throw new DomainException('storage_error');
        }
        $dir = self::ROOT . '/pending/' . bin2hex(random_bytes(16));
        if (!mkdir($dir, 0700, true)) {
            throw new DomainException('storage_error');
        }
        $this->destination = $destination;
        return $this->pending = $dir;
    }

    private static function finish(string $dir, string $target): void
    {
        $parent = dirname($target);
        if ((!is_dir($parent) && !mkdir($parent, 0700, true)) || file_exists($target) || !rename($dir, $target)) {
            throw new DomainException('storage_error');
        }
    }

    private static function put(string $path, string $data): string
    {
        $hash = hash('sha256', $data);
        if (file_put_contents($path, $data) !== strlen($data) || hash_file('sha256', $path) !== $hash) {
            throw new DomainException('storage_error');
        }
        return $hash;
    }

    private static function read(string $path, string $hash): string
    {
        $bytes = is_link($path) ? false : @file_get_contents($path);
        if ($bytes === false || hash('sha256', $bytes) !== $hash) {
            throw new DraftError('invalid_package', '/package_id');
        }
        return $bytes;
    }

    /** Ohne `$hash` (nur Entwurfsvorschau, Scope `preview:read`) gilt der Stand der Vollprüfung selbst. */
    public function package(string $draft, int $revision, ?string $hash): array
    {
        return $this->transaction(function () use ($draft, $revision, $hash) {
            $owner = $this->access->accountId;
            $row = $this->query(
                'SELECT world_id, base_release_id, status FROM drafts WHERE draft_id = ? AND created_by = ? FOR UPDATE',
                [$draft, $owner],
            )->fetch() ?: throw new DomainException('not_found');
            $world = $row['world_id'];
            $base = $this->lockWorld($world);
            if ($row['status'] !== 'open') {
                throw new DomainException('not_found');
            }
            if ($base !== $row['base_release_id']) {
                throw new DraftError('base_conflict', '/draft_id');
            }
            $local = Scopes::local();
            $snapshot = $local
                ? (new DraftValidator($this->access))->inspect($draft, $revision, 'full')
                : $this->access->submissionSnapshot($draft, $revision, $hash === null ? 'preview:read' : 'release:submit');
            if ($snapshot['report']['blockers'] || ($hash !== null && !hash_equals($snapshot['report']['hash'], $hash))) {
                throw new DraftError('validation_failed', $local ? '/hash' : '/validation_hash');
            }
            // Schon beim Einreichen ablehnen, was sich nicht veröffentlichen ließe. Vorschauen bleiben frei.
            if (!$local && $hash !== null) {
                ProgressionValidator::release($snapshot['objects'], $world);
            }
            return $this->store($snapshot, $base, $draft, $revision, $hash ?? $snapshot['report']['hash'], $owner);
        });
    }

    /**
     * Vorschau-Paket eines eingereichten Beitrags für den Owner. Geprüft wird mit der Lesesicht des Mitwirkenden,
     * das Paket gehört wie sein Entwurf dem Mitwirkenden. Aktivierbar ist es nie: Veröffentlichen geht nur über
     * einen Release-Review des Owners, und der zeigt immer auf ein Paket eines Owner-Entwurfs.
     */
    public function packageContribution(array $contribution, Access $contributor, int $revision): array
    {
        return $this->transaction(function () use ($contribution, $contributor, $revision) {
            $snapshot = (new DraftValidator($contributor))->inspect($contribution['draft_id'], $revision, 'full');
            if ($snapshot['report']['blockers']) {
                throw new DraftError('validation_failed', '/contribution_id');
            }
            return $this->store(
                $snapshot,
                $contribution['base_release_id'],
                $contribution['draft_id'],
                $revision,
                $snapshot['report']['hash'],
                (int) $contribution['contributor_id'],
            );
        });
    }

    private function store(array $snapshot, ?string $base, string $draft, int $revision, string $hash, int $creator): array
    {
        $world = $snapshot['world'];
        $package = bin2hex(random_bytes(16));
        $dir = $this->stage(self::ROOT . "/packages/$package");
        $assets = [];
        foreach ($snapshot['media'] as $id => $roles) {
            $item = reset($roles);
            $data = self::read(__DIR__ . '/../../storage/drafts/' . $id, $item['sha256']);
            $assets[$id] = self::put("$dir/$id", $data);
        }
        $version = DefinitionSchema::version($snapshot['objects']["world/$world"]['definition'], "/world/$world");
        $manifest = [
            'release_id' => bin2hex(random_bytes(16)), 'world_id' => $world,
            'schema_version' => $version, 'minimum_engine_version' => $version,
            'predecessor_id' => $base, 'created_by' => $creator, 'created_at' => gmdate(DATE_ATOM),
            'draft_id' => $draft, 'revision' => $revision, 'validation_hash' => $hash,
            'content_hash' => self::put("$dir/content.json", json_encode($snapshot['objects'], JSON_THROW_ON_ERROR)),
            'asset_hashes' => $assets,
            'contributions' => $this->contributions($draft),
            'asset_credits' => $this->credits($world, array_map('strval', array_keys($assets))),
        ];
        $digest = self::put("$dir/manifest.json", json_encode($manifest, JSON_THROW_ON_ERROR));
        $this->query(
            'INSERT INTO preview_packages (package_id, draft_id, created_by, manifest_hash) VALUES (?, ?, ?, ?)',
            [$package, $draft, $creator, $digest],
        );
        return [
            'package_id' => $package, 'manifest' => $manifest, 'report' => $snapshot['report'],
            'mission_ids' => array_values(array_column(
                array_filter($snapshot['objects'], static fn (array $object) => $object['kind'] === 'mission'),
                'id',
            )),
        ];
    }

    /** Beiträge, die in diesen Entwurf übernommen wurden, also seit seinem Basisrelease. */
    private function contributions(string $draft): array
    {
        return $this->query(
            "SELECT c.contribution_id, u.username AS contributor, c.summary FROM contribution_decisions d
             JOIN contributions c ON c.contribution_id = d.contribution_id JOIN users u ON u.id = c.contributor_id
             WHERE d.target_draft_id = ? AND c.status = 'merged' ORDER BY d.id",
            [$draft],
        )->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Herkunft, Lizenz und Besitzer jedes ausgelieferten Mediums. Für Medien aus Beiträgen gilt die Lizenz der
     * Nutzungsfreigabe, mit der der Mitwirkende sie der Welt überlassen hat.
     *
     * @param list<string> $assets
     */
    private function credits(string $world, array $assets): array
    {
        if ($assets === []) {
            return [];
        }
        $marks = implode(',', array_fill(0, count($assets), '?'));
        $rows = $this->query(
            "SELECT a.asset_id, a.origin, a.license, u.username AS owner, c.asset_rights FROM world_assets a
             JOIN users u ON u.id = a.owner_id
             LEFT JOIN contributions c ON c.contribution_id = a.contribution_id AND c.status = 'merged'
             WHERE a.world_id = ? AND a.asset_id IN ($marks) ORDER BY a.asset_id",
            [$world, ...$assets],
        )->fetchAll(PDO::FETCH_ASSOC);
        $credits = [];
        foreach ($rows as $row) {
            $rights = $row['asset_rights'] === null ? [] : json_decode($row['asset_rights'], true, flags: JSON_THROW_ON_ERROR);
            $credits[] = [
                'asset_id' => $row['asset_id'], 'origin' => $row['origin'],
                'license' => $rights[$row['asset_id']]['license'] ?? $row['license'], 'owner' => $row['owner'],
            ];
        }
        return $credits;
    }

    public function activate(string $package, ?string $expectedActive, bool $reset = false): array
    {
        if (!Scopes::local()) {
            $this->access->requireScope($reset ? 'release:rollback' : 'release:publish');
        }
        if (!preg_match('/^[a-f0-9]{32}$/D', $package)) {
            throw new DomainException('not_found');
        }
        return $this->transaction(function () use ($package, $expectedActive, $reset) {
            $owner = $this->access->accountId;
            $row = $this->query(
                'SELECT p.manifest_hash, d.world_id, d.base_release_id, d.draft_id FROM preview_packages p
                 JOIN drafts d ON d.draft_id = p.draft_id WHERE p.package_id = ? AND p.created_by = ? FOR UPDATE',
                [$package, $owner],
            )->fetch() ?: throw new DomainException('not_found');
            $world = $row['world_id'];
            if ($this->lockWorld($world) !== $expectedActive) {
                throw new DraftError('base_conflict', '/expected_active_release');
            }
            $source = self::directory('packages', $package);
            $json = self::read("$source/manifest.json", $row['manifest_hash']);
            $manifest = json_decode($json, true, flags: JSON_THROW_ON_ERROR);
            $release = $manifest['release_id'];
            $base = $manifest['predecessor_id'];
            if ($manifest['world_id'] !== $world || $manifest['created_by'] !== $owner
                || $manifest['draft_id'] !== $row['draft_id'] || $base !== $row['base_release_id']
                || !in_array($manifest['schema_version'], ContentSchemaCatalog::versions(), true)
                || $manifest['minimum_engine_version'] !== $manifest['schema_version']
                || (!$reset && $base !== $expectedActive)) {
                throw new DraftError('incompatible_package', '/package_id');
            }
            $target = self::directory('releases', $release);
            if ($reset) {
                $this->access->sourceRelease($world, $release);
                $source = $target;
                self::read("$source/manifest.json", $row['manifest_hash']);
            }
            $content = self::read("$source/content.json", $manifest['content_hash']);
            if (!$reset) {
                ProgressionValidator::release(json_decode($content, true, flags: JSON_THROW_ON_ERROR), $world);
            }
            if (CommunityGate::isCommunity($world)) {
                CommunityGate::admit($world, $release, json_decode($content, true, flags: JSON_THROW_ON_ERROR));
            }
            $dir = $reset ? null : $this->stage($target);
            foreach ($manifest['asset_hashes'] as $id => $digest) {
                $data = self::read("$source/$id", $digest);
                if (!$reset) {
                    self::put("$dir/$id", $data);
                }
            }
            if (!$reset) {
                self::put("$dir/content.json", $content);
                self::put("$dir/manifest.json", $json);
                $this->query(
                    'INSERT INTO world_releases (world_id, release_id, predecessor_id, created_by, manifest) VALUES (?, ?, ?, ?, ?)',
                    [$world, $release, $base, $owner, $json],
                );
                foreach (json_decode($content, true, flags: JSON_THROW_ON_ERROR) as $object) {
                    $this->query(
                        'INSERT INTO release_objects (world_id, release_id, kind, object_id, definition) VALUES (?, ?, ?, ?, ?)',
                        [$world, $release, $object['kind'], $object['id'], json_encode($object['definition'], JSON_THROW_ON_ERROR)],
                    );
                }
            }
            $sql = $reset ? 'UPDATE worlds SET active_release_id = ? WHERE world_id = ?'
                : "UPDATE worlds SET active_release_id = ?, status = 'active' WHERE world_id = ?";
            $this->query($sql, [$release, $world]);
            CommunityGate::record($world);
            if (!$reset) {
                $this->placeInGalaxy($world);
            }
            return ['world_id' => $world, 'release_id' => $release];
        });
    }
}
