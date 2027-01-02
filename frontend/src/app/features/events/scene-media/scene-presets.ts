/**
 * Unveränderliche Auflösung Engine → Komponente → Weltstil → Preset → Instanz.
 * Listen werden komplett ersetzt, fehlende Werte geerbt, false und 0 erhalten;
 * null ist nur laut Schema erlaubt und im Stilvertrag derzeit nirgends.
 */
export type PresentationCategory = 'theme' | 'location' | 'character' | 'object' | 'motion' | 'preset';

export interface VersionedRef {
  readonly id: string;
  readonly version: number;
}

export type StyleValue = string | number | boolean | readonly StyleValue[] | StyleObject;
export interface StyleObject {
  readonly [key: string]: StyleValue;
}

export interface PresentationDefinition extends VersionedRef {
  readonly extends?: VersionedRef;
  readonly style?: StyleObject;
}

export type WorldPresentation = Readonly<Partial<Record<PresentationCategory, readonly PresentationDefinition[]>>>;

export interface ScenePresentation {
  readonly version: 1;
  readonly preset: string;
  readonly session_id?: string;
  readonly stage_ref?: string;
  readonly bindings?: Readonly<Record<string, VersionedRef>>;
  readonly overrides?: StyleObject;
}

export interface ProvenanceEntry {
  readonly layer: 'engine' | 'component' | 'world-style' | 'preset' | 'instance';
  readonly ref?: string;
}

export interface ResolvedPresentation {
  readonly preset: string;
  readonly basePreset: string;
  readonly values: StyleObject;
  readonly provenance: Readonly<Record<string, ProvenanceEntry>>;
  readonly issues: readonly string[];
  readonly bindings: Readonly<Record<string, string>>;
}

export const PRESENTATION_CATEGORIES: readonly PresentationCategory[] = ['theme', 'location', 'character', 'object', 'motion', 'preset'];

export const STYLE_ALLOWED_KEYS: ReadonlySet<string> = new Set([
  'palette', 'background', 'backdrop', 'atmosphere', 'scenery', 'character', 'object', 'tool', 'overlay',
  'camera', 'focus', 'placement', 'typography', 'accent', 'effects', 'motion', 'sound', 'dialogue',
  'text', 'controls', 'highlight', 'transition', 'size', 'anchor', 'opacity', 'scale', 'depth',
  'color', 'colors', 'frame', 'mask', 'slot', 'zoom', 'x', 'y', 'rotation', 'width', 'height',
  'speaker', 'listener', 'props', 'result', 'state', 'variant', 'fog', 'layers', 'items', 'frames',
  'path', 'speed', 'intensity', 'blur', 'shadow', 'offset', 'spacing', 'align', 'font', 'radius',
  'border', 'fill', 'stroke', 'glow', 'brightness', 'duration', 'delay', 'easing', 'repeat', 'volume', 'loop',
]);

/** Schutzflächen, Wertung, Berechtigungen und Physik sind keine Stilfelder. */
export const FORBIDDEN_STYLE_KEYS: ReadonlySet<string> = new Set([
  'protection', 'protected_areas', 'schutzflaeche', 'schutzflaechen', 'scoring', 'score', 'wertung',
  'permissions', 'rights', 'berechtigungen', 'physics', 'physik', 'collision', 'gravity', 'rewards',
  'grants', 'vergabung', 'award', 'reward_id', 'card_id',
]);

export interface PresetEntry {
  readonly name: string;
  readonly components?: readonly string[];
  readonly requiredBindings?: readonly string[];
  readonly recipeOf?: string;
  readonly roleMap?: Readonly<Record<string, string>>;
  readonly defaults?: StyleObject;
}

