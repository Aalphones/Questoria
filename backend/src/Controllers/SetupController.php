<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\Scopes;
use App\Database\Connection;
use App\Exceptions\ApiException;
use App\Http\JsonResponse;
use App\Http\RequestBody;
use App\Repositories\UserRepository;
use App\Validators\CreateUserValidator;

/**
 * Legt einen Account an — der einzige Weg zum ERSTEN Account.
 *
 * backend/bin/create-user.php braucht eine Datenbankverbindung von aussen, die
 * das Strato-Paket nicht hergibt (Port 3306 geschlossen, geprueft 17.08.2026),
 * und eine Kommandozeile gibt es dort auch nicht. Bliebe es dabei, koennte sich
 * nie jemand anmelden. Es gibt bewusst keinen Registrierungsweg in der
 * Oberflaeche (Critical Rule 6) — dieser Endpunkt ersetzt ihn nicht, er ist das
 * Betreiber-Werkzeug mit eigenem Token.
 */
final class SetupController
{
    public function createUser(): never
    {
        // Gleiches Muster wie MigrateController und api-bridge/diag.php:
        // falsches oder fehlendes Token antwortet 404, nicht 401 — kein Scan
        // soll den Endpunkt ueberhaupt als vorhanden erkennen.
        $expectedToken = $_ENV['SETUP_TOKEN'] ?? '';
        $providedToken = $_SERVER['HTTP_X_SETUP_TOKEN'] ?? '';

        if ($expectedToken === '' || !hash_equals($expectedToken, $providedToken)) {
            throw new ApiException(404, 'Not Found');
        }

        $users = new UserRepository();
        $user = $users->transaction(function () use ($users) {
            $db = Connection::pdo();
            // Die erste Migrationszeile existiert auch vor dem ersten Konto und serialisiert parallele Aufrufe.
            $db->query('SELECT id FROM schema_migrations ORDER BY id LIMIT 1 FOR UPDATE')->fetchColumn();
            if ($db->query('SELECT 1 FROM users LIMIT 1')->fetchColumn()) {
                throw new ApiException(404, 'Not Found');
            }
            $data = (new CreateUserValidator())->validate(RequestBody::json());
            $id = $users->createAccount(['role' => Scopes::AUTHOR] + $data);
            return ['id' => $id, 'username' => $data['username'], 'role' => Scopes::AUTHOR];
        });
        JsonResponse::send(201, ['user' => $user]);
    }
}
