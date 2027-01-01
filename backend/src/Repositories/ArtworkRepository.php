<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Database\Connection;
use App\Exceptions\ApiException;
use PDO;
use Throwable;

final class ArtworkRepository
{
    public const MAX_WORKS = 60;
    private const FIELDS = 'id, world_id, release_id, work_id, title, frame_index, frame_count, width, height, created_at';
    private readonly PDO $db;

    public function __construct(?PDO $db = null)
    {
        $this->db = $db ?? Connection::pdo();
    }

    public function all(int $profile): array
    {
        $stmt = $this->db->prepare('SELECT ' . self::FIELDS . ' FROM player_artworks WHERE profile_id = ? ORDER BY created_at DESC, id DESC');
        $stmt->execute([$profile]);

        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function store(int $profile, array $work): array
    {
        $this->db->beginTransaction();
        try {
            // Serialize additions for this profile: quota remains true under simultaneous finish/retries.
            $lock = $this->db->prepare('SELECT id FROM player_profiles WHERE id = ?' . ($this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : ''));
            $lock->execute([$profile]);
            if ($lock->fetchColumn() === false) {
                throw new ApiException(404, 'Kunstwerk nicht verfügbar.');
            }
            $match = $this->db->prepare('SELECT ' . self::FIELDS . ' FROM player_artworks WHERE profile_id = ? AND world_id = ? AND release_id = ? AND work_id = ? AND frame_index = ? AND content_hash = ?');
            $match->execute([$profile, $work['world_id'], $work['release_id'], $work['work_id'], $work['frame_index'], $work['hash']]);
            $previous = $match->fetch(PDO::FETCH_ASSOC);
            if ($previous !== false) {
                $this->db->commit();

                return $previous;
            }
            $count = $this->db->prepare('SELECT COUNT(*) FROM player_artworks WHERE profile_id = ?');
            $count->execute([$profile]);
            if ((int) $count->fetchColumn() >= self::MAX_WORKS) {
                throw new ApiException(409, 'Dein Kunstwerke-Album ist voll.');
            }
            $id = bin2hex(random_bytes(16));
            $insert = $this->db->prepare('INSERT INTO player_artworks (id, profile_id, world_id, release_id, work_id, title, frame_index, frame_count, width, height, content_hash, png) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
            $insert->execute([$id, $profile, $work['world_id'], $work['release_id'], $work['work_id'], $work['title'], $work['frame_index'], $work['frame_count'], $work['width'], $work['height'], $work['hash'], $work['png']]);
            $select = $this->db->prepare('SELECT ' . self::FIELDS . ' FROM player_artworks WHERE id = ? AND profile_id = ?');
            $select->execute([$id, $profile]);
            $result = $select->fetch(PDO::FETCH_ASSOC);
            $this->db->commit();

            return $result;
        } catch (Throwable $failure) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }

            throw $failure;
        }
    }

    public function image(int $profile, string $id): ?string
    {
        $stmt = $this->db->prepare('SELECT png FROM player_artworks WHERE profile_id = ? AND id = ?');
        $stmt->execute([$profile, $id]);
        $png = $stmt->fetchColumn();

        return is_string($png) ? $png : null;
    }

    public function delete(int $profile, string $id): bool
    {
        $stmt = $this->db->prepare('DELETE FROM player_artworks WHERE profile_id = ? AND id = ?');
        $stmt->execute([$profile, $id]);

        return $stmt->rowCount() > 0;
    }
}
