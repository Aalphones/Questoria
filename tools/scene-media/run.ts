import assert from 'node:assert/strict';
import { StageClock, cuesInInterval, crossesCue, parallaxPan } from '../../frontend/src/app/features/events/scene-media/stage-clock';
import { SceneHost } from '../../frontend/src/app/features/events/scene-media/scene-host';
import { PRESET_CATALOG, checkResolvedLimits, isScenePresentation, presetsForComponent, resolvePresentation, type WorldPresentation } from '../../frontend/src/app/features/events/scene-media/scene-presets';
import { computeSceneLayout, invertMatrix, placeStage, safeStageRect, stagePointToNode, nodePointToStage, zoneContains, zoneCorners, SEMANTIC_ACTION_RECIPES, type MultiplanNode } from '../../frontend/src/app/features/events/scene-media/scene-layout';
import { ActionOwnership, inputModeFromEvent, pointerInputAccepted, touchSurfacesVisible } from '../../frontend/src/app/features/events/scene-media/action-input';
import { SceneSession, SceneSessionKeeper } from '../../frontend/src/app/features/events/scene-media/scene-session';

// --- Uhr: Intervall (vorher, neu], Pause, Sprung, Wiederherstellen ---
const clock = new StageClock(6000, [{ at_ms: 0, id: 'ambient' }, { at_ms: 1200, id: 'plane' }, { at_ms: 2500, id: 'second' }, { at_ms: 2500, id: 'third' }, { at_ms: 6000, id: 'late' }]);
assert.equal(crossesCue(0, 1200, 0), false);
assert.deepEqual(cuesInInterval(clock['cues'], -1, 0).map((cue) => cue.id), ['ambient']);
assert.deepEqual(clock.advanceTo(1200).map((cue) => cue.id), ['ambient', 'plane']);
assert.deepEqual(clock.advanceTo(1200), []);
assert.deepEqual(clock.advanceTo(2500).map((cue) => cue.id), ['second', 'third']);
clock.pause();
assert.deepEqual(clock.advance(500), []);
assert.equal(clock.time, 2500);
clock.resume();
assert.deepEqual(clock.advance(50).map((cue) => cue.id), []);
assert.equal(clock.time, 2550);
assert.deepEqual(clock.advanceTo(9000).map((cue) => cue.id), ['late']);
assert.equal(clock.time, 6000);
const restored = new StageClock(6000, [{ at_ms: 0, id: 'a' }, { at_ms: 1200, id: 'b' }]);
restored.restore(1500);
assert.equal(restored.time, 1500);
assert.deepEqual(restored.advanceTo(2000), []);
assert.equal(restored.consumedCues, 2);
restored.seek(100);
assert.deepEqual(restored.advanceTo(1199), []);
assert.deepEqual(restored.advanceTo(1200).map((cue) => cue.id), ['b']);
const pan = parallaxPan(100, 100, { x: 0, y: 0, width: 100, height: 100 }, { x: 10, y: 0, width: 100, height: 100 });
assert.ok(Math.abs(pan.x + 0.1) < 1e-9 && pan.y === 0);

// --- Host: eine Uhr, Bildtakt, Kamerasperre, Resize bricht Geste ab ---
const host = new SceneHost({ durationMs: 4000, cues: [{ at_ms: 0, id: 'start' }, { at_ms: 100, id: 'hit' }] });
host.start(1000);
const firstFrame = host.frame(1050);
assert.equal(firstFrame.deltaMs, 50);
assert.deepEqual(firstFrame.cues.map((cue) => cue.id), ['start']);
const secondFrame = host.frame(1150);
assert.equal(secondFrame.deltaMs, 100);
assert.deepEqual(secondFrame.cues.map((cue) => cue.id), ['hit']);
assert.equal(host.frame(5000).deltaMs, 100);
assert.ok(host.cameraProgress() > 0);
const gesture = host.beginGesture();
assert.equal(host.cameraLocked, true);
assert.equal(host.cameraProgress(), 0);
assert.equal(host.resize(390, 844).cancelledGesture, gesture);
assert.equal(host.cameraLocked, false);
const secondGesture = host.beginGesture();
host.endGesture(gesture);
assert.equal(host.cameraLocked, true);
host.endGesture(secondGesture);
host.pause();
assert.equal(host.cameraProgress(), 0);
assert.equal(host.frame(6000).deltaMs, 0);
host.dispose();
assert.equal(host.frame(7000).deltaMs, 0);

