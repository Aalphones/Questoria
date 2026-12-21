<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Scopes;
use App\Database\Connection;
use DomainException;

final readonly class DraftValidator
{
    public function __construct(private Access $access)
    {
    }

    public function validate(string $draft, int $revision, string $level): array
    {
        return $this->inspect($draft, $revision, $level)['report'];
    }

    public function inspect(string $draft, int $revision, string $level): array
    {
        $this->access->requireScope(Scopes::READ);
        if (!in_array($level, ['fast', 'full'], true)) {
            throw new DraftError('invalid_level', '/level');
        }
        $query = Connection::pdo()->prepare('SELECT world_id, revision FROM drafts WHERE draft_id = ? AND created_by = ?');
        $params = [$draft, $this->access->accountId];
        $query->execute($params);
        $row = $query->fetch() ?: throw new DomainException('not_found');
        $world = $row['world_id'];
        $context = ['draft_id' => $draft];
        $objects = (new DraftReader($this->access))->snapshot($world, $context);
        $version = 1;
        $definitions = $blockers = $warnings = $media = [];
        // Separate Karten ersetzen die eingebetteten Startwerte auch im exportierten Weltobjekt.
        if (isset($objects["world/$world"])) {
            $root = $objects["world/$world"]['definition'];
            try {
                $version = DefinitionSchema::version($root, "/world/$world");
            } catch (DraftError $error) {
                $blockers[] = self::issue($error->getMessage(), $error->path);
            }
            $maps = array_column($root['maps'], null, 'id');
            if (count($maps) === count($root['maps'])) {
                foreach ($objects as $item) {
                    if ($item['kind'] === 'area') {
                        $maps[$item['id']] = $item['definition'];
                    }
                }
                $root['maps'] = array_values($maps);
            }
            $root['arc_overview'] = $objects["arc_overview/$world"]['definition'] ?? $root['arc_overview'];
            $objects["world/$world"]['definition'] = $root;
        }
        foreach ($objects as $key => $object) {
            try {
                DefinitionSchema::check(
                    $object['kind'],
                    StoryCanon::withoutMarker($object['definition'], "/$key"),
                    "/$key",
                    $version,
                );
                $definitions[$object['kind']][$object['id']] = $object['definition'];
            } catch (DraftError $error) {
                $blockers[] = self::issue($error->getMessage(), $error->path, $error->hint);
            }
        }
        $full = $level === 'full';
        if (!$blockers) {
            try {
                $warnings = DraftGraph::check($definitions, $world, $full);
                StoryCanon::deprecatedReferences($objects);
            } catch (DraftError $error) {
                $blockers[] = self::issue($error->getMessage(), $error->path, $error->hint);
            }
            $assets = new Assets($this->access);
            foreach ($objects as $key => $object) {
                foreach (self::media($object['definition'], "/$key", $object['kind']) as [$path, $id, $role]) {
                    try {
                        $media[$id][$role] ??= $assets->reference($world, $context, $id, $role, $full);
                    } catch (DomainException) {
                        $blockers[] = self::issue('invalid_asset', $path, "Freigegebenes Medium dieser Welt mit Rolle $role wählen.");
                    }
                }
            }
        }
        $this->access->draft($world, $draft);
        $query->execute($params);
        $current = (int) $query->fetch()['revision'];
        if ($current !== $revision || (int) $row['revision'] !== $revision) {
            throw new DraftError('revision_conflict', '/revision', $current);
        }
        // Reihenfolge der Varianten ist für die Ersatzstufe relevant. Snapshot ist nach Art und ID sortiert.
        $hash = hash('sha256', json_encode([$version, $world, $draft, $revision, $level, $objects, $media, $blockers], JSON_THROW_ON_ERROR));
        $report = compact('revision', 'level', 'blockers', 'warnings', 'hash');
        return compact('report', 'objects', 'media', 'world');
    }

    private static function issue(string $code, string $path, ?string $hint = null): array
    {
        return compact('code', 'path') + [
            'message' => $code === 'invalid_asset' ? 'Medium für diese Rolle nicht verfügbar.' : 'Ungültige Definition oder Referenz.',
            'hint' => $hint ?? 'Feld am angegebenen Pfad mit Schema und Weltinhalt abgleichen.',
        ];
    }

    public static function media(array $data, string $path, string $kind): iterable
    {
        if ($kind === DataPools::KIND) {
            yield from DataPools::media($data, $path);
            return;
        }
        foreach ($data as $key => $value) {
            $pointer = "$path/$key";
            if ($key === 'names') {
                continue;
            }
            if ($key === '$asset' && $kind === 'mission' && isset($value['id'], $value['role'])) {
                yield [$pointer . '/id', $value['id'], $value['role']];
                continue;
            }
            if (is_array($value)) {
                yield from self::media($value, $pointer, $kind);
                continue;
            }
            $role = AssetValidator::ECONOMY_ROLES[$key] ?? match ($key) {
                'background' => $kind === 'mission' ? 'background' : 'map',
                'illustration', 'cover', 'sprite' => $key,
                'audio_path', 'intro_audio_path', 'question_audio_path' => 'voice',
                'ball', 'ball_blink' => 'prop',
                'asset' => 'card',
                'wall', 'trim', 'roof' => $kind === 'generator_preset' && str_ends_with($path, '/materials') ? 'texture' : null,
                'icon' => 'achievement',
                'image' => match ($kind) {
                    'world' => 'level',
                    'image_search' => 'background',
                    default => 'answer',
                },
                default => null,
            };
            if ($role !== null) {
                yield [$pointer, $value, $role];
            }
        }
    }
}
