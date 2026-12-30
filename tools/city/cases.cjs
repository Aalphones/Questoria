// Spielt den Pflichtweg der gemeinsamen Fälle aus cases/ mit den echten Zügen des Browsers. Dieselben Fälle prüft
// check-cases.php mit den Regeln des Servers. Beide Seiten müssen am selben Schritt aus demselben Grund scheitern.
const fs = require('node:fs');
const path = require('node:path');

const WORLD = 'station';
const START = Date.UTC(2026, 11, 25, 18);
const schemas = path.join(__dirname, '../../data/_authoring/schemas/v2');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** Beispiele nennen neue Objekte mit @. In der Prüfwelt ist der Name ohne @ die ID. */
function plain(value) {
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, plain(entry)]));
  if (typeof value !== 'string' || !value.startsWith('@')) return value;
  return value === '@welt' ? WORLD : value.slice(1);
}

/** Kompassstation aus dem Schema plus die Operationen des Stadtbeispiels, gleich aufgebaut wie in check-cases.php. */
function townObjects(example) {
  const kinds = { upsert_area: 'area', upsert_mission: 'mission', upgrade_world: 'world' };
  const objects = { world: { [WORLD]: readJson(path.join(schemas, 'content.schema.json')).$defs.world.examples.find(example => example.title === 'Kompassstation' && example.base_id) } };
  const { operations } = readJson(path.join(schemas, 'mechanics.json')).mechanics.base.examples[example];
  for (const operation of operations) {
    const definition = plain(operation.definition);
    const kind = kinds[operation.op] ?? operation.kind;
    if (kind === 'world') {
      Object.assign(objects.world[WORLD], definition);
      continue;
    }
    const field = kind === 'mission' ? 'episode_id' : 'id';
    const id = ['base', 'progression'].includes(kind) ? WORLD : operation.local_id ? plain(operation.local_id) : definition[field];
    (objects[kind] ??= {})[id] = kind === 'reward' ? definition : { ...definition, [field]: id };
  }
  return objects;
}

/** Setzt den Wert an der Stelle. Ohne `value` fällt sie weg. */
function change(objects, { at, value }) {
  const keys = at.slice(1).split('/');
  const last = keys.pop();
  const target = keys.reduce((node, key) => {
    if (node[key] === undefined) throw new Error(`${at} gibt es nicht`);
    return node[key];
  }, objects);
  if (value !== undefined) target[last] = value;
  else if (Array.isArray(target)) target.splice(Number(last), 1);
  else delete target[last];
}

/** So liefert `ContentReader::world` die Welt aus, soweit die Regeln sie brauchen. */
function worldConfig(objects) {
  const world = objects.world[WORLD];
  const economy = Object.fromEntries(
    ['resource', 'item', 'medal', 'blueprint', 'building', 'base', 'progression', 'mission', 'reward'].map((kind) => [kind, structuredClone(objects[kind] ?? {})]),
  );
  economy.reward = Object.fromEntries(Object.entries(objects.reward ?? {}).map(([id, row]) => [id, { id, ...row.package }]));
  for (const mission of Object.values(economy.mission)) Object.assign(mission, { eventCount: mission.events.length, awards: {}, climbs: {} });
  const progression = economy.progression[WORLD];
  progression.required_buildings = {};
  for (const { build } of progression.required_path) {
    if (build) progression.required_buildings[build] = (progression.required_buildings[build] ?? 0) + 1;
  }
  const areas = objects.area ?? {};
  return { ...world, maps: [...world.maps.filter(({ id }) => !areas[id]), ...Object.values(areas)], cards: { cards: [] }, economy };
}

