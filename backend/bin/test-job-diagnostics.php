<?php

declare(strict_types=1);

use App\Authoring\DraftError;
use App\Authoring\JobDiagnostics;
use App\Mcp\ToolResult;
use App\Mcp\WorkerTools;

// Standalone probe, no live database, private images or OAuth credentials.
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        require dirname(__DIR__) . '/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
    }
});
function expect(bool $value): void
{
    if (!$value) {
        throw new RuntimeException('Unexpected result');
    }
}
function reject(callable $fn): void
{
    try {
        $fn();
    } catch (DraftError) {
        return;
    }
    throw new RuntimeException('Invalid diagnostic accepted');
}
function chunk(string $type, string $data): string
{
    return pack('N', strlen($data)) . $type . $data . hash('crc32b', $type . $data, true);
}
function png(int $width = 1, int $height = 1): string
{
    return "\x89PNG\r\n\x1a\n" . chunk('IHDR', pack('NNCCCCC', $width, $height, 8, 2, 0, 0, 0))
        . chunk('IDAT', gzcompress("\x00\x00\x00\x00")) . chunk('IEND', '');
}
$raw = png();
$hash = hash('sha256', $raw);
JobDiagnostics::verifyImage($raw, $hash);
$row = ['received_bytes' => 0, 'total_bytes' => null, 'sha256' => null];
$args = ['offset' => 0, 'total_bytes' => strlen($raw), 'sha256' => $hash, 'content_base64' => base64_encode($raw)];
expect(JobDiagnostics::decodeChunk($args, $row) === $raw);
foreach ([['offset' => 1], ['total_bytes' => 8388609], ['total_bytes' => 1000], ['sha256' => 'no'], ['content_base64' => 'invalid'],
    ['content_base64' => base64_encode('not PNG')]] as $bad) {
    reject(fn () => JobDiagnostics::decodeChunk(array_replace($args, $bad), $row));
}
reject(fn () => JobDiagnostics::verifyImage($raw, str_repeat('0', 64)));
foreach ([png(2001, 1000), substr($raw, 0, -12), substr_replace($raw, 'A', 45, 1)] as $bad) {
    reject(fn () => JobDiagnostics::verifyImage($bad, hash('sha256', $bad)));
}
// Accept exactly one full chunk before the final one; request remains below 512 KiB.
$first = $raw . str_repeat('x', JobDiagnostics::CHUNK_BYTES - strlen($raw));
$large = array_replace($args, ['total_bytes' => strlen($first) + 10, 'content_base64' => base64_encode($first)]);
expect(JobDiagnostics::decodeChunk($large, $row) === $first);
expect(strlen(json_encode($large)) < 524288);
$second = array_replace($large, ['offset' => strlen($first), 'content_base64' => base64_encode(str_repeat('x', 10))]);
$partial = ['received_bytes' => strlen($first), 'total_bytes' => $large['total_bytes'], 'sha256' => $hash];
expect(JobDiagnostics::decodeChunk($second, $partial) === str_repeat('x', 10));
reject(fn () => JobDiagnostics::decodeChunk(array_replace($second, ['sha256' => str_repeat('1', 64)]), $partial));
reject(fn () => JobDiagnostics::decodeChunk($large, $partial));
$_ENV['OPERATOR_USER_IDS'] = '7';
expect((new WorkerTools(['user_id' => 8]))->tools() === []);
$tools = array_column((new WorkerTools(['user_id' => 7]))->tools(), null, 'name');
foreach (['request_job_diagnostic', 'get_job_diagnostic'] as $name) {
    expect($tools[$name]->isAllowed(['development:approve']) && !$tools[$name]->isAllowed(['jobs:work']));
}
foreach (['claim_job_diagnostic', 'append_job_diagnostic'] as $name) {
    expect($tools[$name]->isAllowed(['jobs:work']) && !$tools[$name]->isAllowed(['content:read']));
}
$wrapped = ToolResult::wrap(['ok' => true, '_content' => [['type' => 'image', 'mimeType' => 'image/png', 'data' => base64_encode($raw)]]]);
expect(base64_decode($wrapped['content'][1]['data']) === $raw && !isset($wrapped['structuredContent']['_content']));
echo "Diagnostic validation, scope, native image and chunk limits OK\n";
