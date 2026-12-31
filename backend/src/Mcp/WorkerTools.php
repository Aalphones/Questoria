<?php

declare(strict_types=1);

namespace App\Mcp;

use App\Auth\Scopes;
use App\Database\Connection;
use App\Development\WorkerTelemetry;

/** Der Worker meldet Fakten, der Betreiber liest dieselbe Übersicht wie im Browser. */
final readonly class WorkerTools
{
    public function __construct(private array $grant)
    {
    }

    /** @return list<Tool> */
    public function tools(): array
    {
        if (!Scopes::isOperator((int) $this->grant['user_id'])) {
            return [];
        }
        $enum = static fn (array $values): array => ['type' => 'string', 'enum' => $values];
        $integer = static fn (int $min, int $max): array => ['type' => 'integer', 'minimum' => $min, 'maximum' => $max];
        return [
            Tool::define(
                'get_worker_status',
                'Worker-Status lesen',
                'Nur für Betreiber: echte Polls/Heartbeats, beobachtete Claim-Filter, eigene Queue und bereinigte Ereignisse. '
                    . 'Unbekannte Fähigkeiten sind unbekannt, OAuth-Nutzung allein beweist keinen laufenden Worker. Keine Fernsteuerung.',
                [],
                [],
                'development:approve',
                'R',
                fn (): array => $this->service()->overview()
            ),
            Tool::define(
                'report_worker',
                'Worker-Ereignis melden',
                'Authentifizierter Desktop-Worker meldet ausschließlich feste Kategorien und Zahlen, keine Rohlogs oder Geheimnisse. '
                    . 'Verändert keine Aufträge oder Leihen. Ein Heartbeat während der Arbeit meldet Prozessaktivität.',
                [
                    'stage' => $enum(WorkerTelemetry::STAGES),
                    'platform' => $enum(WorkerTelemetry::PLATFORMS),
                    'backend' => $enum(['comfyui', 'unavailable']),
                    'version' => ['type' => 'string', 'pattern' => '^\d{1,4}\.\d{1,4}\.\d{1,4}$'],
                    'types' => ['type' => 'array', 'minItems' => 1, 'items' => $enum(['image', 'speech', 'scene_compile', 'music', 'sfx'])],
                    'models' => ['type' => 'array', 'minItems' => 1, 'items' => $enum(WorkerTelemetry::MODELS)],
                    'job_id' => ['type' => 'string'],
                    'max_pixels' => $integer(1, 2000000),
                    'batch' => $integer(1, 1),
                    'reference_images' => ['type' => 'boolean'],
                    'image_sizes' => ['type' => 'boolean'],
                    'region_edit_supported' => ['type' => 'boolean'],
                    'sprite_sheet_supported' => ['type' => 'boolean'],
                    'alpha' => ['type' => 'boolean'],
                    'speech_voices' => ['type' => 'array', 'maxItems' => 80, 'items' => ['type' => 'string', 'pattern' => '^[a-zA-Z0-9_]{1,32}$']],
                    'audio_music' => $enum(['available', 'disabled', 'audio_profile', 'audio_workflow_unavailable']),
                    'audio_sfx' => $enum(['available', 'disabled', 'audio_profile', 'audio_workflow_unavailable']),
                    'model' => $enum(WorkerTelemetry::MODELS),
                    'width' => $integer(1, 4096),
                    'height' => $integer(1, 4096),
                    'progress' => $integer(0, 100),
                    'duration_ms' => $integer(0, 86400000),
                    'code' => $enum(WorkerTelemetry::CODES),
                ],
                ['stage'],
                'jobs:work',
                'W',
                fn (array $args): array => $this->service()->report($this->grant, $args)
            ),
        ];
    }

    private function service(): WorkerTelemetry
    {
        return new WorkerTelemetry(Connection::pdo(), (int) $this->grant['user_id']);
    }
}
