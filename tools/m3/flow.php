<?php

declare(strict_types=1);

// php flow.php <schritt>   publish-sh | publish-wg | contrib | merge | wg-follow (nach build.php für beide Welten)
require __DIR__ . '/lib.php';

const EX = REPO . '/data/_authoring/examples/m3';

function state(string $name): array
{
    return loadJson(WORK . "/$name.state.json");
}

function saveState(string $name, array $data): void
{
    file_put_contents(WORK . "/$name.state.json", json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
}

function show(string $title, mixed $data): void
{
    say("--- $title");
    say(json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT | JSON_PARTIAL_OUTPUT_ON_ERROR));
}

/** Prüfen, einreichen, veröffentlichen. Liefert die Release-ID. */
function publish(int $owner, string $draft, int $revision, string $summary, string $key): array
{
    $report = need(call($owner, 'validate_draft', ['draft_id' => $draft, 'revision' => $revision, 'level' => 'full']), 'validate');
    if ($report['blockers'] !== []) {
        show('Blocker', $report['blockers']);
        exit(1);
    }
    $submitted = need(call($owner, 'submit_for_review', [
        'draft_id' => $draft, 'revision' => $revision, 'validation_hash' => $report['hash'], 'summary' => $summary,
    ]), 'submit_for_review');
    $published = need(call($owner, 'publish_release', [
        'review_id' => $submitted['review_id'], 'approved_revision' => $revision, 'idempotency_key' => $key,
    ]), 'publish_release');
    return ['report' => $report, 'submitted' => $submitted, 'published' => $published];
}

function idMap(array $localIds): array
{
    $map = [];
    foreach ($localIds as $alias => $id) {
        $map['<id:' . ltrim((string) $alias, '@') . '>'] = $id;
    }
    return $map;
}

$step = $argv[1] ?? '';

if ($step === 'publish-sh') {
    $s = state('signalhafen');
    $r = publish($s['owner'], $s['draft_id'], $s['revision'], 'Signalhafen, erster Release', 'sh-r1-' . $s['draft_id']);
    show('Veröffentlicht', $r['published']);
    $s['release1'] = $r['published']['release_id'] ?? null;
    saveState('signalhafen', $s);
}

if ($step === 'publish-wg') {
    $s = state('wolkengarten');
    $r = publish($s['owner'], $s['draft_id'], $s['revision'], 'Wolkengarten, erster Release', 'wg-r1-' . $s['draft_id']);
    show('Veröffentlicht', $r['published']);
    $s['release1'] = $r['published']['release_id'] ?? null;
    saveState('wolkengarten', $s);
}

if ($step === 'contrib') {
    $mediaDir = getenv('MEDIA_SH') ?: WORK . '/ph_sh';
    $s = state('signalhafen');
    $owner = $s['owner'];
    $world = $s['world_id'];
    $r1 = $s['release1'];
    $contributor = user('sh-beitrag');
    $positive = loadJson(EX . '/signalhafen-beitrag.json');
    $negative = loadJson(EX . '/signalhafen-beitrag-negativ.json');

    $access = need(call($owner, 'get_world_access', ['world_id' => $world]), 'get_world_access');
    show('Zugriff vorher', $access);
    $policy = need(call($owner, 'set_contribution_policy', [
        'world_id' => $world, 'expected_policy_revision' => $access['policy_revision'], 'enabled' => true,
        'allowed_kinds' => $positive['allowed_kinds'],
    ]), 'set_contribution_policy');
    show('Richtlinie', $policy);
    show('Teilen mit dem beitragenden Konto', need(call($owner, 'share_world', [
        'world_id' => $world, 'username' => 'sh-beitrag', 'idempotency_key' => 'share-sh-beitrag-' . $world,
    ]), 'share_world'));

    $baseIds = [];
    foreach (array_unique([...$positive['base_media'], ...$negative['base_media']]) as $name) {
        $baseIds[$name] = $s['media'][$name];
    }

    $outcome = [];
    foreach (['negativ' => $negative, 'positiv' => $positive] as $label => $spec) {
        $begin = need(call($contributor, 'begin_contribution', [
            'world_id' => $world, 'base_release' => $r1, 'purpose' => "M3 Phase 15 $label",
        ]), "begin_contribution $label");
        $draft = $begin['draft_id'];
        $own = isset($spec['media']) ? uploadMedia($contributor, $draft, $spec['media'], $mediaDir, 'generated:krea2-turbo (lokal, ComfyUI)') : [];
        $map = idMap($s['local_ids']) + $own + $baseIds;
        $apply = need(call($contributor, 'apply_changes', [
            'draft_id' => $draft, 'expected_revision' => $begin['revision'] ?? 0, 'idempotency_key' => "contrib-$label-$draft",
            'operations' => substitute($spec['operations'], $map),
        ]), "apply_changes $label");
        $revision = (int) $apply['revision'];
        $report = call($contributor, 'validate_draft', ['draft_id' => $draft, 'revision' => $revision, 'level' => 'full']);
        show("Vollprüfung $label", ['ok' => $report['ok'] ?? null, 'blockers' => $report['blockers'] ?? null, 'warnings' => $report['warnings'] ?? null]);
        $rights = [];
        foreach ($own as $assetId) {
            $rights[] = ['asset_id' => $assetId, 'license' => 'own', 'grants_world_use' => true];
        }
        $submit = call($contributor, 'submit_contribution', [
            'contribution_id' => $begin['contribution_id'], 'revision' => $revision, 'validation_hash' => $report['hash'] ?? str_repeat('0', 64),
            'summary' => $label === 'positiv' ? 'Anschlussmission Das Echo nach Die Heimkehr' : 'Negativentwurf: Bauplan hinter eigenem Tor',
            'story_impact' => $label === 'positiv' ? 'Neue Mission nach der Heimkehr, die das Ende der Geschichte offenlässt.' : 'Keine, soll abgewiesen werden.',
            'asset_rights' => $rights,
        ]);
        show("Einreichung $label", $submit);
        $outcome[$label] = ['contribution_id' => $begin['contribution_id'], 'draft_id' => $draft, 'revision' => $revision, 'hash' => $report['hash'] ?? null, 'submitted' => ($submit['ok'] ?? false) === true];
    }
    $s['contrib'] = $outcome;
    saveState('signalhafen', $s);
}

