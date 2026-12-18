<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Scopes;
use DomainException;

final readonly class LocalPreview
{
    private Releases $releases;

    public function __construct(Access $access)
    {
        if (!Scopes::local()) {
            throw new DomainException('forbidden');
        }
        $access->requireScope(Scopes::READ);
        $access->requireScope('preview:read');
        $this->releases = new Releases($access);
    }

    public function export(string $draft, int $revision, string $hash): array
    {
        return array_intersect_key($this->releases->package($draft, $revision, $hash), ['package_id' => 1, 'manifest' => 1]);
    }

    public function activate(string $package, ?string $expected, bool $reset = false): array
    {
        if (PHP_SAPI !== 'cli') {
            throw new DomainException('not_found');
        }
        return $this->releases->activate($package, $expected, $reset);
    }
}
