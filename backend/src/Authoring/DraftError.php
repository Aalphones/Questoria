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
    ) {
        parent::__construct($reason);
    }
}
