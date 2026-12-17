<?php

declare(strict_types=1);

namespace App\Services;

use PDO;

/**
 * Schreibt die ganze Datenbank als SQL-Text in eine Senke, Stueck fuer Stueck.
 * Ohne Kommandozeile auf dem Server gibt es kein mysqldump, deshalb baut das
 * dieser Dienst nach: DROP/CREATE je Tabelle und INSERT-Bloecke zu je 500 Zeilen.
 * Die Zeilen werden ungepuffert gelesen, damit eine grosse Tabelle nicht im
 * Speicher liegt.
 */
final class DatabaseDump
{
    public const END_MARKER = '-- questoria-backup-ende';

    private const ROWS_PER_INSERT = 500;

    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @param callable(string): void $write
     * @return int Anzahl der Tabellen
     */
    public function write(callable $write): int
    {
        $this->pdo->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, false);

        // Eine Momentaufnahme ueber alle Tabellen: ohne sie koennten sich
        // Eltern- und Kindzeilen waehrend des Abzugs gegeneinander verschieben.
        $this->pdo->exec('START TRANSACTION WITH CONSISTENT SNAPSHOT');
        $this->pdo->exec("SET time_zone = '+00:00'");

        $tables = $this->tableNames();

        $write('-- Questoria Datenbank-Abzug ' . gmdate('Y-m-d\TH:i:s\Z') . "\n");
        $write("SET NAMES utf8mb4;\nSET time_zone = '+00:00';\nSET FOREIGN_KEY_CHECKS=0;\n\n");

        foreach ($tables as $table) {
            $this->writeTable($table, $write);
        }

        $write("SET FOREIGN_KEY_CHECKS=1;\n" . self::END_MARKER . "\n");
        $this->pdo->exec('ROLLBACK');

        return count($tables);
    }

    /** @return list<string> */
    private function tableNames(): array
    {
        $names = [];

        // Nur echte Tabellen: Sichten haben keine eigenen Daten.
        foreach ($this->pdo->query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")->fetchAll(PDO::FETCH_NUM) as $row) {
            $names[] = (string) $row[0];
        }

        return $names;
    }

    private function writeTable(string $table, callable $write): void
    {
        $quotedTable = $this->identifier($table);

        $create = $this->pdo->query('SHOW CREATE TABLE ' . $quotedTable)->fetch(PDO::FETCH_NUM);
        $write('DROP TABLE IF EXISTS ' . $quotedTable . ";\n" . $create[1] . ";\n\n");

        $columnNames = [];
        $binaryColumns = [];

        foreach ($this->pdo->query('SHOW COLUMNS FROM ' . $quotedTable)->fetchAll() as $column) {
            // Berechnete Spalten fuellt der Server selbst, ein INSERT darauf scheitert.
            // "DEFAULT_GENERATED" (Vorgabe wie CURRENT_TIMESTAMP) ist etwas anderes
            // und muss mitgesichert werden.
            if (preg_match('/(virtual|stored) generated/i', (string) $column['Extra']) === 1) {
                continue;
            }

            $columnNames[] = $this->identifier((string) $column['Field']);
            $binaryColumns[] = preg_match('/(binary|blob)/i', (string) $column['Type']) === 1;
        }

        if ($columnNames === []) {
            return;
        }

        $columnList = implode(', ', $columnNames);
        $statement = $this->pdo->query('SELECT ' . $columnList . ' FROM ' . $quotedTable);
        $rows = [];

        $flush = function () use (&$rows, $quotedTable, $columnList, $write): void {
            if ($rows === []) {
                return;
            }

            $write('INSERT INTO ' . $quotedTable . ' (' . $columnList . ") VALUES\n" . implode(",\n", $rows) . ";\n");
            $rows = [];
        };

        while (($row = $statement->fetch(PDO::FETCH_NUM)) !== false) {
            $values = [];

            foreach ($row as $position => $value) {
                $values[] = $this->literal($value, $binaryColumns[$position]);
            }

            $rows[] = '(' . implode(',', $values) . ')';

            if (count($rows) >= self::ROWS_PER_INSERT) {
                $flush();
            }
        }

        $statement->closeCursor();
        $flush();
        $write("\n");
    }

    private function literal(mixed $value, bool $binary): string
    {
        if ($value === null) {
            return 'NULL';
        }

        $text = (string) $value;

        if ($binary) {
            return $text === '' ? "''" : '0x' . bin2hex($text);
        }

        return $this->pdo->quote($text);
    }

    private function identifier(string $name): string
    {
        return '`' . str_replace('`', '``', $name) . '`';
    }
}
