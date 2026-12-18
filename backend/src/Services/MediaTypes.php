<?php

declare(strict_types=1);

namespace App\Services;

use App\Database\Connection;
use App\Exceptions\ApiException;

final class MediaTypes
{
    /** Medientyp eines fertigen Mediums der Welt, dessen Inhalt genau diesen Hash trägt. */
    public static function of(string $world, string $file, string $digest): string
    {
        $query = Connection::pdo()->prepare(
            "SELECT mime FROM world_assets WHERE world_id = ? AND asset_id = ? AND status = 'ready' AND sha256 = UNHEX(?)",
        );
        $query->execute([$world, $file, $digest]);

        return $query->fetchColumn() ?: throw new ApiException(404, 'Nicht gefunden');
    }
}
