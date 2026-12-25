<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Sprungweiten in freien Kacheln, gerechnet mit denselben Zahlen wie `physics.ts` und `skills.ts` und mit
 * deren Regeln nachgemessen. Lauftempo, Absprung und Schwerkraft nur gemeinsam ändern.
 */
final class LevelReach
{
    /** Für den Weg zum Ziel, für alles andere, und was im Browser gerade noch geht. */
    public const SAFE = 0;
    public const FAIR = 1;
    public const POSSIBLE = 2;

    /** Womit die Figur vom Boden loskommt. */
    public const JUMP = 0;
    public const GLIDE = 1;
    public const SPRING = 2;
    public const SPRING_GLIDE = 3;
    public const UPDRAFT = 4;

    /** So viele freie Zeilen über dem Boden zählen, mehr nutzt auch die Markise nicht. */
    public const MAX_FREE = 9;
    /** Höchste Stufe je Absprung. */
    public const MAX_RISE = [3, 3, 6, 6, 0];

    private const RUN_SPEED = 6.5;
    private const GRAVITY = 44;
    /** Knapp unter 0,8, sonst zählte die Lücke mit, die nur auf den Punkt gelingt. */
    private const BODY_WIDTH = 0.7;
    private const BODY_HEIGHT = 1.4;
    private const LIFT_SPEED = [17, 17, 24, 24, 7];
    private const GLIDE_FALL_SPEED = 2.5;
    /** Halbe Breite des Körpers samt großzügiger Sammelfläche. */
    private const PICKUP_WIDTH = 0.85;
    private const PICKUP_MARGIN = 0.05;
    /** Der weiteste Sprung auf dem Weg zum Ziel. */
    private const SAFE_GAP = 3;

    /** @var array<string, int> */
    private static array $gaps = [];
    /** @var array<string, list<array{int, int}>> */
    private static array $arcs = [];

    /**
     * Weiteste Lücke, -1 heißt: so hoch geht es nicht.
     *
     * @param int $free freie Zeilen über dem Boden des Absprungs
     * @param int $rise so viel höher liegt das Ziel, tiefere sind negativ
     */
    public static function gap(int $lift, int $free, int $rise, int $class): int
    {
        return self::$gaps["$lift,$free,$rise,$class"] ??= self::measure($lift, $free, $rise, $class);
    }

    /**
     * Kacheln, die der Körper auf einem Sprung berühren kann.
     *
     * @return list<array{int, int}> Spalten in Flugrichtung und Zeilen nach oben, vom Absprung gezählt
     */
    public static function touched(int $lift, int $free, int $rise, int $distance): array
    {
        return self::$arcs["$lift,$free,$rise,$distance"] ??= self::arc($lift, $free, $rise, $distance);
    }

    /** So viele Zeilen über ihrer eigenen erreicht die Figur im Sprung auf der Stelle. */
    public static function overhead(int $lift, int $free): int
    {
        return min((int) floor(self::height($lift, $free) + self::BODY_HEIGHT - self::PICKUP_MARGIN), $free - 1);
    }

    private static function measure(int $lift, int $free, int $rise, int $class): int
    {
        if ($rise > self::MAX_RISE[$lift]) {
            return -1;
        }
        if ($lift === self::UPDRAFT) {
            // Oben aus dem Aufwind heraus geht es je Zeile, die es dabei hinabgeht, gut zwei Kacheln weit.
            return $class === self::POSSIBLE ? 3 + (int) floor(-$rise * 2.6) : 2 - 2 * $rise;
        }
        $height = self::height($lift, $free);
        if ($height < $rise) {
            return -1;
        }
        $limit = (int) floor(self::RUN_SPEED * self::airtime($lift, $height, $rise, false) + self::BODY_WIDTH);
        if ($lift === self::GLIDE || $lift === self::SPRING_GLIDE) {
            $glided = (int) floor(self::RUN_SPEED * self::airtime($lift, $height, $rise, true) + self::BODY_WIDTH);
            if ($class === self::POSSIBLE) {
                return max($limit, $glided) + 1;
            }
            $reserve = $lift === self::GLIDE ? 0 : 1;

            return max((int) floor($glided * 0.75) - $reserve, self::measure($lift - 1, $free, $rise, $class));
        }
        if ($class === self::POSSIBLE) {
            // Kurz hinter der Kante gelingt der Absprung noch.
            return $limit + 1;
        }
        $fair = $limit - ($lift === self::JUMP ? 1 : 2);

        return $class === self::SAFE ? min($fair, self::SAFE_GAP) : $fair;
    }

    /** Scheitel der Füße, unter einer niedrigen Decke stößt der Kopf vorher an. */
    private static function height(int $lift, int $free): float
    {
        return min(self::LIFT_SPEED[$lift] ** 2 / (2 * self::GRAVITY), $free - self::BODY_HEIGHT);
    }

    /** Sekunden bis zum Scheitel. */
    private static function ascent(int $lift, float $height): float
    {
        $speed = self::LIFT_SPEED[$lift];

        return ($speed - sqrt(max($speed ** 2 - 2 * self::GRAVITY * $height, 0))) / self::GRAVITY;
    }

    private static function airtime(int $lift, float $height, int $rise, bool $isGliding): float
    {
        $depth = $height - $rise;

        return self::ascent($lift, $height) + ($isGliding ? $depth / self::GLIDE_FALL_SPEED : sqrt(2 * $depth / self::GRAVITY));
    }

    private static function arc(int $lift, int $free, int $rise, int $distance): array
    {
        $highest = self::height($lift, $free);
        $lowest = in_array($lift, [self::SPRING, self::SPRING_GLIDE], true) ? $highest : min(max($rise, 0.6), $highest);
        $flights = in_array($lift, [self::GLIDE, self::SPRING_GLIDE, self::UPDRAFT], true) ? [false, true] : [false];
        $cells = [];
        for ($height = $lowest; $height <= $highest; $height += 0.3) {
            foreach ($flights as $isGliding) {
                foreach ([0.5, 0.9] as $from) {
                    foreach ([$distance + 0.1, $distance + 0.5] as $to) {
                        self::fly($cells, [$lift, $height, $rise, $isGliding], $from, $to);
                    }
                }
            }
        }

        return array_values($cells);
    }

    /** Ein Flug mit gleichmäßigem Tempo, in kleinen Schritten abgelesen. */
    private static function fly(array &$cells, array $flight, float $from, float $to): void
    {
        [$lift, $height, , $isGliding] = $flight;
        $time = self::airtime(...$flight);
        if ($to - $from > self::RUN_SPEED * $time) {
            return;
        }
        $ascent = self::ascent($lift, $height);
        $steps = (int) ceil($time / 0.04);
        for ($step = 0; $step <= $steps; ++$step) {
            $now = $time * $step / $steps;
            $sinking = $now - $ascent;
            $feet = match (true) {
                $sinking <= 0 => self::LIFT_SPEED[$lift] * $now - self::GRAVITY * $now ** 2 / 2,
                $isGliding => $height - self::GLIDE_FALL_SPEED * $sinking,
                default => $height - self::GRAVITY * $sinking ** 2 / 2,
            };
            $x = $from + ($to - $from) * $now / $time - 0.5;
            $top = (int) floor($feet + self::BODY_HEIGHT - self::PICKUP_MARGIN);
            for ($column = (int) ceil($x - self::PICKUP_WIDTH); $column <= $x + self::PICKUP_WIDTH; ++$column) {
                for ($row = (int) floor($feet + self::PICKUP_MARGIN); $row <= $top; ++$row) {
                    $cells["$column,$row"] = [$column, $row];
                }
            }
        }
    }
}
