<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Database\Connection;
use App\Exceptions\ApiException;
use PDO;
use Throwable;

final class MusicRepository
{
    public const MAX_WORKS = 30;
    private const FIELDS = 'id, world_id, release_id, title, created_at';
    private readonly PDO $db;

    public function __construct(?PDO $db = null)
    {
        $this->db = $db ?? Connection::pdo();
    }

    public function all(int $profile): array
    {
        $stmt = $this->db->prepare('SELECT ' . self::FIELDS . ' FROM player_music WHERE profile_id = ? ORDER BY created_at DESC, id DESC');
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
                throw new ApiException(404, 'Musikstück nicht verfügbar.');
            }
            $match = $this->db->prepare('SELECT ' . self::FIELDS . ' FROM player_music WHERE profile_id = ? AND world_id = ? AND release_id = ? AND content_hash = ?');
            $match->execute([$profile, $work['world_id'], $work['release_id'], $work['hash']]);
            $previous = $match->fetch(PDO::FETCH_ASSOC);
            if ($previous !== false) {
                $this->db->commit();

                return $previous;
            }
            $count = $this->db->prepare('SELECT COUNT(*) FROM player_music WHERE profile_id = ?');
            $count->execute([$profile]);
            if ((int) $count->fetchColumn() >= self::MAX_WORKS) {
                throw new ApiException(409, 'Dein Musik-Album ist voll.');
            }
            $id = bin2hex(random_bytes(16));
            $insert = $this->db->prepare('INSERT INTO player_music (id, profile_id, world_id, release_id, title, content_hash, audio) VALUES (?, ?, ?, ?, ?, ?, ?)');
            $insert->execute([$id, $profile, $work['world_id'], $work['release_id'], $work['title'], $work['hash'], $work['audio']]);
            $select = $this->db->prepare('SELECT ' . self::FIELDS . ' FROM player_music WHERE id = ? AND profile_id = ?');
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

    public function audio(int $profile, string $id): ?string
    {
        $stmt = $this->db->prepare('SELECT audio FROM player_music WHERE profile_id = ? AND id = ?');
        $stmt->execute([$profile, $id]);
        $audio = $stmt->fetchColumn();

        return is_string($audio) ? $audio : null;
    }

    public function delete(int $profile, string $id): bool
    {
        $stmt = $this->db->prepare('DELETE FROM player_music WHERE profile_id = ? AND id = ?');
        $stmt->execute([$profile, $id]);

        return $stmt->rowCount() > 0;
    }
}