/** @returns {{ step: number, reason: string } | null} Der erste Schritt, den das Spiel ablehnt. */
function play(rules, objects) {
  const worldRules = rules.catalogRules(worldConfig(objects));
  const { missions, required_path: steps } = objects.progression[WORLD];
  const empty = rules.EMPTY_SAVEGAME_STATE;
  const base = { state: { ...empty, worldProgress: { ...empty.worldProgress, releaseId: null } }, episodeId: null, nodeId: null, revision: 0, updatedAt: '' };
  let entry = {
    format: 1, account: 1, profile: 1, world: WORLD, base, actions: [],
    local: { state: base.state, episodeId: null, nodeId: null }, packet: null, conflicts: [], touchedAt: '',
  };
  let now = START;
  const state = () => entry.local.state;
  const move = (input) => {
    const { entry: next, result } = rules.append(entry, [input], () => worldRules, now);
    entry = next;
    return result.ok ? null : result.error;
  };
  const instances = { hq: 'hq' };
  for (const { building_id: id } of objects.base[WORLD].city?.landmarks ?? []) instances[id] = `landmark:${id}`;

  const mission = (episodeId) => {
    if (!state().worldProgress.unlockedMissions.includes(episodeId)) return 'not_unlocked';
    const { eventCount } = worldRules.missions[episodeId];
    const attempt = (state().attempts[episodeId] ?? 0) + 1;
    const started = move({
      type: 'run_started', episodeId, releaseId: 'stadt', eventCount, profileId: 1, attempt, runId: `${episodeId}-${attempt}`, expected: null, resume: false,
    });
    if (started) return started;
    for (let index = 0; index < eventCount; index++) {
      const { step, ...run } = state().run;
      const saved = move({
        type: 'run_saved',
        run: {
          ...run, eventIndex: index + 1, scoredCount: run.scoredCount + 1, correctFirstTryCount: run.correctFirstTryCount + 1,
          results: [...(run.results ?? []), { step: index, round: 0, retries: 0, correct: true, collected: {} }],
        },
        expected: rules.tokenOf(state().run),
      });
      if (saved) return saved;
    }
    return move({ type: 'mission_completed', episodeId, run: rules.tokenOf(state().run) });
  };
  const perform = (step) => {
    if (step.mission) {
      for (let round = 0; round < step.count; round++) {
        const reason = mission(step.mission);
        if (reason) return reason;
      }
      return null;
    }
    if (step.build) {
      const reason = move({ type: 'build', buildingId: step.build, x: step.x, y: step.y });
      if (!reason) instances[step.instance] = state().worldProgress.base.buildings.at(-1).id;
      return reason;
    }
    if (step.wait_ms) {
      now += step.wait_ms;
      return null;
    }
    if (step.upgrade) return move({ type: 'upgrade', id: instances[step.upgrade] });
    if (step.order) return move({ type: 'start_order', id: instances[step.order], recipeId: step.recipe });
    if (step.idea) return move({ type: 'buy_idea', blueprintId: step.idea });
    if (step.restore) return move({ type: 'restore_landmark', buildingId: step.restore });
    if (step.collect) return move({ type: 'collect', id: instances[step.collect] });
    throw new Error(`Unbekannter Schritt ${JSON.stringify(step)}`);
  };

  const entered = move({ type: 'visited', releaseId: 'stadt', episodeId: null, nodeId: null });
  if (entered) throw new Error(`Welt lässt sich nicht betreten: ${entered}`);
  for (const [index, step] of steps.entries()) {
    const reason = perform(step);
    if (reason) return { step: index, reason };
  }
  const { worldProgress } = state();
  const open = missions.find(({ episode_id: id }) => !worldProgress.completedMissions.includes(id));
  if (open) return { step: steps.length, reason: `Mission ${open.episode_id} bleibt offen` };
  const { level } = worldProgress.base.buildings.find(({ id }) => id === 'hq');
  const { length: levels } = objects.building[objects.base[WORLD].hq_building_id].levels;
  return level === levels ? null : { step: steps.length, reason: `Zentrale bleibt auf Stufe ${level}` };
}

/** Fälle ohne `browser` betreffen nur Angaben, die das Spiel nicht prüft. */
function playCases(rules, same) {
  const directory = path.join(__dirname, 'cases');
  let skipped = 0;
  for (const file of fs.readdirSync(directory)) {
    for (const { title, example, changes = [], expected, browser, step } of readJson(path.join(directory, file))) {
      if (expected && !browser) {
        skipped++;
        continue;
      }
      const objects = townObjects(example);
      changes.forEach((entry) => change(objects, entry));
      const at = step ?? Number(expected?.path.match(/required_path\/(\d+)/)?.[1]);
      same(play(rules, objects), expected ? { step: at, reason: browser } : null, `${title}: ${expected ? `${browser} in Schritt ${at}` : 'Weg geht auf'}`);
    }
  }
  console.log(`       ${skipped} Fälle zum Aufbau prüft nur der Server.`);
}

module.exports = { playCases };
