<?php

declare(strict_types=1);

namespace App\Auth;

use PDO;

final class Audit
{
    private const PAGE = 50;

    /** Gilt für die laufende Anfrage, damit kein Fachaufruf die Herkunft durchreichen muss. */
    private static string $source = 'browser';

    public function __construct(private readonly PDO $pdo)
    {
    }

    public static function fromMcp(): void
    {
        self::$source = 'mcp';
    }

    public function record(?int $userId, string $action, string $target, ?string $reason = null): void
    {
        $this->pdo->prepare('INSERT INTO audit_log (user_id, action, target, reason, source) VALUES (?, ?, ?, ?, ?)')
            ->execute([$userId, $action, $target, $reason, self::$source]);
    }

    /**
     * Neueste zuerst. `created_at` ist Ortszeit des Datenbankservers, `source` fehlt bei Einträgen vor Migration 046.
     *
     * @return array{items: list<array>, next_cursor: ?string}
     */
    public function list(?int $userId, ?string $action, ?int $before): array
    {
        $where = [];
        $params = [];
        foreach (['a.user_id = ?' => $userId, 'a.action = ?' => $action, 'a.id < ?' => $before] as $condition => $value) {
            if ($value !== null) {
                $where[] = $condition;
                $params[] = $value;
            }
        }
        $query = $this->pdo->prepare(
            'SELECT a.id, CAST(a.user_id AS CHAR) AS account_id, u.username, a.action, a.target, a.reason, a.source,
             DATE_FORMAT(a.created_at, \'%Y-%m-%d %H:%i:%s\') AS created_at
             FROM audit_log a LEFT JOIN users u ON u.id = a.user_id'
            . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
            . ' ORDER BY a.id DESC LIMIT ' . (self::PAGE + 1),
        );
        $query->execute($params);
        $rows = $query->fetchAll();
        $items = array_slice($rows, 0, self::PAGE);
        return ['items' => $items, 'next_cursor' => count($rows) > self::PAGE ? (string) end($items)['id'] : null];
    }
}
