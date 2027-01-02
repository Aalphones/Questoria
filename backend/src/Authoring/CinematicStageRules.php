<?php

declare(strict_types=1);

namespace App\Authoring;

/** Cross-field constraints beyond the closed Storybook v2 schema. */
final class CinematicStageRules
{
    private static function media(string $id, string $path): void
    {
        if (strlen($id) > 180 || str_contains($id, '..')) {
            throw new DraftError('invalid_value', $path);
        }
    }

    /**
     * Wiederverwendbare Bühnenprüfung für Objekte, Zeit, Medienrollen und Grenzen.
     * Seitenregeln des Storybooks stehen in check(); Interaktionsszenen rufen sie direkt auf.
     */
    public static function stage(array $stage, int $duration, string $path, bool $viewport = false): void
    {
        if (isset($stage['background_asset_id'])) {
            self::media($stage['background_asset_id'], "$path/background_asset_id");
        }
        $viewport = $viewport || ($stage['viewport'] ?? false) === true;
        VariantRules::unique($stage['objects'], 'id', "$path/objects");
        $mediaCount = 0;
        foreach ($stage['objects'] as $j => $actor) {
            $a = "$path/objects/$j";
            SceneViewportRules::sceneryFit($actor, $viewport && $actor['z'] < 0, $a);
            if ($viewport && isset($actor['depth']) && $actor['depth'] < 0) {
                throw new DraftError('invalid_value', "$a/depth", hint: 'Multiplan-Tiefe 0 fern bis 1 nah.');
            }
            self::media($actor['sprite'], "$a/sprite");
            foreach ($actor['frames'] ?? [] as $k => $frame) {
                self::media($frame['sprite'], "$a/frames/$k/sprite");
            }
            $start = $actor['start_ms'] ?? 0;
            $end = $actor['end_ms'] ?? $duration;
            if ($start < 0 || $end < $start + 80 || $end > $duration) {
                throw new DraftError('invalid_value', "$a/end_ms");
            }
            $previous = $start - 80;
            $opacity = 1;
            $mediaCount += 1 + count($actor['frames'] ?? []);
            foreach ($actor['keys'] as $k => $key) {
                $at = $key['at_ms'];
                if ($at < $start || $at > $end || $at - $previous < 80) {
                    throw new DraftError('invalid_value', "$a/keys/$k/at_ms", hint: 'Aufsteigende absolute Marken, mindestens 80ms auseinander.');
                }
                if (isset($key['opacity']) && $key['opacity'] != $opacity && $previous >= $start && $at - $previous < 170) {
                    throw new DraftError('invalid_value', "$a/keys/$k/opacity", hint: 'Schnelle optische Wechsel vermeiden.');
                }
                $opacity = $key['opacity'] ?? $opacity;
                $previous = $at;
                if (isset($key['sprite'])) {
                    self::media($key['sprite'], "$a/keys/$k/sprite");
                    ++$mediaCount;
                }
            }
        }
        if ($mediaCount > 144) {
            throw new DraftError('invalid_value', "$path/objects", hint: 'Maximal 144 Bildreferenzen pro Shot.');
        }
        foreach ($stage['cues'] ?? [] as $j => $cue) {
            self::media($cue['sound_asset_id'], "$path/cues/$j/sound_asset_id");
            if ($cue['at_ms'] > $duration - 500) {
                throw new DraftError('invalid_value', "$path/cues/$j/at_ms");
            }
        }
    }

    public static function check(array $config, string $path): void
    {
        if (($config['playback'] ?? 'interactive') === 'cutscene'
            && (($config['presentation'] ?? null) !== 'cinematic' || ($config['auto'] ?? true) === false)) {
            throw new DraftError('invalid_value', "$path/playback", hint: 'Ein Film läuft automatisch in Cinematic-Darstellung.');
        }
        foreach ($config['pages'] as $i => $page) {
            $p = "$path/pages/$i";
            $stage = $page['stage'] ?? null;
            if ($stage === null) {
                foreach ($page['segments'] as $j => $segment) {
                    if (isset($segment['at_ms'])) {
                        throw new DraftError('invalid_value', "$p/segments/$j/at_ms", hint: 'Zeitmarken erfordern eine Cinematic-Bühne.');
                    }
                }
                continue;
            }
            $duration = $page['duration_ms'] ?? null;
            if (($config['presentation'] ?? null) !== 'cinematic' || $duration === null || isset($page['layers'])) {
                throw new DraftError('invalid_value', "$p/stage", hint: 'Cinematic mit duration_ms und ohne parallele Legacy-Layer verwenden.');
            }
            self::stage($stage, $duration, "$p/stage");
            $previous = 0;
            foreach ($page['segments'] as $j => $segment) {
                if (isset($segment['at_ms'])) {
                    if ($segment['at_ms'] < $previous || $segment['at_ms'] > $duration) {
                        throw new DraftError('invalid_value', "$p/segments/$j/at_ms", hint: 'Sprachmarken müssen aufsteigen und im Shot liegen.');
                    }
                    $previous = $segment['at_ms'];
                }
            }
        }
    }
}
