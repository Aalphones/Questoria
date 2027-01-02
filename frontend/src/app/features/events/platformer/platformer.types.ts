import { isProfileV2, platformerProfileV2, platformerSpec } from './dynamic-profile';
import {isControlArt} from '../../../services/control-art';
import {
  PlatformerConfig,
  PlatformerGate,
  PlatformerLine,
  PlatformerLook,
} from '../../../models/content.types';
import { isPlatformerSpells } from '../gesture/gesture.types';
import { GateRule } from './gates';
import type { PlatformerPhysicsProfile } from './dynamic-profile';
import { Level, parseLevel } from './level';

const MAX_GATES = 5;
const MIN_ANSWERS = 2;
const MAX_ANSWERS = 3;
const MAX_LINES = 10;

/**
 * Taugt die aufgelöste Konfiguration als Kletterlevel? Das Level wird dafür ganz gelesen: Ein Tor
 * ohne Frage oder eine Tür zu viel soll im Fehlerpfad landen, nicht mitten im Spiel.
 */
export function isPlatformerConfig(config: unknown): config is PlatformerConfig {
  if (!isRecord(config)||!isControlArt(config['control_art'])) {
    return false;
  }

  const { level, gates = [], loot = {}, lines = [], look = {}, spells = [] } = config;
  if(config['presentation_profile']!==undefined&&config['presentation_profile']!=='multiplane_v1'||
    config['ambience_asset_id']!==undefined&&!isText(config['ambience_asset_id']))return false;

  if (!isListOf(level, isText) || !isListOf(gates, isGate) || gates.length > MAX_GATES) {
    return false;
  }

  if (!isPlatformerSpells(spells, level)) return false;

  if (!isListOf(lines, isLine) || lines.length > MAX_LINES) {
    return false;
  }

  if (!isRecord(loot) || !Object.values(loot).every(isText) || !isLook(look)) {
    return false;
  }

  try {
    // `parseLevel` erlaubt mehrere Türen, die Prüflevel in `tools/platformer/` nutzen das.
    const parsed=readLevel(level,gates);
    if(config['physics_profile']!==undefined){
      if(spells.length!==0)return false;
      if (isProfileV2(config['physics_profile'] as PlatformerPhysicsProfile)) platformerProfileV2(config['physics_profile'], parsed);
      else platformerSpec(config['physics_profile'],parsed);
    }
    return parsed.doors.length===1;
  } catch (error: unknown) {
    console.warn('Kletterlevel nicht spielbar:', error);

    return false;
  }
}

/** @throws Error mit Zeile und Spalte, wenn Level und Fragen nicht zusammenpassen. */
export function readLevel(rows: readonly string[], gates: readonly PlatformerGate[] = []): Level {
  return parseLevel(rows, {
    gates: gates.map((gate: PlatformerGate): GateRule => ({
      answerCount: gate.answers.length,
      correctAnswer: gate.correct_index,
    })),
  });
}

function isGate(value: unknown): value is PlatformerGate {
  if (!isRecord(value)) {
    return false;
  }

  const { question, answers, correct_index: correctIndex } = value;

  return (
    isText(question) &&
    isListOf(answers, isAnswer) &&
    answers.length >= MIN_ANSWERS &&
    answers.length <= MAX_ANSWERS &&
    typeof correctIndex === 'number' &&
    Object.hasOwn(answers, correctIndex)
  );
}

function isAnswer(value: unknown): value is PlatformerGate['answers'][number] {
  return isRecord(value) && isText(value['label']);
}

function isLine(value: unknown): value is PlatformerLine {
  return (
    isRecord(value) &&
    Number.isInteger(value['at']) &&
    isText(value['speaker_name']) &&
    isText(value['text'])
  );
}

function isLook(value: unknown): value is PlatformerLook {
  if (!isRecord(value)) {
    return false;
  }

  const { hero = {}, companion, umbrella, lantern, segments = [], layers = [], foreground = [], terrain_chunks = [], tiles = {} } = value;

  if (!isRecord(hero) || !isRecord(tiles)) {
    return false;
  }

  const { idle, run = [], stride, jump, landing } = hero;
  const singleSprites = [idle, jump, landing, companion].filter((sprite: unknown) => sprite !== undefined);

  return (
    areImages(singleSprites, 'sprite') &&
    areImages([umbrella, lantern].filter(prop => prop !== undefined), 'prop') &&
    areImages(run, 'sprite') &&
    (stride === undefined || (typeof stride === 'number' && stride > 0)) &&
    areImages(layers, 'background') &&
    Array.isArray(foreground)&&foreground.length<=2&&foreground.every((entry:unknown)=>isRecord(entry)&&isText(entry['background'])&&
      (entry['height_share']===undefined||typeof entry['height_share']==='number'&&Number.isFinite(entry['height_share'])&&entry['height_share']>=.1&&entry['height_share']<=.45)) &&
    Array.isArray(terrain_chunks)&&terrain_chunks.length<=320&&terrain_chunks.every((chunk:unknown)=>isRecord(chunk)&&isText(chunk['prop'])&&
      (chunk['kind']==='solid'||chunk['kind']==='platform')&&['x','y','width','height'].every(key=>Number.isInteger(chunk[key]))&&
      Number(chunk['x'])>=0&&Number(chunk['y'])>=0&&Number(chunk['width'])>0&&Number(chunk['height'])>0&&
      Number(chunk['x'])+Number(chunk['width'])<=160&&Number(chunk['y'])+Number(chunk['height'])<=40&&
      (chunk['kind']!=='platform'||chunk['height']===1)&&
      (chunk['decorative_overhang']===undefined||typeof chunk['decorative_overhang']==='boolean'))&&
    areImages(Object.values(tiles), 'prop') &&
    Array.isArray(segments) &&
    segments.every(isSegment)
  );
}

function isSegment(value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }

  const { from, to, name, facade } = value;

  return (
    typeof from === 'number' &&
    typeof to === 'number' &&
    from <= to &&
    isText(name) &&
    (facade === undefined || areImages([facade], 'prop'))
  );
}

function areImages(value: unknown, field: 'sprite' | 'background' | 'prop'): boolean {
  return (
    Array.isArray(value) && value.every((image: unknown) => isRecord(image) && isText(image[field]))
  );
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value !== '';
}

function isListOf<T>(value: unknown, isItem: (item: unknown) => item is T): value is readonly T[] {
  return Array.isArray(value) && value.every((item: unknown) => isItem(item));
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
