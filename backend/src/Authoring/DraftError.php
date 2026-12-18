<?php

declare(strict_types=1);

namespace App\Authoring;

use DomainException;

final class DraftError extends DomainException
{
    public function __construct(
        string $reason,
        public readonly string $path,
        public readonly ?int $currentRevision = null,
        public readonly ?string $hint = null,
        /** Zusatzfelder der Fehlerantwort, etwa die Konfliktliste einer Übernahme. */
        public readonly array $details = [],
    ) {
        parent::__construct($reason);
    }
}
