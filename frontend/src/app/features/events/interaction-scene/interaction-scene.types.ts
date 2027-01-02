import {validRecipe,type RecipeSpec} from '../../../models/learning/recipe-rules';
import {motionId} from '../../../services/motion/motion';
export interface Region {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly object_id?: string;
}
export interface Condition {
  readonly key: string;
  readonly min: number;
}
export interface StateVariable {
  readonly id: string;
  readonly label: string;
  readonly initial: number;
  readonly max: number;
  readonly value?:number;
}
export interface SceneLayer extends Region {
  readonly id: string;
  readonly sprite: string;
  readonly motion_id?: string;
  readonly when?: Condition;
  readonly z?: number;
  readonly idle?: Clip;
  readonly attachment?: { readonly layer: string; readonly anchor: string; readonly offset_x?: number; readonly offset_y?: number };
}
export interface Frame {
  readonly sprite: string;
  readonly anchors?: readonly { readonly id: string; readonly x: number; readonly y: number }[];
}
export interface Clip {
  readonly frames: readonly Frame[];
  readonly frame_ms?: number;
  readonly loop?: boolean;
}
export interface Scene {
  readonly id: string;
  readonly label: string;
  readonly background: string;
  readonly aspect?: number;
  readonly stage?: import('../../../models/content.types').StorybookStage;
  readonly duration_ms?: number;
  readonly layers: readonly SceneLayer[];
}
export interface Tool {
  readonly id: string;
  readonly label: string;
  readonly sprite?: string;
  readonly home?: Region & {readonly scene:string};
}
export interface Mutation {
  readonly key: string;
  readonly mode: 'add' | 'set';
  readonly value: number;
}
export interface Action {
  readonly id: string;
  readonly scene: string;
  readonly label: string;
  readonly prompt: string;
  readonly audio_path?: string;
  readonly tool: string;
  readonly zone: Region;
  readonly gesture: 'tap' | 'drop' | 'stroke' | 'hold';
  readonly goal?: number;
  readonly optional?: boolean;
  readonly repeatable?: boolean;
  readonly after?: readonly string[];
  readonly requires?: readonly Condition[];
  readonly changes?: readonly Mutation[];
  readonly recipe?:RecipeSpec;
  readonly recipe_alternative?:number;
  readonly next_scene?: string;
  readonly reaction?: Clip & { readonly layer: string };
  readonly mask_remove?: readonly string[];
  readonly mask?: { readonly sprite: string; readonly cells?: readonly number[] };
  readonly effect?: 'clean' | 'foam' | 'water' | 'sparkle' | 'dust' | 'feed';
  readonly motion_id?: string;
  readonly success?: string;
  readonly feedback_asset_id?: string;
  readonly sound_asset_id?: string;
}
export interface InteractionConfig {
  readonly presentation?: import('../../../models/content.types').ScenePresentationConfig;
  readonly mode: 'guided' | 'free' | 'process';
  readonly scored?: boolean;
  readonly start_scene: string;
  readonly scenes: readonly Scene[];
  readonly tools: readonly Tool[];
  readonly variables: readonly StateVariable[];
  readonly actions: readonly Action[];
  readonly scene_choice?: boolean;
  readonly allow_skip?: boolean;
  readonly help?: 'always' | 'on_request';
  readonly end_text?: string;
}
export interface InteractionState {
  readonly scene: string;
  readonly values: readonly number[];
  readonly completed: readonly string[];
  // A small 6x6 coverage mask (unique indexes) per action; hold/tap counts use counters.
  readonly progress: Readonly<Record<string, readonly number[]>>;
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const bounded = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const integer = (value: unknown, min: number, max: number): value is number =>
  bounded(value, min, max) && Number.isInteger(value);
const string = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const id = (value: unknown): value is string => string(value) && /^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/.test(value) &&
  !['__proto__', 'constructor', 'prototype'].includes(value);
function unique(items: unknown, max: number, min = 0): items is (Record<string, unknown> & { id: string })[] {
  return Array.isArray(items) && items.length >= min && items.length <= max &&
    items.every(item => record(item) && id(item['id'])) &&
    new Set(items.map(item => item.id)).size === items.length;
}
function region(value: unknown): value is Region {
  return record(value) && bounded(value['x'], 0, 1) && bounded(value['y'], 0, 1) &&
    bounded(value['width'], .04, 1) && bounded(value['height'], .04, 1) &&
    value['x'] + value['width'] <= 1.00001 && value['y'] + value['height'] <= 1.00001;
}
function clip(value: unknown): boolean {
  return record(value) && Array.isArray(value['frames']) && value['frames'].length >= 1 &&
    value['frames'].length <= 24 && value['frames'].every(frame => record(frame) && string(frame['sprite']) &&
      (frame['anchors'] === undefined || (unique(frame['anchors'], 12) && frame['anchors'].every(a =>
        bounded(a['x'], 0, 1) && bounded(a['y'], 0, 1))))) &&
    (value['frame_ms'] === undefined || integer(value['frame_ms'], 50, 2000)) &&
    (value['loop'] === undefined || typeof value['loop'] === 'boolean');
}
function sameMaskCells(a:unknown,b:unknown):boolean{
  const left=record(a)&&Array.isArray(a['cells'])?a['cells']:undefined;
  const right=record(b)&&Array.isArray(b['cells'])?b['cells']:undefined;
  return !left&&!right||!!left&&!!right&&left.length===right.length&&left.every(c=>right.includes(c));
}
export function isInteractionConfig(value: unknown): value is InteractionConfig {
  if (!record(value) || !['guided', 'free', 'process'].includes(String(value['mode'])) ||
      !unique(value['scenes'], 8, 1) || !unique(value['tools'], 12, 1) ||
      !unique(value['variables'], 20) || !unique(value['actions'], 24, 1)) return false;
  if (value['scored'] === true && (value['mode'] !== 'process' || value['allow_skip'] === true)) return false;
  const { scenes, tools, variables, actions } = value;
  const condition = (v: unknown): boolean => record(v) && variables.some(variable =>
    variable.id === v['key'] && integer(v['min'], 0, Number(variable['max'])));
  if (!scenes.some(scene => scene.id === value['start_scene']) ||
      !variables.every(v => string(v['label']) && integer(v['max'], 1, 1000) && integer(v['initial'], 0, v['max'])&&(v['value']===undefined||integer(v['value'],0,1000000))) ||
      !tools.every(tool => string(tool['label']) && (tool['sprite'] === undefined || string(tool['sprite'])) &&
      (tool['home'] === undefined || (string(tool['sprite']) && region(tool['home']) && scenes.some(s=>s.id===(tool['home'] as Record<string,unknown>)['scene'])))) ||
      !scenes.every(scene => string(scene['label']) && string(scene['background']) &&
        (scene['aspect']===undefined || bounded(scene['aspect'],.5,3)) &&
        unique(scene['layers'], 16) && scene['layers'].every(layer => region(layer) && string(layer['sprite']) &&
          (layer['motion_id'] === undefined || motionId(layer['motion_id'])) && (layer['when'] === undefined || condition(layer['when'])) && (layer['idle'] === undefined || clip(layer['idle']))))) return false;
  for (const scene of scenes) {
    if (!Array.isArray(scene['layers'])) return false;
    for (const layer of scene['layers']) {
      const attach = layer.attachment;
      if (attach !== undefined && (!record(attach) || !id(attach['anchor']) ||
          !scene['layers'].some(other => other.id === attach['layer'] && other.id !== layer.id && !other.attachment) ||
          (attach['offset_x'] !== undefined && !bounded(attach['offset_x'], -.5, .5)) ||
          (attach['offset_y'] !== undefined && !bounded(attach['offset_y'], -.5, .5)))) return false;
    }
  }
  for (const action of actions) {
    const scene = scenes.find(item => action['scene'] === item.id);
    if(action['recipe']!==undefined){
      const recipe=action['recipe'] as RecipeSpec;
      if(action['changes']!==undefined||!validRecipe(recipe)||
        (action['recipe_alternative']!==undefined&&!integer(action['recipe_alternative'],0,recipe.alternatives?.length??0))||
        (recipe.match==='ordered'&&new Set(recipe.inputs.map(a=>a.kind)).size!==recipe.inputs.length))return false;
      for(const amount of [...recipe.inputs,...recipe.outputs,...(recipe.alternatives??[]).flat(),...(recipe.requires??[])]){
        const variable=variables.find(v=>v.id===amount.kind);
        if(!variable||amount.count>Number(variable['max'])||
          (amount.value!==undefined&&amount.value!==variable['value'])||
          (recipe.conserve_value&&variable['value']===undefined))return false;
      }
      if([recipe.outputs,...(recipe.alternatives??[])].flat().some(a=>
        a.value!==variables.find(v=>v.id===a.kind)?.['value']))return false;
    }else if(action['recipe_alternative']!==undefined)return false;
    const mask=action['mask'];
    if(record(mask) && mask['cells']!==undefined){
      const cells=mask['cells'];
      if(action['gesture']!=='stroke'||!Array.isArray(cells)||!cells.length||cells.length>36||
        !cells.every(c=>integer(c,0,35))||new Set(cells).size!==cells.length||
        (action['goal']!==undefined&&action['goal']!==cells.length))return false;
    }
    if (!scene || (action['motion_id'] !== undefined && !motionId(action['motion_id'])) || (action['mask'] !== undefined && (!record(action['mask']) || !string(action['mask']['sprite']))) || !string(action['label']) || !string(action['prompt']) || !tools.some(t => t.id === action['tool']) ||
        !region(action['zone']) || !['tap', 'drop', 'stroke', 'hold'].includes(String(action['gesture'])) ||
        (action['goal'] !== undefined && !integer(action['goal'], 1, action['gesture'] === 'stroke' ? 36 : 20)) ||
        (action['after'] !== undefined && (!Array.isArray(action['after']) || !action['after'].every(a =>
          a !== action.id && actions.some(other => other.id === a)))) ||
        (action['requires'] !== undefined && (!Array.isArray(action['requires']) || !action['requires'].every(condition))) ||
        (action['changes'] !== undefined && (!Array.isArray(action['changes']) || !action['changes'].every(change =>
          record(change) && variables.some(variable => variable.id === change['key'] && integer(change['value'],
            change['mode'] === 'add' ? -Number(variable['max']) : 0, Number(variable['max']))) &&
          ['set', 'add'].includes(String(change['mode']))))) ||
        (action['next_scene'] !== undefined && !scenes.some(s => s.id === action['next_scene'])) ||
        (action['reaction'] !== undefined && (!record(action['reaction']) || !clip(action['reaction']) ||
          !Array.isArray(scene['layers']) || !scene['layers'].some(layer => layer.id === (action['reaction'] as Record<string, unknown>)['layer'])))) return false;
  }
  for (const scene of scenes) {
    const layers=scene['layers'];
    if(!Array.isArray(layers)) return false;
    for(const layer of layers){
      if(layer.motion_id===undefined)continue;
      if(layer.attachment || layers.some(other=>other.attachment?.layer===layer.id) ||
        actions.some(a=>a['scene']===scene.id && region(a['zone']) &&
          layer.x<a['zone'].x+a['zone'].width && layer.x+layer.width>a['zone'].x &&
          layer.y<a['zone'].y+a['zone'].height && layer.y+layer.height>a['zone'].y))return false;
    }
  }
  for (const action of actions) {
    if (action['mask_remove'] !== undefined && (!Array.isArray(action['mask_remove']) ||
        action['gesture'] !== 'stroke' || !action['mask_remove'].every(id =>
          actions.some(other => other.id === id && other['scene'] === action['scene'] &&
            other['gesture'] === 'stroke' && region(other['zone']) && region(action['zone']) &&
            other['zone'].x === action['zone'].x && other['zone'].y === action['zone'].y &&
            other['zone'].width === action['zone'].width && other['zone'].height === action['zone'].height && id !== action.id &&
            sameMaskCells(action['mask'],other['mask']))))) return false;
  }
  const reached = new Set<string>();
  let previousSize = -1;
  while (previousSize !== reached.size) {
    previousSize = reached.size;
    for (const a of actions) if (!Array.isArray(a['after']) || a['after'].every(id => reached.has(id))) reached.add(a.id);
  }
  return reached.size === actions.length && (value['mode'] === 'free' || actions.some(a => !a['optional']));
}