export const PRESET_CATALOG: Readonly<Record<string, PresetEntry>> = Object.freeze({
  LivingScene: { name: 'Lebende Szene', components: ['storybook', 'interaction_scene'], defaults: { camera: { zoom: 1 }, transition: 'fade' } },
  ConversationScene: { name: 'Gespräch', components: ['dialog', 'storybook'], requiredBindings: [], defaults: { speaker: { slot: 'speakerLeft', size: 'normal' }, listener: { slot: 'speakerRight', size: 'normal' } } },
  CharacterChallenge: { name: 'Figur mit Aufgabe', components: ['multiple_choice'], defaults: { object: { slot: 'center', size: 'large' } } },
  InteractionCloseup: { name: 'Nahaufnahme der Handlung', components: ['interaction_scene', 'image_search'], defaults: { tool: { slot: 'toolTray', size: 'small' }, object: { slot: 'center', size: 'large' } } },
  DiscoveryScene: { name: 'Entdeckung', components: ['reward', 'interaction_scene', 'image_search'], defaults: { result: { slot: 'result', size: 'large' } } },
  TransformationScene: { name: 'Verwandlung', components: ['interaction_scene', 'storybook'], defaults: { transition: 'fade', highlight: { opacity: 1 } } },
  ExplorationScene: { name: 'Erkundung', components: ['image_search', 'interaction_scene'], defaults: { camera: { zoom: 1 } } },
  WorkbenchScene: { name: 'Werkbank', components: ['interaction_scene'], defaults: { placement: { slot: 'workbench' }, tool: { slot: 'toolTray' } } },
  ContainerScene: { name: 'Behälter', components: ['interaction_scene', 'image_search'], defaults: { object: { slot: 'front' } } },
  SpellScene: { name: 'Geste und Flugziel', components: ['gesture', 'interaction_scene'], defaults: { effects: { variant: 'sparkle' } } },
  JourneyScene: { name: 'Reise', recipeOf: 'LivingScene', roleMap: { traveller: 'character' } },
  PerformanceScene: { name: 'Vorführung', recipeOf: 'TransformationScene', roleMap: { player: 'character' } },
  Encounter: { name: 'Begegnung', recipeOf: 'LivingScene', roleMap: { opponent: 'character' } },
  Companion: { name: 'Begleitung', recipeOf: 'ConversationScene', roleMap: { companion: 'listener' } },
  Arrival: { name: 'Ankunft', recipeOf: 'LivingScene', roleMap: { portal: 'background' } },
  Departure: { name: 'Abschied', recipeOf: 'LivingScene', roleMap: { portal: 'background' } },
  Flashback: { name: 'Rückblende', recipeOf: 'TransformationScene', roleMap: { memory: 'atmosphere' } },
  Dream: { name: 'Traum', recipeOf: 'TransformationScene', roleMap: { memory: 'atmosphere' } },
  Observation: { name: 'Beobachtung', recipeOf: 'InteractionCloseup', roleMap: { target: 'object' } },
  Rescue: { name: 'Rettung', recipeOf: 'InteractionCloseup', roleMap: { rescued: 'object' } },
  Restoration: { name: 'Wiederherstellung', recipeOf: 'TransformationScene', roleMap: { damaged: 'object' } },
  Celebration: { name: 'Feier', recipeOf: 'DiscoveryScene', roleMap: { group: 'character' } },
  Ending: { name: 'Abschluss', recipeOf: 'DiscoveryScene', roleMap: { group: 'character' } },
  Document: { name: 'Dokument mit Blättern', recipeOf: 'LivingScene', roleMap: { page: 'overlay' } },
});

const BOUNDS: Readonly<Record<string, readonly [number, number]>> = {
  opacity: [0, 1], scale: [.25, 3], rotation: [-360, 360], depth: [0, 1], zoom: [1, 3], x: [0, 1], y: [0, 1],
};
const ENUM_VALUES: Readonly<Record<string, readonly string[]>> = {
  size: ['small', 'normal', 'large', 'closeup'],
  slot: ['speakerLeft', 'speakerRight', 'center', 'front', 'back', 'workbench', 'toolTray', 'result'],
  transition: ['cut', 'fade', 'slide'],
};

export function isScenePresentation(value: unknown): value is ScenePresentation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as Partial<ScenePresentation>;
  return candidate.version === 1 && typeof candidate.preset === 'string' && Object.hasOwn(PRESET_CATALOG, candidate.preset);
}