if ($step === 'wg-follow') {
    $mediaDir = getenv('MEDIA_WG') ?: WORK . '/ph_wg';
    $s = state('wolkengarten');
    $owner = $s['owner'];
    $spec = loadJson(EX . '/wolkengarten-folgerelease.json');
    $begin = need(call($owner, 'begin_draft', ['purpose' => 'Wolkengarten Folgerelease mit neuen Medien', 'world_id' => $s['world_id'], 'base_release' => $s['release1']]), 'begin_draft');
    $draft = $begin['draft_id'];
    $own = uploadMedia($owner, $draft, $spec['media'], $mediaDir, 'generated:krea2-turbo (lokal, ComfyUI)');
    $map = idMap($s['local_ids']) + $own + $s['media'];
    $apply = need(call($owner, 'apply_changes', [
        'draft_id' => $draft, 'expected_revision' => $begin['revision'] ?? 0, 'idempotency_key' => 'wg-follow-' . $draft,
        'operations' => substitute($spec['operations'], $map),
    ]), 'apply_changes');
    $diff = need(call($owner, 'get_draft_diff', ['draft_id' => $draft, 'revision' => (int) $apply['revision']]), 'get_draft_diff');
    show('Diff', ['added' => $diff['added'] ?? null, 'removed' => $diff['removed'] ?? null, 'changed' => $diff['changed'] ?? null, 'save_risks' => $diff['save_risks'] ?? null]);
    $r = publish($owner, $draft, (int) $apply['revision'], 'Wolkengarten: neues Quellensprite, Belohnungsbild und Medaillengrafik', 'wg-r2-' . $draft);
    show('Folgerelease', ['published' => $r['published'], 'warnings' => $r['report']['warnings']]);
    $s['release2'] = $r['published']['release_id'];
    $s['media2'] = $own;
    saveState('wolkengarten', $s);
}

if ($step === 'merge') {
    $s = state('signalhafen');
    $owner = $s['owner'];
    $c = $s['contrib']['positiv'];
    $got = need(call($owner, 'get_contribution', ['contribution_id' => $c['contribution_id']]), 'get_contribution');
    show('Beitrag aus Sicht des Eigentümers', [
        'status' => $got['status'] ?? null, 'submission' => $got['submission'] ?? null, 'assets' => $got['assets'] ?? null,
        'conflicts' => $got['conflicts'] ?? null,
    ]);
    $preview = need(call($owner, 'preview_draft', ['contribution_id' => $c['contribution_id'], 'revision' => $got['submission']['revision']]), 'preview_draft');
    show('Vorschau', ['preview_id' => $preview['preview_id'] ?? null, 'url' => preg_replace('~/draft-preview/.*~', '/draft-preview/<token>', (string) ($preview['url'] ?? '')), 'expires_in' => $preview['expires_in'] ?? null]);
    $report = need(call($owner, 'get_preview_report', ['preview_id' => $preview['preview_id']]), 'get_preview_report');
    $report['validation']['asset_hashes'] = count($report['validation']['asset_hashes'] ?? []) . ' Medien mit Prüfsumme';
    show('Vorschaubericht', $report);
    $review = need(call($owner, 'review_contribution', [
        'contribution_id' => $c['contribution_id'], 'expected_revision' => $got['submission']['revision'],
        'diff_hash' => $got['submission']['diff_hash'], 'decision' => 'approve',
        'reason' => 'Anschlussmission und Gebiet passen zum offenen Faden, Vergabe ist erreichbar.',
    ]), 'review_contribution');
    show('Entscheidung', $review);
    $merge = need(call($owner, 'merge_contribution', [
        'contribution_id' => $c['contribution_id'], 'approved_revision' => $got['submission']['revision'],
        'expected_target_revision' => 0, 'idempotency_key' => 'merge-' . $c['contribution_id'],
    ]), 'merge_contribution');
    show('Übernahme', $merge);
    $draft = $merge['draft_id'];
    $revision = (int) $merge['revision'];
    $r = publish($owner, $draft, $revision, 'Signalhafen mit der Anschlussmission Das Echo', 'sh-r2-' . $draft);
    show('Folgerelease', ['published' => $r['published'], 'warnings' => $r['report']['warnings'], 'steps' => $r['report']['steps']]);
    $s['release2'] = $r['published']['release_id'] ?? null;
    $s['merge'] = ['draft_id' => $draft, 'revision' => $revision];
    saveState('signalhafen', $s);
    show('Releases', need(call($owner, 'list_releases', ['world_id' => $s['world_id']]), 'list_releases'));
}
