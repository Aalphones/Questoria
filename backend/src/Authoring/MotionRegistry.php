<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Database\Connection;
use DomainException;
use PDO;
use PDOException;

/** Shared creator library. Recipes contain no private media references; immutable IDs can be reused by all creators. */
final readonly class MotionRegistry
{
    public function __construct(private ?PDO $database = null)
    {
    }
    private function db(): PDO
    {
        return $this->database ?? Connection::pdo();
    }

    public function register(array $recipe): array
    {
        $definition = MotionRules::definition($recipe);
        $bytes = json_encode($definition, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (strlen($bytes) > 22000) {
            throw new DraftError('limit', '/recipe');
        }
        $query = $this->db()->prepare('INSERT INTO motion_recipes (motion_id,name,tags,recipe,created_at) VALUES (?,?,?,?,?)');
        $created = true;
        try {
            $query->execute([$definition['id'],$definition['name'],json_encode($definition['tags'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),$bytes,gmdate('Y-m-d H:i:s')]);
        } catch (PDOException $error) {
            if ((string)$error->getCode() !== '23000') {
                throw $error;
            }$created = false;
        }
        $stored = $this->get($definition['id']);
        if (json_encode(MotionRules::canonical($stored['recipe']), JSON_THROW_ON_ERROR) !== json_encode(MotionRules::canonical($definition), JSON_THROW_ON_ERROR)) {
            throw new DraftError('motion_id_conflict', '/recipe');
        }
        return $stored + ['created' => $created];
    }

    public function get(string $id): array
    {
        if (!preg_match('/^(?:motion_[0-9a-f]{32}|builtin_[a-z0-9_]{1,32})$/D', $id)) {
            throw new DomainException('not_found');
        }
        $builtin = MotionRules::builtins()[$id] ?? null;
        if ($builtin !== null) {
            return self::entry($builtin, true);
        }
        $query = $this->db()->prepare('SELECT recipe FROM motion_recipes WHERE motion_id=?');
        $query->execute([$id]);
        $bytes = $query->fetchColumn();
        if ($bytes === false) {
            throw new DomainException('not_found');
        }
        $recipe = json_decode((string)$bytes, true, flags:JSON_THROW_ON_ERROR);
        DefinitionSchema::check('motion', $recipe, '/motion', 2);
        return self::entry($recipe, false);
    }

    public function search(string $query = '', ?string $cursor = null, int $limit = 30): array
    {
        if (mb_strlen($query) > 120 || $limit < 1 || $limit > 50 || ($cursor !== null && !preg_match('/^(?:motion_[0-9a-f]{32}|builtin_[a-z0-9_]{1,32})$/D', $cursor))) {
            throw new DraftError('invalid_argument', '/query');
        }
        $cursor ??= '';
        $needle = mb_strtolower(trim($query));
        $items = [];
        foreach (MotionRules::builtins() as $id => $row) {
            if (strcmp($id, $cursor) > 0 && ($needle === '' || mb_stripos($row['name'].' '.implode(' ', $row['tags']), $needle) !== false)) {
                $items[$id] = self::summary($row, true);
            }
        }
        $like = '%'.str_replace(['!','%','_'], ['!!','!%','!_'], $needle).'%';
        $sql = "SELECT recipe FROM motion_recipes WHERE motion_id > ? AND (LOWER(name) LIKE ? ESCAPE '!' OR LOWER(tags) LIKE ? ESCAPE '!') ORDER BY motion_id LIMIT ".($limit + 1);
        $result = $this->db()->prepare($sql);
        $result->execute([$cursor,$like,$like]);
        foreach ($result as $r) {
            $row = json_decode($r['recipe'], true, flags:JSON_THROW_ON_ERROR);
            $items[$row['id']] = self::summary($row, false);
        }
        ksort($items, SORT_STRING);
        $more = count($items) > $limit;
        $page = array_slice(array_values($items), 0, $limit);
        return ['items' => $page,'next_cursor' => $more ? end($page)['motion_id'] : null];
    }

    private static function summary(array $row, bool $builtin): array
    {
        return ['motion_id' => $row['id'],'source' => $builtin ? 'builtin' : 'registered','name' => $row['name'],'tags' => $row['tags'],'duration_ms' => $row['duration_ms'],'iterations' => $row['iterations'],'properties' => array_column($row['tracks'], 'property')];
    }

    private static function entry(array $recipe, bool $builtin): array
    {
        return ['motion_id' => $recipe['id'],'source' => $builtin ? 'builtin' : 'registered','recipe' => $recipe,'import_operation' => $builtin ? null : ['op' => 'upsert_content','kind' => 'motion','definition' => $recipe]];
    }
}
