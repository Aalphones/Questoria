<?php

declare(strict_types=1);

namespace App\Authoring;

use PDO;

/**
 * Wiederholte Aufrufe der Auftragswarteschlange liefern die erste Antwort. Der Aufrufer hält eine Transaktion offen
 * und hat die Zeile des Kontos gesperrt, sonst laufen zwei gleiche Aufrufe nebeneinander durch.
 */
final readonly class JobRequests
{
    public function __construct(private PDO $db, private int $user, private string $family)
    {
    }

    /** @param callable(): array $action */
    public function once(string $tool, array $args, callable $action): array
    {
        if (!isset($args['idempotency_key'])) {
            return $action();
        }
        $id = $args['idempotency_key'];
        if (trim($id) === '' || strlen($id) > 255) {
            throw new DraftError('invalid_key', '/idempotency_key');
        }
        $key = [$this->user, $this->family, $id];
        ksort($args);
        $hash = hash('sha256', json_encode([$tool, $args], JSON_THROW_ON_ERROR), true);
        $query = $this->db->prepare(
            'SELECT request_hash, response FROM job_requests WHERE user_id = ? AND family = ? AND idempotency_key = ?',
        );
        $query->execute($key);
        $previous = $query->fetch();
        if ($previous) {
            if ($previous['request_hash'] !== $hash) {
                throw new DraftError('key_reused', '/idempotency_key');
            }
            return json_decode($previous['response'], true, flags: JSON_THROW_ON_ERROR);
        }
        $result = $action();
        $response = json_encode($result, JSON_THROW_ON_ERROR);
        $this->db->prepare(
            'INSERT INTO job_requests (user_id, family, idempotency_key, request_hash, response, created_at)
             VALUES (?,?,?,?,?,UTC_TIMESTAMP())',
        )->execute([...$key, $hash, $response]);
        // Auch leere Abfragen sind wiederholbar, aber nur kurz aufzubewahren.
        if ($tool === 'claim_job' && $result['job_id'] === null) {
            $this->db->prepare(
                'DELETE FROM job_requests WHERE user_id = ? AND created_at < UTC_TIMESTAMP() - INTERVAL 1 DAY
                 AND response = ? LIMIT 50',
            )->execute([$this->user, $response]);
        }
        return $result;
    }
}
