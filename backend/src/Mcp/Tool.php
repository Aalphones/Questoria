<?php

declare(strict_types=1);

namespace App\Mcp;

use App\Auth\Scopes;
use Closure;
use LogicException;

/** Ein MCP-Tool; die Registry ist die einzige Quelle für `tools/list` und die Scope-Prüfung. */
final readonly class Tool
{
    private const REQUIRED_ANNOTATIONS = ['title', 'readOnlyHint', 'destructiveHint', 'idempotentHint', 'openWorldHint'];

    /**
     * @param array<string, mixed> $inputSchema JSON-Schema-Objekt
     * @param array<string, mixed> $annotations title + die vier Hints, alle Pflicht
     * @param Closure(array<string, mixed>): array $handler
     * @param array<string, mixed> $meta `_meta` in `tools/list`, etwa `openai/fileParams`; leer = kein `_meta`
     * @param ?string $alternativeScope öffnet das Tool ebenfalls; welcher Aufruf welches Recht braucht, prüft dann der Handler
     */
    public function __construct(
        public string $name,
        public string $title,
        public string $description,
        public array $inputSchema,
        public array $annotations,
        public string $scope,
        public Closure $handler,
        public array $meta = [],
        public ?string $alternativeScope = null
    ) {
        foreach ($this->scopes() as $known) {
            if (!in_array($known, Scopes::ALL, true)) {
                throw new LogicException(sprintf('Tool %s: unbekannter Scope „%s“.', $name, $known));
            }
        }
        foreach (self::REQUIRED_ANNOTATIONS as $key) {
            if (!array_key_exists($key, $annotations)) {
                throw new LogicException(sprintf('Tool %s: Annotation „%s“ fehlt.', $name, $key));
            }
        }
        if (($inputSchema['type'] ?? null) !== 'object') {
            throw new LogicException(sprintf('Tool %s: inputSchema muss ein Objekt-Schema sein.', $name));
        }
    }

    /**
     * Werkzeug, das ein Feld `idempotency_key` wiederholbar macht und dessen Antwort `ok` bekommt.
     *
     * @param array<string, array> $fields Schema je Parameter
     * @param list<string> $required
     */
    public static function define(
        string $name,
        string $title,
        string $description,
        array $fields,
        array $required,
        string $scope,
        string $flags,
        Closure $handler,
    ): self {
        $schema = Schema::object($fields);
        $schema['required'] = $required;
        $annotations = self::annotations($title, $flags);
        if (isset($fields['idempotency_key'])) {
            $annotations['idempotentHint'] = true;
        }
        return new self(
            $name,
            $title,
            $description,
            $schema,
            $annotations,
            $scope,
            static fn (array $args): array => ['ok' => true] + $handler($args),
        );
    }

    /** @return list<string> */
    private function scopes(): array
    {
        return array_filter([$this->scope, $this->alternativeScope]);
    }

    /** @param list<string> $granted */
    public function isAllowed(array $granted): bool
    {
        return array_intersect($this->scopes(), $granted) !== [];
    }

    /**
     * Annotationen nach Kürzel des Katalogs: R lesend, W schreibend, D zerstörend, O offene Welt.
     *
     * @return array<string, mixed>
     */
    public static function annotations(string $title, string $flags): array
    {
        $isReadOnly = str_contains($flags, 'R');

        return [
            'title' => $title,
            'readOnlyHint' => $isReadOnly,
            'destructiveHint' => str_contains($flags, 'D'),
            'idempotentHint' => $isReadOnly,
            'openWorldHint' => str_contains($flags, 'O'),
        ];
    }

    /** @return array<string, mixed> */
    public function describe(): array
    {
        $description = [
            'name' => $this->name,
            'title' => $this->title,
            'description' => $this->description,
            'inputSchema' => $this->inputSchema,
            'annotations' => $this->annotations,
            'outputSchema' => ['type' => 'object', 'required' => ['ok'], 'properties' => [
                'ok' => ['type' => 'boolean'], 'code' => ['type' => 'string'], 'path' => ['type' => 'string'],
                'hint' => ['type' => 'string'], 'message' => ['type' => 'string'], 'current_revision' => ['type' => 'integer'],
                'current_guide_revision' => ['type' => 'integer'],
                ...AuthorTools::outputs($this->name),
            ]],
        ];
        if ($this->meta !== []) {
            $description['_meta'] = $this->meta;
        }

        return $description;
    }
}