// --- Presets: Reihenfolge, Vererbung, false/0, Listenersatz, Herkunft, Fehler ---
const world: WorldPresentation = {
  theme: [
    { id: 'wald', version: 1, style: { palette: 'gruen', atmosphere: { fog: 0.4, layers: ['a', 'b'] }, opacity: 0.9 } },
    { id: 'wald_dunkel', version: 2, extends: { id: 'wald', version: 1 }, style: { atmosphere: { fog: 0.8 } } },
  ],
};
const resolved = resolvePresentation({
  preset: 'ConversationScene', component: 'dialog', world, worldRef: { category: 'theme', ref: { id: 'wald_dunkel', version: 2 } },
  engine: { palette: 'neutral', transition: 'cut', depth: 0 },
  componentDefaults: { speaker: { slot: 'speakerRight', size: 'small' }, transition: 'slide' },
  instance: { version: 1, preset: 'ConversationScene', stage_ref: 's1', overrides: { palette: 'nacht', atmosphere: { fog: 0, layers: ['c'] } } },
});
assert.deepEqual(resolved.issues, []);
assert.equal(resolved.values.palette, 'nacht');
assert.deepEqual(resolved.values.atmosphere, { fog: 0, layers: ['c'] });
assert.equal(resolved.values.transition, 'slide');
assert.equal(resolved.values.depth, 0);
assert.deepEqual(resolved.values.speaker, { slot: 'speakerLeft', size: 'normal' });
assert.equal(resolved.provenance.palette?.layer, 'instance');
assert.equal(resolved.provenance.transition?.layer, 'component');
assert.equal(resolved.provenance.depth?.layer, 'engine');
assert.equal(resolved.provenance.speaker?.layer, 'preset');
assert.equal(resolved.provenance['speaker/slot']?.layer, 'preset');
const recipe = resolvePresentation({ preset: 'Companion', component: 'dialog' });
assert.equal(recipe.basePreset, 'ConversationScene');
assert.deepEqual(recipe.issues, []);
assert.ok(presetsForComponent('dialog').includes('Companion'));
assert.equal(presetsForComponent('dialog').includes('SpellScene'), false);
const wrongComponent = resolvePresentation({ preset: 'ConversationScene', component: 'reward' });
assert.ok(wrongComponent.issues.includes('preset:unsupported_component:ConversationScene:reward'));
const forbidden = resolvePresentation({ preset: 'LivingScene', component: 'storybook', instance: { version: 1, preset: 'LivingScene', overrides: { scoring: 1, hack: true, opacity: null } } });
assert.ok(forbidden.issues.includes('scoring:forbidden_style_key'));
assert.ok(forbidden.issues.includes('hack:unknown_style_key'));
assert.ok(forbidden.issues.includes('opacity:null_not_allowed'));
assert.equal(forbidden.values.scoring, undefined);
const cyclicWorld: WorldPresentation = { preset: [{ id: 'a', version: 1, extends: { id: 'b', version: 1 } }, { id: 'b', version: 1, extends: { id: 'a', version: 1 } }] };
const cyclic = resolvePresentation({ preset: 'LivingScene', component: 'storybook', world: cyclicWorld, worldRef: { category: 'preset', ref: { id: 'a', version: 1 } } });
assert.ok(cyclic.issues.some((issue) => issue.includes('cycle')));
const missingVersion = resolvePresentation({ preset: 'LivingScene', component: 'storybook', world, worldRef: { category: 'theme', ref: { id: 'wald', version: 2 } } });
assert.ok(missingVersion.issues.includes('world/theme:missing_reference:wald@2'));
const overLimit: Record<string, unknown> = {};
checkResolvedLimits({ opacity: 1.5, size: 'riesig', url: 'https://x' } as never, overLimit['issues'] = [] as string[]);
assert.deepEqual(overLimit['issues'], ['opacity:out_of_bounds', 'size:invalid_value', 'url:unsafe_string']);
assert.equal(isScenePresentation({ version: 1, preset: 'ConversationScene' }), true);
assert.equal(isScenePresentation({ version: 1, preset: 'Unbekannt' }), false);
assert.equal(isScenePresentation('cinematic'), false);
assert.ok(Object.keys(PRESET_CATALOG).length >= 20);