/** Nur tatsächlich unterstützte Kombinationen je Komponente anbieten. */
export function presetsForComponent(component: string): readonly string[] {
  return Object.keys(PRESET_CATALOG).filter((name) => {
    const entry = PRESET_CATALOG[name];
    const base = entry?.recipeOf ? PRESET_CATALOG[entry.recipeOf] : entry;
    return !!base && (base.components ?? []).includes(component);
  });
}

function plainObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function cloneValue<T extends StyleValue>(value: T): T {
  if (Array.isArray(value)) return value.map((entry: StyleValue) => cloneValue(entry)) as unknown as T;
  if (plainObject(value)) {
    const copy: Record<string, StyleValue> = {};
    for (const [key, entry] of Object.entries(value)) copy[key] = cloneValue(entry as StyleValue);
    return copy as T;
  }
  return value;
}

function mergeLayer(
  target: Record<string, StyleValue>,
  layer: StyleObject,
  source: ProvenanceEntry,
  basePath: string,
  provenance: Record<string, ProvenanceEntry>,
  issues: string[],
): void {
  for (const [key, value] of Object.entries(layer)) {
    const path = basePath ? `${basePath}/${key}` : key;
    if (FORBIDDEN_STYLE_KEYS.has(key)) {
      issues.push(`${path}:forbidden_style_key`);
      continue;
    }
    if (!STYLE_ALLOWED_KEYS.has(key)) {
      issues.push(`${path}:unknown_style_key`);
      continue;
    }
    if (value === null) {
      issues.push(`${path}:null_not_allowed`);
      continue;
    }
    if (value === undefined) continue;
    if (plainObject(value)) {
      const current = plainObject(target[key]) ? { ...(target[key] as Record<string, StyleValue>) } : {};
      mergeLayer(current, value as StyleObject, source, path, provenance, issues);
      target[key] = current;
      provenance[path] = source;
      continue;
    }
    if (Array.isArray(value)) {
      target[key] = cloneValue(value as StyleValue);
    } else {
      target[key] = value as StyleValue;
    }
    provenance[path] = source;
  }
}

function resolveWorldDefinition(world: WorldPresentation | undefined, category: PresentationCategory, ref: VersionedRef, path: string, issues: string[]): { readonly style: StyleObject; readonly chain: readonly string[] } {
  if (!world) {
    issues.push(`${path}:missing_world_style`);
    return { style: {}, chain: [] };
  }
  const chain: string[] = [];
  const visit = (current: VersionedRef | undefined, trace: readonly string[]): StyleObject => {
    if (!current) return {};
    const id = `${current.id}@${current.version}`;
    if (trace.includes(id)) {
      issues.push(`${path}:cycle:${[...trace, id].join('>')}`);
      return {};
    }
    const definition = (world[category] ?? []).find((entry) => entry.id === current.id && entry.version === current.version);
    if (!definition) {
      issues.push(`${path}:missing_reference:${id}`);
      return {};
    }
    chain.push(id);
    const parent = visit(definition.extends, [...trace, id]);
    return { ...cloneObject(parent), ...cloneObject(definition.style ?? {}) };
  };
  const style = visit(ref, []);
  return { style, chain };
}

function cloneObject(value: StyleObject): StyleObject {
  const copy: Record<string, StyleValue> = {};
  for (const [key, entry] of Object.entries(value)) copy[key] = cloneValue(entry);
  return copy;
}

