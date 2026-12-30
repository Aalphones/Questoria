<?php

declare(strict_types=1);

use App\Authoring\DraftError;
use App\Authoring\RoundRules;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($path)) {
            require $path;
        }
    }
});

// A style enum must never be treated as a reveal configuration.
$events = [
    ['type' => 'dialog', 'config' => ['presentation' => 'cinematic']],
    ['type' => 'storybook', 'config' => ['presentation' => 'cinematic']],
    ['type' => 'reward', 'config' => ['presentation' => 'booster']],
    ['type' => 'reward', 'config' => ['presentation' => 'chest']],
    ['type' => 'generate', 'config' => ['presentation' => ['trigger' => 'automatic']]],
    ['type' => 'reveal', 'config' => ['trigger' => 'automatic']],
];
RoundRules::check(['events' => $events], '/mission', []);
foreach ([['type' => 'generate', 'config' => ['presentation' => ['trigger' => 'delay']]],
    ['type' => 'reveal', 'config' => ['trigger' => 'delay']]] as $event) {
    try {
        RoundRules::check(['events' => [$event]], '/mission', []);
        throw new RuntimeException('Invalid delay accepted');
    } catch (DraftError $error) {
        if ($error->path !== '/mission/events/0/config' . ($event['type'] === 'generate' ? '/presentation' : '') . '/delay_ms') {
            throw $error;
        }
    }
}
echo "RoundRules: cinematic styles and legacy reveal/generate checks OK\n";
