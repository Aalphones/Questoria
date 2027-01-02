<?php

declare(strict_types=1);

namespace App\Validators;

use App\Exceptions\ApiException;

/** Bounded WebM/Opus metadata validation. Only audio tracks from the
 * browser's internal mixer are accepted. No arbitrary MIME or URL. */
final class MusicWebm
{
    public const MAX_BYTES = 2 * 1024 * 1024;

    public static function decode(string $encoded): array
    {
        $audio = base64_decode($encoded, true);
        if (!is_string($audio) || strlen($audio) < 64 || strlen($audio) > self::MAX_BYTES || base64_encode($audio) !== $encoded) {
            self::invalid();
        }
        $end = strlen($audio);
        $offset = 0;
        [$id, $start, $stop] = self::element($audio, $offset, $end);
        if ($id !== '1a45dfa3' || $stop === null || self::child($audio, $start, $stop, '4282') !== 'webm') {
            self::invalid();
        }
        $offset = $stop;
        [$id, $start, $stop] = self::element($audio, $offset, $end);
        if ($id !== '18538067' || ($stop !== null && $stop !== $end)) {
            self::invalid();
        }
        $offset = $start;
        $tracks = false;
        $blocks = 0;
        $scale = 1000000; // Default WebM TimestampScale in nanoseconds.
        for ($count = 0; $offset < $end && $count < 10000; ++$count) {
            [$id, $start, $stop] = self::element($audio, $offset, $end);
            if ($id === '1f43b675') {
                if (!$tracks) {
                    self::invalid();
                }
                $offset = self::cluster($audio, $start, $stop ?? $end, $stop === null, $scale, $blocks);
                continue;
            }
            if ($stop === null) {
                self::invalid();
            }
            if ($id === '1549a966') {
                $value = self::child($audio, $start, $stop, '2ad7b1');
                if ($value !== null) {
                    $scale = self::uint($value);
                    if ($scale < 1000 || $scale > 1000000000) {
                        self::invalid();
                    }
                }
            }
            if ($id === '1654ae6b') {
                if ($tracks) {
                    self::invalid();
                }
                [$track, $trackStart, $trackEnd] = self::element($audio, $start, $stop);
                if ($track !== 'ae' || $trackEnd !== $stop
                    || self::child($audio, $trackStart, $trackEnd, 'd7') !== "\x01"
                    || self::child($audio, $trackStart, $trackEnd, '83') !== "\x02"
                    || self::child($audio, $trackStart, $trackEnd, '86') !== 'A_OPUS'
                    || !str_starts_with(self::child($audio, $trackStart, $trackEnd, '63a2') ?? '', 'OpusHead')) {
                    self::invalid();
                }
                $tracks = true;
            } elseif (!in_array($id, ['1549a966', '114d9b74', '1c53bb6b', '1254c367', 'ec', 'bf'], true)) {
                self::invalid();
            }
            $offset = $stop;
        }
        if (!$tracks || $blocks < 1 || $offset !== $end) {
            self::invalid();
        }

        return ['audio' => $audio, 'hash' => hash('sha256', $audio)];
    }

    /** MediaRecorder writes unknown-length streaming clusters. Walk each
     * contained block, stopping at the next cluster. Reject truncated files,
     * non-audio tracks and unbounded timeline (small final encoder margin). */
    private static function cluster(string $audio, int $offset, int $end, bool $stream, int $scale, int &$blocks): int
    {
        $timestamp = null;
        for ($count = 0; $offset < $end && $count < 10000; ++$count) {
            [$id, $start, $stop] = self::element($audio, $offset, $end);
            if ($stream && in_array($id, ['1f43b675', '1c53bb6b', '1254c367', '114d9b74'], true)) {
                return $offset;
            }
            if ($stop === null) {
                self::invalid();
            }
            if ($id === 'e7') {
                $timestamp = self::uint(substr($audio, $start, $stop - $start));
                if ($timestamp * $scale > 92000000000) {
                    self::invalid();
                }
            } elseif ($id === 'a3' || $id === 'a0') {
                $block = $id === 'a3' ? substr($audio, $start, $stop - $start) : self::child($audio, $start, $stop, 'a1');
                if ($timestamp === null || !is_string($block) || strlen($block) < 5 || $block[0] !== "\x81") {
                    self::invalid();
                }
                $relative = unpack('n', substr($block, 1, 2))[1];
                $relative = $relative >= 32768 ? $relative - 65536 : $relative;
                if ($timestamp + $relative < 0 || ($timestamp + $relative) * $scale > 92000000000 || ++$blocks > 12000) {
                    self::invalid();
                }
            } elseif (!in_array($id, ['a7', 'ab', 'ec', 'bf', '5854'], true)) {
                self::invalid();
            }
            $offset = $stop;
        }
        if ($offset !== $end) {
            self::invalid();
        }

        return $offset;
    }

    private static function uint(string $value): int
    {
        if (strlen($value) < 1 || strlen($value) > 4) {
            self::invalid();
        }
        $number = 0;
        for ($i = 0; $i < strlen($value); ++$i) {
            $number = $number * 256 + ord($value[$i]);
        }

        return $number;
    }

    private static function child(string $audio, int $offset, int $end, string $wanted): ?string
    {
        for ($count = 0; $offset < $end && $count < 128; ++$count) {
            [$id, $start, $stop] = self::element($audio, $offset, $end);
            if ($stop === null) {
                self::invalid();
            }
            if ($id === $wanted) {
                return substr($audio, $start, $stop - $start);
            }
            $offset = $stop;
        }

        return null;
    }

    /** EBML variable-length ID and data size; unknown size is permitted only
     * for the streaming Segment/Cluster handled by the caller. */
    private static function element(string $audio, int $offset, int $end): array
    {
        $first = $offset;
        $idLength = self::length($audio, $offset, $end, 4);
        $id = bin2hex(substr($audio, $first, $idLength));
        $offset += $idLength;
        $sizeLength = self::length($audio, $offset, $end, 8);
        $firstByte = ord($audio[$offset]);
        $mask = 1 << (8 - $sizeLength);
        $value = $firstByte & ($mask - 1);
        $unknown = $value === $mask - 1;
        for ($i = 1; $i < $sizeLength; ++$i) {
            $byte = ord($audio[$offset + $i]);
            $unknown = $unknown && $byte === 255;
            $value = $value * 256 + $byte;
        }
        $start = $offset + $sizeLength;
        if (!$unknown && $value > $end - $start) {
            self::invalid();
        }

        return [$id, $start, $unknown ? null : $start + $value];
    }

    private static function length(string $audio, int $offset, int $end, int $max): int
    {
        if ($offset >= $end) {
            self::invalid();
        }
        $byte = ord($audio[$offset]);
        for ($length = 1; $length <= $max; ++$length) {
            if (($byte & (1 << (8 - $length))) !== 0 && $offset + $length <= $end) {
                return $length;
            }
        }
        self::invalid();
    }

    private static function invalid(): never
    {
        throw new ApiException(400, 'Ungültige Musikaufnahme.');
    }
}
