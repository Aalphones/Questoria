<?php

declare(strict_types=1);

namespace App\Authoring;

/** Only original instrumental tracks and sound effects; no supplied audio or arbitrary workflow execution. */
final class AudioJobs
{
    public const TYPES = ['music', 'sfx'];

    public static function input(array $args): array
    {
        $type = $args['type'] ?? null;
        if (!in_array($type, self::TYPES, true) || ($args['role'] ?? null) !== $type) {
            throw new DraftError('invalid_role', '/role');
        }
        if (($args['references'] ?? []) !== [] || isset($args['voice']) || isset($args['footprint'])) {
            throw new DraftError('invalid_audio_input', '/arguments', hint: 'Musik und Geräusche verwenden nur einen eigenen Textprompt, keine Bild-/Stimmreferenzen.');
        }
        $prompt = $args['prompt'] ?? null;
        if (!is_string($prompt) || trim($prompt) === '' || strlen($prompt) > 4000 || str_contains($prompt, "\0")) {
            throw new DraftError('invalid_prompt', '/prompt');
        }
        $seconds = $args['duration_seconds'] ?? ($type === 'music' ? 90 : 2);
        [$minimum, $maximum] = $type === 'music' ? [60, 180] : [1, 2];
        if (!is_int($seconds) || $seconds < $minimum || $seconds > $maximum) {
            throw new DraftError('invalid_duration', '/duration_seconds', hint: "Dauer in ganzen Sekunden: {$minimum}–{$maximum}.");
        }
        $bpm = $args['bpm'] ?? 100;
        if (($type === 'sfx' && isset($args['bpm'])) || !is_int($bpm) || $bpm < 40 || $bpm > 200) {
            throw new DraftError('invalid_bpm', '/bpm');
        }
        return [
            'role' => $type, 'prompt' => trim($prompt), 'references' => [], 'duration_seconds' => $seconds,
            'engine' => $type === 'music' ? 'ace-step-1.5' : 'stable-audio-3-medium',
        ] + ($type === 'music' ? ['bpm' => $bpm] : []);
    }

    public static function checkOutput(string $type, string $role, string $mime): void
    {
        if (in_array($type, self::TYPES, true) && ($role !== $type || $mime !== 'audio/mpeg')) {
            throw new DraftError('invalid_asset', '/role', hint: 'Audio-Worker liefert genau eine MP3 in der beauftragten Rolle.');
        }
    }
}
