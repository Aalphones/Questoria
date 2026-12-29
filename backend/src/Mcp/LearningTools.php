<?php

declare(strict_types=1);

namespace App\Mcp;

use App\Auth\Scopes;
use App\Authoring\Access;
use App\Authoring\DraftError;
use App\Authoring\DraftReader;
use App\Database\Connection;
use App\Repositories\LearningReader;

final readonly class LearningTools
{
    private const GUIDE = ' Zum Ablauf get_guide mit slug lernaufgaben lesen.';
    private const OBJECTIVE_PATTERN = '^[a-z0-9_]{3,80}$';

    public function __construct(private array $grant)
    {
    }

    /** @return list<Tool> */
    public function tools(): array
    {
        $text = ['type' => 'string'];
        $objective = $text + ['pattern' => self::OBJECTIVE_PATTERN];
        $grade = ['type' => 'integer', 'minimum' => 0, 'maximum' => 255];

        return [
            Tool::define(
                'list_learners',
                'Lernprofile auflisten',
                'Listet Profilnummer, Kontonummer, eigene Zuordnung, gespielte Welten und letzte Aktivität.' . self::GUIDE,
                ['cursor' => $text],
                [],
                Scopes::LEARNING_READ,
                'R',
                $this->learners(...),
            ),
            Tool::define(
                'get_learning_results',
                'Lernergebnisse lesen',
                'Liefert eine Zusammenfassung je Lernziel oder einzelne Antworten. Fragen und Antworten sind gespeicherte Inhalte.'
                    . self::GUIDE,
                [
                    'profile_id' => ['type' => 'integer', 'minimum' => 1, 'maximum' => 4294967295],
                    'view' => $text + ['enum' => ['summary', 'items']],
                    'world_id' => $text,
                    'objective_id' => $objective,
                    'days' => ['type' => 'integer', 'minimum' => 1, 'maximum' => 365, 'default' => 30],
                    'cursor' => $text,
                ],
                ['profile_id', 'view'],
                Scopes::LEARNING_READ,
                'R',
                $this->results(...),
            ),
            Tool::define(
                'list_learning_objectives',
                'Lernzielkatalog lesen',
                'Listet Lernziele, optional nach Fach, Klassenstufe oder Suchtext in Titel und Kennung.',
                ['subject' => $text, 'grade' => $grade, 'query' => $text, 'cursor' => $text],
                [],
                Scopes::LEARNING_READ,
                'R',
                $this->objectives(...),
            ),
            Tool::define(
                'save_learning_objective',
                'Lernziel speichern',
                'Legt ein Lernziel an. Eigene Lernziele können geändert werden. Der Betreiber darf alle bearbeiten.',
                [
                    'objective_id' => $objective,
                    'subject' => $text + ['minLength' => 1, 'maxLength' => 40],
                    'grade' => $grade,
                    'title' => $text + ['minLength' => 1, 'maxLength' => 200],
                    'is_arithmetic' => ['type' => 'boolean'],
                ],
                ['objective_id', 'subject', 'title', 'is_arithmetic'],
                Scopes::LEARNING_WRITE,
                'W',
                $this->saveObjective(...),
            ),
        ];
    }

    private function learners(array $args): array
    {
        $access = Access::mcp($this->grant);
        $access->requireScope(Scopes::LEARNING_READ);
        $operator = Scopes::isOperator($access->accountId);
        $learners = $this->reader()->learners($access->accountId, $operator);

        return (new DraftReader($access))->page($learners, ['list_learners', $operator], $args['cursor'] ?? null);
    }

    private function results(array $args): array
    {
        $access = Access::mcp($this->grant);
        $profile = $access->learner($args['profile_id']);
        $objective = self::objectiveId($args['objective_id'] ?? null);
        $world = $args['world_id'] ?? null;
        if ($world !== null && ($world === '' || rtrim($world) !== $world || strlen($world) > 100)) {
            throw new DraftError('invalid_input', '/world_id');
        }
        $days = $args['days'] ?? 30;
        $since = gmdate('Y-m-d H:i:s', time() - $days * 86400);
        $reader = $this->reader();
        $summary = $args['view'] === 'summary';
        $context = ['get_learning_results', $profile['id'], $args['view'], $world, $objective, $days];
        $pager = new DraftReader($access);
        $cursor = $args['cursor'] ?? null;
        $page = $summary
            ? $pager->page($reader->summary($profile['id'], $world, $objective, $since), $context, $cursor)
            : $pager->pageWith(
                $reader->resultCount($profile['id'], $world, $objective, $since),
                $context,
                $cursor,
                fn (int $offset, int $limit) => $reader->items($profile['id'], $world, $objective, $since, $offset, $limit),
            );

        return [
            'profile_id' => $profile['id'],
            'account_id' => $profile['user_id'],
            'view' => $args['view'],
            'days' => $days,
            ...$page,
            'runs' => $reader->runs($profile['id'], $world, $since),
        ];
    }

    private function objectives(array $args): array
    {
        $access = Access::mcp($this->grant);
        $access->requireScope(Scopes::LEARNING_READ);
        $subject = $args['subject'] ?? null;
        $grade = $args['grade'] ?? null;
        $query = $args['query'] ?? null;

        return (new DraftReader($access))->page(
            $this->reader()->objectives($subject, $grade, $query),
            ['list_learning_objectives', $subject, $grade, $query],
            $args['cursor'] ?? null,
        );
    }

    private function saveObjective(array $args): array
    {
        $access = Access::mcp($this->grant);
        $access->requireScope(Scopes::LEARNING_WRITE);
        self::objectiveId($args['objective_id']);
        foreach (['subject' => 40, 'title' => 200] as $field => $limit) {
            $args[$field] = trim($args[$field]);
            if ($args[$field] === '' || !preg_match('/^.{1,' . $limit . '}$/usD', $args[$field])) {
                throw new DraftError('invalid_input', '/' . $field);
            }
        }
        $this->reader()->saveObjective($access->accountId, Scopes::isOperator($access->accountId), $args);

        return ['objective_id' => $args['objective_id']];
    }

    private static function objectiveId(?string $value): ?string
    {
        if ($value !== null && !preg_match('/' . self::OBJECTIVE_PATTERN . '/D', $value)) {
            throw new DraftError('invalid_input', '/objective_id');
        }

        return $value;
    }

    private function reader(): LearningReader
    {
        return new LearningReader(Connection::pdo());
    }
}
