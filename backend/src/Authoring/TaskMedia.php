<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Database\Connection;

/** Platzhalter gelten nur an Medienfeldern und verlassen die Prüfung nie als fertige Kennungen. */
final class TaskMedia
{
    private array $jobs = [];

    public function __construct(private readonly string $world, private readonly array $release, private readonly ?int $creator)
    {
    }

    public function prepare(array $entries): array
    {
        if ($this->creator === null) {
            return $entries;
        }
        foreach ($entries as &$entry) {
            if (!is_array($entry)) {
                continue;
            }
            foreach (['image_asset_id', 'audio_asset_id', 'help_audio_path'] as $key) {
                if (isset($entry[$key])) {
                    $this->placeholder($entry[$key], $key !== 'image_asset_id');
                }
            }
            $this->tagged($entry);
        }
        return $entries;
    }

    private function tagged(array &$data): void
    {
        foreach ($data as $key => &$child) {
            if (!is_array($child)) {
                continue;
            }
            if ($key === '$asset' && isset($child['id'])) {
                $this->placeholder($child['id'], ($child['role'] ?? '') === 'voice');
            } else {
                $this->tagged($child);
            }
        }
    }

    private function placeholder(mixed &$value, bool $voice): void
    {
        if (is_string($value) && preg_match('/^job:([a-f0-9]{32})$/D', $value, $match)) {
            $value = $match[1] . ($voice ? '_job.mp3' : '_job.webp');
            $this->jobs[$value] = $match[1];
        }
    }

    /** @return bool Mindestens ein Auftrag steht noch aus. */
    public function check(array &$pool, string $path): bool
    {
        $manifest = json_decode($this->release['manifest'], true, flags: JSON_THROW_ON_ERROR);
        $db = Connection::pdo();
        $job = $db->prepare(
            "SELECT status, input, result FROM jobs WHERE job_id = ? AND world_id = ? AND user_id = ?
             AND draft_id IS NULL AND type IN ('image','speech') LOCK IN SHARE MODE",
        );
        $asset = $db->prepare(
            "SELECT roles, shared, LOWER(HEX(sha256)) AS digest FROM world_assets
             WHERE world_id = ? AND asset_id = ? AND status = 'ready' LOCK IN SHARE MODE",
        );
        $resolved = $checked = $requests = [];
        $waiting = false;
        foreach (DataPools::media($pool, $path) as [$pointer, $id, $role]) {
            if (isset($this->jobs[$id])) {
                $key = $this->jobs[$id];
                if (!isset($requests[$key])) {
                    $job->execute([$key, $this->world, $this->creator]);
                    $requests[$key] = $job->fetch();
                }
                $row = $requests[$key];
                $requested = json_decode($row['input'] ?? '{}', true, flags: JSON_THROW_ON_ERROR)['role'] ?? null;
                if (!$row || !is_string($requested) || (['answer_image' => 'answer', 'icon' => 'achievement'][$requested] ?? $requested) !== $role) {
                    throw new DraftError('invalid_job', $pointer, hint: "Eigenen Weltauftrag für Rolle $role angeben.");
                }
                if (in_array($row['status'], ['failed', 'cancelled'], true)) {
                    throw new DraftError('job_failed', $pointer, hint: 'Medienauftrag endgültig fehlgeschlagen. Neuen Auftrag anlegen.');
                }
                if ($row['status'] !== 'ready') {
                    $waiting = true;
                    continue;
                }
                $resolved[$id] = json_decode($row['result'], true, flags: JSON_THROW_ON_ERROR)[0];
                $id = $resolved[$id];
            }
            if (!isset($checked[$id])) {
                $asset->execute([$this->world, $id]);
                $checked[$id] = $asset->fetch();
            }
            $row = $checked[$id];
            if (!$row || (!$row['shared'] && ($manifest['asset_hashes'][$id] ?? null) !== $row['digest'])
                || !in_array($role, json_decode($row['roles'], true, flags: JSON_THROW_ON_ERROR), true)) {
                throw new DraftError('invalid_asset', $pointer, hint: "Freigegebenes Weltmedium oder Release-Medium mit Rolle $role verwenden.");
            }
        }
        if ($resolved) {
            foreach ($pool['entries'] as &$entry) {
                foreach (['image_asset_id', 'audio_asset_id', 'help_audio_path'] as $field) {
                    if (isset($entry[$field])) {
                        $entry[$field] = $resolved[$entry[$field]] ?? $entry[$field];
                    }
                }
                self::replaceTagged($entry, $resolved);
            }
        }
        return $waiting;
    }

    private static function replaceTagged(array &$data, array $resolved): void
    {
        foreach ($data as $key => &$value) {
            if (is_array($value)) {
                if ($key === '$asset') {
                    $value['id'] = $resolved[$value['id']] ?? $value['id'];
                } else {
                    self::replaceTagged($value, $resolved);
                }
            }
        }
    }
}
