<?php
declare(strict_types=1);

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;

// Validate the actual application schema and media-role scanner, no database.
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($path)) {
            require $path;
        }
    }
});

$line = ['position' => 'left', 'sprite' => 'bot.svg', 'name' => 'Nox', 'text' => 'Der Stern!'];
$classic = ['type' => 'dialog', 'config' => ['lines' => [$line]]];
$cinema = ['type' => 'dialog', 'config' => [
    'presentation' => 'cinematic', 'auto_advance' => true, 'subtitles' => 'brief',
    'background' => 'archiv.svg', 'lines' => [[...$line, 'audio_path' => 'nox.mp3',
        'subtitle' => 'Der Stern!', 'motion' => 'thoughtful', 'transition' => 'slide', 'linger_ms' => 500]],
]];
DefinitionSchema::check('dialog', $classic, '/dialog', 1);
DefinitionSchema::check('dialog', $classic, '/dialog', 2);
DefinitionSchema::check('dialog', $cinema, '/dialog', 2);
function rejected(array $value, int $version): void
{
    try {
        DefinitionSchema::check('dialog', $value, '/dialog', $version);
    } catch (DraftError) {
        return;
    }
    throw new RuntimeException('Unexpected valid definition');
}
rejected($cinema, 1);
foreach (['presentation' => 'hologram', 'auto_advance' => 1, 'subtitles' => 'tiny'] as $name => $value) {
    $invalid = $cinema;
    $invalid['config'][$name] = $value;
    rejected($invalid, 2);
}
foreach (['subtitle' => str_repeat('ä', 281), 'motion' => 'dance', 'transition' => 'teleport', 'linger_ms' => -1] as $name => $value) {
    $invalid = $cinema;
    $invalid['config']['lines'][0][$name] = $value;
    rejected($invalid, 2);
}
foreach (['dialog', 'mission'] as $kind) {
    $media = [];
    foreach (DraftValidator::media($cinema, '/dialog', $kind) as [, $id, $role]) {
        $media[$id] = $role;
    }
    if ($media !== ['archiv.svg' => 'background', 'bot.svg' => 'sprite', 'nox.mp3' => 'voice']) {
        throw new RuntimeException('Wrong media roles: ' . json_encode($media));
    }
}
echo "Cinematic V2: actual backend definitions + legacy v1/v2 + expected media roles passed.\n";
