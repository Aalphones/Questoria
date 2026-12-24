<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Lesbarkeit eines Weltkleids. Die Schriftfarbe wählt das Frontend je Fläche selbst, deshalb muss auf jeder
 * Fläche mindestens eine der beiden Schriftfarben lesbar sein.
 */
final class LookRules
{
    /** Dieselben Schriftfarben und dieselbe Schwelle nutzt `world-look.rules.ts`, nur gemeinsam ändern. */
    private const DARK_INK = '#14202c';
    private const LIGHT_INK = '#fbf4e6';
    private const MINIMUM_CONTRAST = 4.5;

    private const SURFACES = ['ground', 'surface', 'primary', 'paper'];

    /**
     * @param array<string, string> $look nach dem Schema geprüftes Weltkleid
     * @return list<DraftError> ein Fehler je Fläche ohne lesbare Schrift
     */
    public static function check(array $look, string $path): array
    {
        $errors = [];
        foreach (self::SURFACES as $surface) {
            $contrast = max(self::contrast($look[$surface], self::DARK_INK), self::contrast($look[$surface], self::LIGHT_INK));
            if ($contrast < self::MINIMUM_CONTRAST) {
                // Abgerundet, damit ein knapp verfehlter Wert nicht als erreichte 4,5 erscheint.
                $reached = number_format(floor($contrast * 100) / 100, 2, ',', '');
                $errors[] = new DraftError(
                    'low_contrast',
                    "$path/$surface",
                    hint: "Schrift erreicht hier nur den Kontrast $reached statt mindestens 4,5. Farbe deutlich heller oder dunkler wählen.",
                );
            }
        }

        return $errors;
    }

    private static function contrast(string $first, string $second): float
    {
        $firstLight = self::luminance($first);
        $secondLight = self::luminance($second);

        return (max($firstLight, $secondLight) + 0.05) / (min($firstLight, $secondLight) + 0.05);
    }

    /** Relative Leuchtdichte nach WCAG 2. */
    private static function luminance(string $color): float
    {
        [$red, $green, $blue] = array_map(
            static function (string $channel): float {
                $share = hexdec($channel) / 255;
                if ($share <= 0.04045) {
                    return $share / 12.92;
                }

                return (($share + 0.055) / 1.055) ** 2.4;
            },
            str_split(substr($color, 1), 2),
        );

        return 0.2126 * $red + 0.7152 * $green + 0.0722 * $blue;
    }
}
