<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Database\Connection;
use App\Mcp\ContentSchemaCatalog;
use DomainException;
use PDO;
use Throwable;

/**
 * Beitragsrichtlinie einer Welt: ob Fremde Beiträge einreichen dürfen und für welche Arten. Jeder Beitrag
 * geht über die Prüfung des Owners, das ist nicht abschaltbar (`requires_owner_review`).
 */
final readonly class ContributionPolicy
{
    private PDO $db;

    public function __construct(private Access $access)
    {
        $this->db = Connection::pdo();
    }

    /** Aus der Spalte gelesene Richtlinie. Fehlender Wert heißt: aus. */
    public static function read(?string $stored): array
    {
        $policy = $stored === null ? [] : json_decode($stored, true, flags: JSON_THROW_ON_ERROR);
        return [
            'enabled' => ($policy['enabled'] ?? false) === true,
            'allowed_kinds' => array_values($policy['allowed_kinds'] ?? []),
            'requires_owner_review' => true,
        ];
    }

    /** @param list<string> $kinds */
    public function set(string $world, int $expected, bool $enabled, array $kinds): array
    {
        $this->access->requireScope('draft:write');
        self::checkKinds($enabled, $kinds);
        $this->db->beginTransaction();
        try {
            $revision = $this->lock($world);
            if ($revision !== $expected) {
                throw new DraftError('REVISION_CONFLICT', '/expected_policy_revision', $revision);
            }
            $policy = ['enabled' => $enabled, 'allowed_kinds' => $kinds];
            $this->db->prepare(
                'UPDATE worlds SET contribution_policy = ?, policy_revision = policy_revision + 1 WHERE world_id = ?',
            )->execute([json_encode($policy, JSON_THROW_ON_ERROR), $world]);
            (new Audit($this->db))->record(
                $this->access->accountId,
                'world.contribution_policy',
                $world,
                $enabled ? 'on: ' . implode(',', $kinds) : 'off',
            );
            $this->db->commit();
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $error;
        }
        return ['world_id' => $world, 'policy_revision' => $revision + 1] + self::read(json_encode($policy));
    }

    /** @param list<string> $kinds */
    private static function checkKinds(bool $enabled, array $kinds): void
    {
        if (!array_is_list($kinds) || count($kinds) !== count(array_unique($kinds))) {
            throw new DraftError('invalid_kinds', '/allowed_kinds');
        }
        $known = ContentSchemaCatalog::capabilities()['schema_types'];
        foreach ($kinds as $index => $kind) {
            if (!is_string($kind) || !in_array($kind, $known, true)) {
                throw new DraftError('invalid_kinds', "/allowed_kinds/$index");
            }
        }
        if ($enabled && $kinds === []) {
            throw new DraftError('no_allowed_kinds', '/allowed_kinds');
        }
    }

    private function lock(string $world): int
    {
        if ($world === '' || rtrim($world) !== $world) {
            throw new DomainException('not_found');
        }
        $query = $this->db->prepare(
            "SELECT policy_revision FROM worlds WHERE world_id = ? AND owner_id = ? AND blocked = 0
             AND status IN ('reserved','active') FOR UPDATE",
        );
        $query->execute([$world, $this->access->accountId]);
        $revision = $query->fetchColumn();
        return $revision === false ? throw new DomainException('not_found') : (int) $revision;
    }
}