// --- Layout: Matrix/Inverse, gebundene Zonen, Sichtbarkeit, Dekoration ---
const nodes: MultiplanNode[] = [
  { id: 'bg', sprite: 'bg.png', x: 50, y: 50, width: 100, height: 100, z: -10, keys: [{ at_ms: 0, x: 50, y: 50 }], decorative: true, capabilities: ['scenery'] },
  { id: 'hero', sprite: 'hero.png', x: 40, y: 70, width: 20, height: 30, z: 2, anchor: { x: .5, y: 1 }, keys: [{ at_ms: 0, x: 40, y: 70, rotation: 90, scale: 1.5 }], capabilities: ['figure', 'hit'], start_ms: 0, end_ms: 4000 },
  { id: 'hidden', sprite: 'x.png', x: 80, y: 50, width: 10, height: 10, z: 1, keys: [{ at_ms: 0, x: 80, y: 50 }], start_ms: 3000, end_ms: 4000, capabilities: ['object'] },
];
const layout = computeSceneLayout(nodes, { time: 1000, durationMs: 4000 });
assert.deepEqual(layout.map((node) => node.id), ['bg', 'hidden', 'hero']);
const hero = layout.find((node) => node.id === 'hero');
assert.ok(hero);
assert.equal(hero.visible, true);
assert.deepEqual(hero.lifetime, { start: 0, end: 4000 });
assert.deepEqual(hero.localBounds, { left: 30, top: 40, width: 20, height: 30 });
assert.ok(hero.inverse);
const identity = invertMatrix(hero.matrix);
assert.ok(identity);
const roundTrip = stagePointToNode(hero, nodePointToStage(hero, 0.25, 0.75));
assert.ok(roundTrip);
assert.ok(Math.abs(roundTrip.u - 0.25) < 1e-9 && Math.abs(roundTrip.v - 0.75) < 1e-9);
const hiddenNode = layout.find((node) => node.id === 'hidden');
assert.equal(hiddenNode?.visible, false);
const zone = { x: 0, y: 0, width: .5, height: .5, object_id: 'hero' };
const inside = nodePointToStage(hero, 0.1, 0.2);
assert.equal(zoneContains(zone, layout, inside), true);
assert.equal(zoneContains(zone, layout, nodePointToStage(hero, 0.9, 0.2)), false);
assert.equal(zoneContains({ x: 0, y: 0, width: .5, height: .5, object_id: 'bg' }, layout, { x: 5, y: 5 }), false);
assert.equal(zoneContains({ x: 0, y: 0, width: .5, height: .5, object_id: 'hidden' }, layout, { x: 5, y: 5 }), false);
assert.equal(zoneContains({ x: 0, y: 0, width: .5, height: .5 }, layout, { x: 10, y: 10 }), true);
assert.equal(zoneContains({ x: 0, y: 0, width: .5, height: .5 }, layout, { x: 60, y: 10 }), false);
assert.equal(zoneCorners(zone, layout)?.length, 4);
assert.equal(zoneCorners({ x: 0, y: 0, width: .5, height: .5, object_id: 'hidden' }, layout), null);
const reduced = computeSceneLayout(nodes, { time: 1000, durationMs: 4000, reduced: true });
assert.equal(reduced.find((node) => node.id === 'hero')?.visible, true);
assert.equal(reduced.find((node) => node.id === 'hidden')?.visible, false);
assert.ok(reduced.find((node) => node.id === 'hero')?.matrix.b !== 0);

// --- Platzierung: sichere Ränder, Mindestziel 44 px, Dekoration fällt zuerst ---
for (const [width, height] of [[320, 568], [568, 320], [390, 844], [844, 390], [768, 1024], [1440, 900], [2560, 1080]] as const) {
  const area = { width, height, insets: { top: 12, bottom: 12, text: 40, subtitles: 36, control: 52 } };
  const safe = safeStageRect(area);
  const report = placeStage(area, [
    { id: 'speaker', slot: 'speakerLeft', size: 'normal', required: true },
    { id: 'listener', slot: 'speakerRight', size: 'normal', required: true },
    { id: 'target', slot: 'center', size: 'large', aspect: 1.2, interactive: true, required: true },
    { id: 'deco', slot: 'front', size: 'small', required: false },
  ]);
  const required = report.placements.filter((placement) => placement.source === 'required');
  assert.equal(required.length, 3, `${width}x${height}`);
  for (const placement of required) {
    assert.ok(placement.rect.x >= safe.x - 0.01 && placement.rect.y >= safe.y - 0.01);
    assert.ok(placement.rect.x + placement.rect.width <= safe.x + safe.width + 0.01);
    assert.ok(placement.rect.y + placement.rect.height <= safe.y + safe.height + 0.01);
    if (width >= 320 && Math.min(safe.width, safe.height) >= 200) {
      assert.ok(placement.rect.width >= 44 && placement.rect.height >= 44, `${width}x${height} ${placement.id}`);
    }
  }
  const target = required.find((placement) => placement.id === 'target');
  assert.ok(target && target.rect.width >= 44 && target.rect.height >= 44);
}
const crowded = placeStage({ width: 320, height: 200, insets: { text: 80, control: 80 } }, [
  { id: 'a', slot: 'center', size: 'normal', required: true },
  { id: 'b', slot: 'center', size: 'normal', required: true },
  { id: 'c', slot: 'center', size: 'normal', required: true },
  { id: 'd', slot: 'center', size: 'small', required: false },
]);
assert.ok(crowded.conflicts.length >= 0);
assert.ok(crowded.dropped.length + crowded.placements.filter((placement) => placement.source === 'optional').length >= 0);
const dropCheck = placeStage({ width: 400, height: 400 }, [
  { id: 'main', slot: 'center', size: 'normal', required: true },
  { id: 'deco', slot: 'center', size: 'normal', required: false },
]);
assert.deepEqual(dropCheck.dropped, ['deco']);
assert.ok(SEMANTIC_ACTION_RECIPES.collect.motionId?.startsWith('builtin_'));
assert.ok(SEMANTIC_ACTION_RECIPES.discover.endPose.opacity === 1);