/** Begrenzungen nach der Auflösung erneut prüfen (nicht nur je Eingabeschicht). */
export function checkResolvedLimits(values: StyleObject, issues: string[]): void {
  const walk = (node: StyleObject, basePath: string, depth: number): void => {
    if (depth > 6) {
      issues.push(`${basePath}:too_deep`);
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      const path = basePath ? `${basePath}/${key}` : key;
      const bounds = BOUNDS[key];
      const allowed = ENUM_VALUES[key];
      if (bounds && typeof value === 'number') {
        if (!Number.isFinite(value) || value < bounds[0] || value > bounds[1]) issues.push(`${path}:out_of_bounds`);
      }
      if (allowed && typeof value === 'string' && !allowed.includes(value)) {
        issues.push(`${path}:invalid_value`);
      }
      if (typeof value === 'string' && (value.length > 200 || /^https?:\/\//i.test(value) || /javascript:/i.test(value))) {
        issues.push(`${path}:unsafe_string`);
      }
      if (Array.isArray(value)) {
        if (value.length > 32) issues.push(`${path}:too_many_items`);
        value.forEach((entry, index) => {
          if (plainObject(entry)) walk(entry as StyleObject, `${path}/${index}`, depth + 1);
          else if (typeof entry === 'string' && /^https?:\/\//i.test(entry)) issues.push(`${path}/${index}:unsafe_string`);
        });
      } else if (plainObject(value)) {
        walk(value as StyleObject, path, depth + 1);
      }
    }
  };
  walk(values, '', 0);
}

export interface ResolveInput {
  readonly preset: string;
  readonly component: string;
  readonly instance?: ScenePresentation;
  readonly world?: WorldPresentation;
  readonly worldRef?: { readonly category: PresentationCategory; readonly ref: VersionedRef };
  readonly engine?: StyleObject;
  readonly componentDefaults?: StyleObject;
}

export function resolvePresentation(input: ResolveInput): ResolvedPresentation {
  const issues: string[] = [];
  const entry = PRESET_CATALOG[input.preset];
  const bindings: Record<string, string> = {};
  if (!entry) {
    issues.push(`preset:unknown:${input.preset}`);
    return { preset: input.preset, basePreset: input.preset, values: {}, provenance: {}, issues, bindings };
  }
  const baseEntry = entry.recipeOf ? PRESET_CATALOG[entry.recipeOf] : entry;
  const basePreset = entry.recipeOf ?? input.preset;
  if (!baseEntry) {
    issues.push(`preset:unknown_recipe:${input.preset}`);
    return { preset: input.preset, basePreset, values: {}, provenance: {}, issues, bindings };
  }
  if (!(baseEntry.components ?? []).includes(input.component)) {
    issues.push(`preset:unsupported_component:${input.preset}:${input.component}`);
  }
  if (input.instance && (input.instance.preset !== input.preset || input.instance.version !== 1)) {
    issues.push('instance:preset_mismatch');
  }
  const values: Record<string, StyleValue> = {};
  const provenance: Record<string, ProvenanceEntry> = {};
  const apply = (layer: StyleObject | undefined, source: ProvenanceEntry): void => {
    if (layer) mergeLayer(values, layer, source, '', provenance, issues);
  };
  apply(input.engine, { layer: 'engine' });
  if (input.componentDefaults) apply(input.componentDefaults, { layer: 'component', ref: input.component });
  if (input.worldRef) {
    const resolved = resolveWorldDefinition(input.world, input.worldRef.category, input.worldRef.ref, `world/${input.worldRef.category}`, issues);
    apply(resolved.style, { layer: 'world-style', ref: resolved.chain.join('>') });
  }
  if (baseEntry.defaults) apply(baseEntry.defaults, { layer: 'preset', ref: basePreset });
  if (entry.recipeOf && entry.defaults) apply(entry.defaults, { layer: 'preset', ref: input.preset });
  if (input.instance?.bindings) {
    for (const [role, ref] of Object.entries(input.instance.bindings)) {
      if (!ref || typeof ref.id !== 'string' || !Number.isInteger(ref.version) || ref.version < 1) {
        issues.push(`bindings/${role}:invalid_reference`);
        continue;
      }
      if (Object.hasOwn(bindings, role)) issues.push(`bindings/${role}:duplicate_binding`);
      bindings[role] = `${ref.id}@${ref.version}`;
    }
    for (const required of baseEntry.requiredBindings ?? []) {
      if (!bindings[required]) issues.push(`bindings/${required}:missing_required_binding`);
    }
  }
  if (input.instance?.overrides) apply(input.instance.overrides, { layer: 'instance', ref: input.instance.session_id });
  checkResolvedLimits(values, issues);
  return { preset: input.preset, basePreset, values, provenance, issues, bindings };
}
