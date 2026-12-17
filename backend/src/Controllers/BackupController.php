<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Database\Connection;
use App\Exceptions\ApiException;
use App\Services\DatabaseDump;
use Throwable;

final class BackupController
{
    private const CHUNK_BYTES = 65536;

    // Gleiches Muster wie MigrateController: falsches oder fehlendes Token
    // antwortet mit 404, damit kein Scan den Endpunkt als vorhanden erkennt.
    public function database(): never
    {
        $expectedToken = $_ENV['BACKUP_TOKEN'] ?? '';
        $providedToken = $_SERVER['HTTP_X_BACKUP_TOKEN'] ?? '';

        if ($expectedToken === '' || !hash_equals($expectedToken, $providedToken)) {
            throw new ApiException(404, 'Not Found');
        }

        // Der Abzug kann laenger dauern als das Standardlimit; ein Server, der
        // das Setzen verbietet, laeuft trotzdem weiter.
        @set_time_limit(0);

        while (ob_get_level() > 0) {
            ob_end_clean();
        }

        header('Content-Type: application/gzip');
        header('Content-Disposition: attachment; filename="questoria-db.sql.gz"');
        header('Cache-Control: no-store');

        $compressor = deflate_init(ZLIB_ENCODING_GZIP);
        $pending = '';

        $emit = static function (string $data) use ($compressor): void {
            echo deflate_add($compressor, $data, ZLIB_NO_FLUSH);
            flush();
        };

        try {
            (new DatabaseDump(Connection::pdo()))->write(
                static function (string $sql) use (&$pending, $emit): void {
                    $pending .= $sql;

                    if (strlen($pending) >= self::CHUNK_BYTES) {
                        $emit($pending);
                        $pending = '';
                    }
                },
            );
        } catch (Throwable $failure) {
            // Der Statuscode ist schon raus. Ein abgebrochener Strom hat kein
            // Ende-Zeichen und kein gueltiges gzip-Ende, der Abruf erkennt ihn daran.
            error_log('Backup abgebrochen: ' . $failure::class . ': ' . $failure->getMessage());

            exit;
        }

        echo deflate_add($compressor, $pending, ZLIB_FINISH);

        exit;
    }
}
