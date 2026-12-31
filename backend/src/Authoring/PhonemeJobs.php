<?php

declare(strict_types=1);

namespace App\Authoring;

/** A bounded experiment, not an exemption from lexical speech QA. Candidates are never playable voice assets. */
final class PhonemeJobs
{
    public const ROLE = 'phoneme_candidate';
    public const PROMPTS = ['m' => 'Mmmmmm','a-long' => 'Aaaaaaa','o-long' => 'Ooooooo','sch' => 'Schhhhh','n' => 'Nnnnnn','l' => 'Llllll','f' => 'Ffffff','s' => 'Ssssss'];
    public const MAX_BYTES = 192044; // 4s at mono PCM16 24kHz, fixed WAV header

    public static function isCandidate(array $input): bool
    {
        return ($input['speech_mode'] ?? null) === 'phoneme';
    }

    public static function input(array $args, bool $operator, ?string $draft): array
    {
        $id = $args['phoneme_id'] ?? '';
        if (!$operator || $draft === null || ($args['type'] ?? '') !== 'speech' || ($args['role'] ?? '') !== self::ROLE
            || ($args['speech_mode'] ?? '') !== 'phoneme' || ($args['voice'] ?? '') !== 'qwen_serena'
            || !isset(self::PROMPTS[$id]) || ($args['prompt'] ?? '') !== self::PROMPTS[$id] || ($args['references'] ?? []) !== []
            || isset($args['region_edit']) || isset($args['sprite_sheet'])
            || isset($args['render_size']) || isset($args['output_size']) || isset($args['duration_seconds']) || isset($args['bpm']) || isset($args['footprint'])) {
            throw new DraftError('invalid_phoneme_input', '/phoneme_id', hint:'Nur der eigene Entwurf, Serena und die festgelegten deutschen Lautformen sind zulässig. Keine freie Texteingabe.');
        }
        return ['speech_mode' => 'phoneme','phoneme_id' => $id];
    }

    public static function checkRole(?array $input, string $role, string $mime, ?array $roles = null): void
    {
        $candidate = self::isCandidate($input ?? []);
        if ($candidate ? ($role !== self::ROLE || $mime !== 'audio/wav' || ($roles !== null && $roles !== [self::ROLE]))
            : ($role === self::ROLE || in_array(self::ROLE, $roles ?? [], true))) {
            throw new DraftError('invalid_phoneme_asset', '/role');
        }
    }

    /** Independent server envelope/continuity/clipping check for exact PCM preview bytes; never verifies the phoneme itself. */
    public static function metrics(string $wav): array
    {
        $len = strlen($wav);
        if ($len < 44 || $len > self::MAX_BYTES || ($len - 44) % 2 || substr($wav, 0, 4) !== 'RIFF' || substr($wav, 8, 8) !== 'WAVEfmt '
            || substr($wav, 36, 4) !== 'data') {
            throw new DraftError('invalid_phoneme_audio', '/bytes');
        }
        $h = unpack('Vriff', substr($wav, 4, 4)) + unpack('Vfmt/vformat/vchannels/Vrate/Vbyte_rate/valign/vbits', substr($wav, 16, 20)) + unpack('Vdata', substr($wav, 40, 4));
        if ($h['riff'] !== $len - 8 || $h['fmt'] !== 16 || $h['format'] !== 1 || $h['channels'] !== 1 || $h['rate'] !== 24000 || $h['byte_rate'] !== 48000 || $h['align'] !== 2 || $h['bits'] !== 16 || $h['data'] !== $len - 44) {
            throw new DraftError('invalid_phoneme_audio', '/bytes');
        }
        $samples = unpack('v*', substr($wav, 44));
        $n = count($samples);
        $peak = 0;
        $sum = 0.;
        $hot = 0;
        $quiet = 0;
        $run = 0;
        $longest = 0;
        $windows = [];
        $s = 0.;
        $k = 0;
        if ($n < 16800 || $n > 96000) {
            throw new DraftError('invalid_phoneme_duration', '/bytes');
        }
        foreach ($samples as $x) {
            $x = $x >= 32768 ? $x - 65536 : $x;
            $peak = max($peak, abs($x));
            $hot += abs($x) >= 32600 ? 1 : 0;
            $s += $x * $x;
            $sum += $x * $x;
            ++$k;
            if ($k === 1200) {
                $windows[] = sqrt($s / $k) / 32768;
                $s = 0.;
                $k = 0;
            }
        }
        $rms = sqrt($sum / $n) / 32768;
        // Ignore at most one 50ms boundary window at each end, never interior pauses.
        $core = array_slice($windows, 1, max(0, count($windows) - 2));
        $threshold = max(.006, $rms * .20);
        foreach ($core as $w) {
            if ($w < $threshold) {
                ++$quiet;
                ++$run;
                $longest = max($longest, $run);
            } else {
                $run = 0;
            }
        }
        sort($core);
        $low = $core[(int)floor((count($core) - 1) * .1)] ?? 0;
        $high = $core[(int)floor((count($core) - 1) * .9)] ?? 1;
        if ($low < $high * .25 || $rms < .012 || $peak < 1000 || $hot / $n > .001 || !$core || $quiet / count($core) > .12 || $longest > 1) {
            throw new DraftError('invalid_phoneme_signal', '/bytes');
        }
        return ['duration_ms' => (int)round($n / 24),'rms' => round($rms, 5),'peak' => round($peak / 32768, 5),'silent_windows' => $quiet,'phoneme_review' => 'unverified'];
    }
}