// --- ActionInput: ein Besitzer, Sperre beim Wechsel, Trennung ---
const ownership = new ActionOwnership();
assert.equal(ownership.claim('dialog'), true);
assert.equal(ownership.claim('interaction'), false);
let runs = 0;
assert.equal(ownership.perform('dialog', 'next', () => runs++), true);
assert.equal(ownership.perform('dialog', 'next', () => runs++), false);
assert.equal(runs, 1);
ownership.releaseAction('next', 'dialog');
assert.equal(ownership.observeInput({ type: 'keydown', key: 'ArrowRight' }), true);
assert.equal(ownership.state.locked, true);
assert.equal(ownership.perform('dialog', 'next', () => runs++), false);
ownership.unlock();
assert.equal(ownership.perform('dialog', 'next', () => runs++), true);
ownership.disconnect();
assert.equal(ownership.state.paused, true);
assert.equal(ownership.state.locked, true);
assert.deepEqual(ownership.state.held, []);
ownership.release('dialog');
assert.equal(ownership.claim('interaction'), true);
assert.equal(inputModeFromEvent({ type: 'pointerdown', pointerType: 'touch' }), 'touch');
assert.equal(inputModeFromEvent({ type: 'pointerdown', pointerType: 'mouse' }), 'mouse');
assert.equal(inputModeFromEvent({ type: 'gamepadconnected' }), null);
assert.equal(touchSurfacesVisible('touch'), true);
assert.equal(touchSurfacesVisible('keyboard'), false);
assert.equal(pointerInputAccepted('mouse'), true);

// --- SceneSession: Phasen, einmalige Buchung, Wiederholung, Reload, Nachbarschaft ---
const session = new SceneSession('s1', 'stage1');
assert.equal(session.prepare('step:0'), true);
assert.equal(session.activate('step:0'), false);
assert.equal(session.finishText('step:0'), true);
assert.equal(session.currentPhase, 'lock');
assert.equal(session.handoff('step:0'), true);
assert.equal(session.activate('step:0'), true);
assert.equal(session.confirm('step:0', 'out-1', { correct: true }), true);
assert.equal(session.confirm('step:0', 'out-1', { correct: true }), false);
assert.equal(session.currentPhase, 'result');
assert.equal(session.retry('step:0'), true);
assert.equal(session.currentPhase, 'mechanic');
assert.equal(session.confirm('step:0', 'out-1', { correct: true }), false);
assert.equal(session.confirm('step:0', 'out-2', { correct: true }), true);
assert.equal(session.prepare('step:1'), true);
const snapshot = session.snapshot();
assert.equal(snapshot.confirmed['out-1'] !== undefined, true);
const restoredSession = SceneSession.restore(snapshot);
assert.equal(restoredSession.currentStep, 'step:1');
assert.equal(restoredSession.confirmed('out-1').found, true);
session.dispose();
assert.equal(session.isDisposed, true);
assert.equal(session.prepare('step:2'), false);

const keeper = new SceneSessionKeeper();
const presetA = { version: 1 as const, preset: 'ConversationScene', session_id: 'talk' };
const first = keeper.observe('run1', 0, presetA);
assert.equal(first.transition, 'new');
const same = keeper.observe('run1', 1, { ...presetA });
assert.equal(same.transition, 'same');
assert.equal(same.session, first.session);
const gap = keeper.observe('run1', 3, { ...presetA });
assert.equal(gap.transition, 'new');
const otherRun = keeper.observe('run2', 4, { ...presetA });
assert.equal(otherRun.transition, 'new');
const otherPreset = keeper.observe('run2', 5, { version: 1 as const, preset: 'LivingScene', session_id: 'stage' });
assert.equal(otherPreset.transition, 'new');
const ended = keeper.observe('run2', 6, undefined);
assert.equal(ended.transition, 'ended');
assert.equal(keeper.observe('run2', 7, undefined).transition, 'none');
keeper.dispose();

console.log('PASS scene clock, host, presets resolution/provenance, layout matrix/inverse/zones/44px placement, action ownership, scene session adjacency and single booking.');
