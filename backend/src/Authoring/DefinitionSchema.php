<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Mcp\ContentSchemaCatalog;
use App\Scene\Generators;
use stdClass;

// Nur die Schlüsselwörter der lokalen Kataloge. Keine externen $ref auflösen.
final readonly class DefinitionSchema
{
    private function __construct(private stdClass $defs)
    {
    }

    public static function version(array $world, string $path): int
    {
        if (!array_key_exists('schema_version', $world)) {
            return 1;
        }
        if ($world['schema_version'] !== 2 || !in_array(2, ContentSchemaCatalog::versions(), true)) {
            throw new DraftError('unsupported_version', "$path/schema_version");
        }
        return 2;
    }

    public static function check(string $kind, array $definition, string $path, int $version = 1): void
    {
        $entry = ContentSchemaCatalog::describe($kind, $version);
        if (!isset($entry['schema'])) {
            throw new DraftError('unknown_kind', dirname($path) . '/kind', hint: 'Art und Version mit get_capabilities abgleichen.');
        }
        $defs = $entry['schema']->{'$defs'};
        try {
            self::validate($defs, $kind, $definition, $path);
            if ($kind === 'motion') {
                MotionRules::check($definition, $path);
            }
            if ($kind === DataPools::KIND) {
                DataPools::check($definition, $path);
            }
        } catch (DraftError $error) {
            $pointer = preg_replace('~/[0-9]+(?=/|$)~', '/*', substr($error->path, strlen($path)));
            if ($kind === DataPools::KIND) {
                // Freie Daten haben keine festen Unterfelder. Die Regel steht am Feld selbst.
                $pointer = preg_replace('~^(/entries/\*/(?:value|metadata))/.+$~D', '$1', $pointer);
            }
            $hint = $entry['reference_rules']->$pointer ?? "Feld mit get_schema($kind, $version) abgleichen.";
            throw new DraftError($error->getMessage(), $error->path, hint: $hint);
        }
        if ($kind === 'generator_preset') {
            Generators::validate($definition['params'], "$path/params");
        }
    }

    public static function validate(stdClass $defs, string $kind, array $definition, string $path): void
    {
        $error = (new self($defs))->failure($defs->$kind, $definition, $path);
        if ($error !== null) {
            throw new DraftError('invalid_definition', $error);
        }
    }

    private function failure(stdClass|bool $rule, mixed $value, string $path): ?string
    {
        if (is_bool($rule)) {
            return $rule ? null : $path;
        }
        if (isset($rule->{'$ref'})) {
            $name = substr($rule->{'$ref'}, strlen('#/$defs/'));
            $error = $this->failure($this->defs->$name, $value, $path);
            if ($error !== null) {
                return $error;
            }
        }
        // PHP kennt {} und [] nicht auseinander. Teilregeln ohne type mit required meinen ein Objekt.
        $object = is_array($value) && (!array_is_list($value) || ($value === []
            && ($rule->type ?? (isset($rule->required) ? 'object' : '')) === 'object'));
        $valid = match ($rule->type ?? null) {
            null => true,
            'null' => $value === null,
            'object' => $object,
            'array' => is_array($value) && !$object,
            'string' => is_string($value),
            'boolean' => is_bool($value),
            'integer' => is_int($value) || (is_float($value) && floor($value) === $value),
            'number' => is_int($value) || is_float($value),
        };
        $constant = $rule->const ?? null;
        if ($constant instanceof stdClass && $object) {
            $constant = (array) $constant;
            ksort($constant);
            ksort($value);
        }
        if (!$valid || (isset($rule->const) && $constant !== $value)
            || (isset($rule->enum) && !in_array($value, $rule->enum, true))) {
            return $path;
        }
        if (is_string($value) && (mb_strlen($value) < ($rule->minLength ?? 0)
            || (isset($rule->pattern) && !preg_match('~' . $rule->pattern . '~uD', $value)))) {
            return $path;
        }
        if ((is_int($value) || is_float($value)) && ($value < ($rule->minimum ?? -INF)
            || $value > ($rule->maximum ?? INF) || $value <= ($rule->exclusiveMinimum ?? -INF))) {
            return $path;
        }
        if (isset($rule->not) && $this->failure($rule->not, $value, $path) === null) {
            return $path;
        }
        if (isset($rule->if)) {
            $branch = $this->failure($rule->if, $value, $path) === null ? 'then' : 'else';
            if (($error = $this->failure($rule->$branch ?? true, $value, $path)) !== null) {
                return $error;
            }
        }
        foreach ($rule->allOf ?? [] as $part) {
            if (($error = $this->failure($part, $value, $path)) !== null) {
                return $error;
            }
        }
        foreach (['oneOf', 'anyOf'] as $mode) {
            if (!isset($rule->$mode)) {
                continue;
            }
            $hits = 0;
            $deepest = $path;
            foreach ($rule->$mode as $part) {
                $error = $this->failure($part, $value, $path);
                if ($error === null) {
                    ++$hits;
                } elseif (strlen($error) > strlen($deepest)) {
                    $deepest = $error;
                }
            }
            if (!$hits || ($mode === 'oneOf' && $hits !== 1)) {
                return $hits ? $path : $deepest;
            }
        }
        if (!is_array($value)) {
            return null;
        }
        if (!$object) {
            if (count($value) < ($rule->minItems ?? 0) || count($value) > ($rule->maxItems ?? INF)) {
                return $path;
            }
            foreach ($value as $i => $item) {
                $child = $rule->prefixItems[$i] ?? $rule->items ?? true;
                if (($error = $this->failure($child, $item, "$path/$i")) !== null) {
                    return $error;
                }
            }
            return null;
        }
        if (count($value) < ($rule->minProperties ?? 0)) {
            return $path;
        }
        $required = $rule->required ?? [];
        foreach ($rule->dependentRequired ?? [] as $key => $names) {
            if (array_key_exists($key, $value)) {
                array_push($required, ...$names);
            }
        }
        foreach ($required as $key) {
            if (!array_key_exists($key, $value)) {
                return "$path/$key";
            }
        }
        foreach ($value as $key => $item) {
            $pointer = $path . '/' . strtr((string) $key, ['~' => '~0', '/' => '~1']);
            $child = $rule->properties->$key ?? $rule->additionalProperties ?? true;
            $error = $this->failure($rule->propertyNames ?? true, (string) $key, $pointer)
                ?? $this->failure($child, $item, $pointer);
            if ($error !== null) {
                return $error;
            }
        }
        return null;
    }
}
