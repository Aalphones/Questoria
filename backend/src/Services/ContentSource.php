<?php

declare(strict_types=1);

namespace App\Services;

/**
 * Woher Manifest, Inhalt und Medien einer Welt kommen: aus einem veröffentlichten Release
 * oder aus dem Paket einer Entwurfsvorschau. Die Auflösung von Welt, Mission, Event und
 * Medium steht einmal in `ContentReader`.
 */
interface ContentSource
{
    /** Das ungekürzte Manifest. Ein Quelle, die nichts liefern darf, wirft ApiException 404. */
    public function manifest(): array;

    /** Dateiinhalt mit geprüftem Hash, sonst ApiException 404. */
    public function read(string $file, string $digest): string;

    /** Medientyp einer Datei mit diesem Hash, sonst ApiException 404. */
    public function mime(string $file, string $digest): string;
}
