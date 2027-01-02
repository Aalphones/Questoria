<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Database\Connection;
use DomainException;
use PDO;
use PDOException;

/** Immutable creator recipe versions. Private recipes are visible to their owner only; sharing is explicit. */
final readonly class PhysicsComponentRegistry
{
    public function __construct(private int $accountId, private ?PDO $database = null)
    {
    }

    private function db(): PDO
    {
        return $this->database ?? Connection::pdo();
    }

    public function register(array $recipe, bool $shared): array
    {
        if (array_diff(array_keys($recipe), ['name', 'tags', 'fragment']) || !is_string($recipe['name'] ?? null) || mb_strlen(trim($recipe['name'])) < 1
            || mb_strlen($recipe['name']) > 120 || !is_array($recipe['tags'] ?? null) || !array_is_list($recipe['tags']) || count($recipe['tags']) > 12
            || !is_array($recipe['fragment'] ?? null)) {
            throw new DraftError('invalid_mechanism', '/recipe');
        }
        foreach ($recipe['tags'] as $tag) {
            if (!is_string($tag) || mb_strlen(trim($tag)) < 1 || mb_strlen($tag) > 40) {
                throw new DraftError('invalid_mechanism', '/recipe/tags');
            }
        }
        if (strlen(json_encode($recipe, JSON_THROW_ON_ERROR)) > 22000) {
            throw new DraftError('limit', '/recipe');
        }
        $slots = RegisteredPhysicsComponents::validate($recipe['fragment']);
        $definition = MotionRules::canonical(['name' => trim($recipe['name']), 'tags' => array_values(array_unique($recipe['tags'])), 'fragment' => $recipe['fragment'], ...$slots]);
        $bytes = json_encode($definition, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $id = 'physics_' . substr(hash('sha256', $this->accountId . ':' . (int) $shared . ':' . $bytes), 0, 32);
        $query = $this->db()->prepare('INSERT INTO physics_components (component_id,owner_id,shared,name,tags,recipe,created_at) VALUES (?,?,?,?,?,?,?)');
        $created = true;
        try {
            $query->execute([$id, $this->accountId, (int) $shared, $definition['name'], json_encode($definition['tags'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), $bytes, gmdate('Y-m-d H:i:s')]);
        } catch (PDOException $error) {
            if ((string) $error->getCode() !== '23000') {
                throw $error;
            }
            $created = false;
        }
        $stored = $this->get($id, 1);
        if (json_encode($stored['recipe'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) !== $bytes) {
            throw new DraftError('component_id_conflict', '/recipe');
        }
        return $stored + ['created' => $created];
    }

    public function get(string $id, int $version): array
    {
        if ($version !== 1 || !preg_match('/^physics_[0-9a-f]{32}$/D', $id)) {
            throw new DomainException('not_found');
        }
        $query = $this->db()->prepare('SELECT recipe, shared FROM physics_components WHERE component_id=? AND (owner_id=? OR shared=1)');
        $query->execute([$id, $this->accountId]);
        $row = $query->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            throw new DomainException('not_found');
        }
        $recipe = json_decode($row['recipe'], true, flags: JSON_THROW_ON_ERROR);
        return ['id' => $id, 'version' => 1, 'source' => 'registered', 'shared' => (bool) $row['shared'], 'recipe' => $recipe,
            'example' => ['id' => 'demo', 'recipe' => $id, 'version' => 1, 'position' => ['x' => 6, 'y' => 3],
                'media' => array_combine($recipe['media_slots'], array_map(static fn (string $s): string => $s . '.webp', $recipe['media_slots'])),
                'sounds' => array_combine($recipe['sound_slots'], array_map(static fn (string $s): string => $s . '.wav', $recipe['sound_slots']))]];
    }

    public function search(string $query = '', ?string $cursor = null, int $limit = 30): array
    {
        if (mb_strlen($query) > 120 || $limit < 1 || $limit > 50 || ($cursor !== null && !preg_match('/^[a-zA-Z0-9_-]{1,40}$/D', $cursor))) {
            throw new DraftError('invalid_argument', '/query');
        }
        $items = [];
        foreach (PlatformerMechanisms::catalog($query) as $row) {
            if (strcmp($row['id'], $cursor ?? '') > 0) {
                $items[$row['id']] = $row + ['source' => 'builtin'];
            }
        }
        $like = '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower(trim($query))) . '%';
        $sql = "SELECT component_id,name,tags,shared FROM physics_components WHERE (owner_id=? OR shared=1) AND component_id > ? AND (LOWER(name) LIKE ? ESCAPE '!' OR LOWER(tags) LIKE ? ESCAPE '!') ORDER BY component_id LIMIT " . ($limit + 1);
        $result = $this->db()->prepare($sql);
        $result->execute([$this->accountId, $cursor ?? '', $like, $like]);
        foreach ($result as $row) {
            $items[$row['component_id']] = ['id' => $row['component_id'], 'version' => 1, 'source' => 'registered', 'name' => $row['name'], 'tags' => json_decode($row['tags'], true, flags: JSON_THROW_ON_ERROR), 'shared' => (bool) $row['shared']];
        }
        ksort($items, SORT_STRING);
        $page = array_slice(array_values($items), 0, $limit);
        return ['components' => $page, 'next_cursor' => count($items) > $limit ? end($page)['id'] : null];
    }
}
