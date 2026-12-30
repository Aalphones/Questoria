<?php

declare(strict_types=1);

// php build.php <welt.json> <medienordner> <benutzer> [--publish]
// Legt eine Welt über die MCP-Werkzeugschicht an: Entwurf, Medien, apply_changes, Vollprüfung.
require __DIR__ . '/lib.php';

[$file, $mediaDir, $name] = [$argv[1], $argv[2], $argv[3]];
$publish = in_array('--publish', $argv, true);
$spec = loadJson($file);
$owner = user($name);

$begin = need(call($owner, 'begin_draft', ['purpose' => 'M3 Phase 15: ' . basename($file)]), 'begin_draft');
$draft = $begin['draft_id'];
say("Entwurf $draft, Welt " . ($begin['world_id'] ?? '?') . ", Revision " . $begin['revision']);

$ids = uploadMedia($owner, $draft, $spec['media'], $mediaDir, 'generated:krea2-turbo (lokal, ComfyUI)');
say(count($ids) . ' Medien hochgeladen');

$operations = substitute($spec['operations'], $ids);
$applied = need(call($owner, 'apply_changes', [
    'draft_id' => $draft, 'expected_revision' => $begin['revision'], 'idempotency_key' => 'build-' . $draft,
    'operations' => $operations,
]), 'apply_changes');
$revision = (int) $applied['revision'];
say("apply_changes: Revision $revision");
file_put_contents(WORK . '/' . basename($file, '.json') . '.state.json', json_encode([
    'owner' => $owner, 'draft_id' => $draft, 'revision' => $revision, 'world_id' => $begin['world_id'] ?? null,
    'local_ids' => $applied['local_ids'] ?? [], 'media' => $ids,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));

$report = call($owner, 'validate_draft', ['draft_id' => $draft, 'revision' => $revision, 'level' => 'full', 'detailed' => true]);
say(json_encode([
    'ok' => $report['ok'] ?? null, 'blockers' => $report['blockers'] ?? null, 'warnings' => $report['warnings'] ?? null,
    'hash' => $report['hash'] ?? null, 'steps' => $report['steps'] ?? null,
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
