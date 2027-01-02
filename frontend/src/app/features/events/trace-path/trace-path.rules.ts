import { isTraceStory, type TraceStoryConfig } from './trace-story.rules';
import type { GesturePoint, GestureShape } from '../../../models/gesture.types';
import { matchesGesture } from '../gesture/path-match';
import type { InstructionAudioConfig } from '../../../models/instruction.types';

export interface TraceConfig extends Omit<GestureShape, 'path'>, InstructionAudioConfig {
  readonly id: string;
  readonly question: string;
  readonly mode: 'trace' | 'connect' | 'contour' | 'route' | 'free';
  readonly strokes: readonly (readonly GesturePoint[])[];
  readonly stroke_order?: boolean;
  readonly width?: number;
  readonly illustration?: string;
  readonly story?: TraceStoryConfig;
  readonly time_limit_ms?: number;
}

export function isTraceConfig(value: unknown): value is TraceConfig {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const c = value as Record<string, unknown>;
  const number = (x: unknown, min: number, max: number): x is number =>
    typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
  const point = (p: unknown): p is GesturePoint => Array.isArray(p) && p.length === 2 && p.every(v => number(v, 0, 1));
  if (typeof c['id'] !== 'string' || !/^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/.test(c['id']) ||
      typeof c['question'] !== 'string' || !c['question'].trim() ||
      !['trace', 'connect', 'contour', 'route', 'free'].includes(String(c['mode'])) ||
      !Array.isArray(c['strokes']) || c['strokes'].length > 12 ||
      (c['mode'] !== 'free' && !c['strokes'].length && c['story']===undefined)) return false;
  if(c['story']!==undefined&&(c['mode']!=='trace'||c['strokes'].length!==0||c['time_limit_ms']!==undefined||c['anchored']===false||c['min_size']!==undefined||c['max_size']!==undefined||c['stroke_order']===false||c['guide']==='memory'||!isTraceStory(c['story'])))return false;
  if (!c['strokes'].every(stroke => Array.isArray(stroke) && stroke.length >= 2 && stroke.length <= 64 &&
      stroke.every(point) && stroke.some(p => Math.hypot(p[0] - stroke[0][0], p[1] - stroke[0][1]) >= .03))) return false;
  if (c['mode'] === 'contour' && c['strokes'].some(s => Math.hypot(s[0][0] - s.at(-1)[0], s[0][1] - s.at(-1)[1]) > .05)) return false;
  return (c['guide'] === undefined || ['trace', 'faint', 'memory'].includes(String(c['guide']))) &&
    ['anchored', 'ordered', 'direction', 'alternative', 'stroke_order'].every(key => c[key] === undefined || typeof c[key] === 'boolean') &&
    (c['tolerance'] === undefined || number(c['tolerance'], .025, .25)) &&
    (c['coverage'] === undefined || number(c['coverage'], .75, 1)) &&
    (c['width'] === undefined || number(c['width'], 1, 8)) &&
    (c['min_size'] === undefined || number(c['min_size'], .02, .8)) &&
    (c['max_size'] === undefined || number(c['max_size'], .1, 1)) &&
    Number(c['min_size'] ?? .02) <= Number(c['max_size'] ?? 1) &&
    (c['time_limit_ms'] === undefined || number(c['time_limit_ms'], 5000, 180000)) &&
    ['illustration', 'question_audio_path'].every(key => c[key] === undefined || typeof c[key] === 'string');
}

/** Match a stroke using exactly the same normalisation and arc-length recogniser as spells. */
export function findTraceStroke(config: TraceConfig, points: readonly GesturePoint[],
  completed: readonly number[]): number {
  const shape = { ...config, anchored: config.anchored ?? true, min_size: config.min_size ?? .02,
    tolerance: config.tolerance ?? .09, coverage: config.coverage ?? .92 };
  const open = config.strokes.map((_, i) => i).filter(i => !completed.includes(i));
  for (const index of config.stroke_order === false ? open : open.slice(0, 1)) {
    if (matchesGesture(points, { ...shape, path: config.strokes[index] })) return index;
  }
  return -1;
}

/** Feedback is advisory: only findTraceStroke may validate a drawn stroke. */
export function traceGuideProgress(config: TraceConfig, drawn: readonly GesturePoint[],
  index: number): { percent:number; next:GesturePoint | null; near:boolean } {
  const guide = config.strokes[index];
  if (!guide?.length || config.anchored === false) return {percent:0,next:null,near:true};
  const tolerance = config.tolerance ?? .09;
  const first = drawn[0];
  const distance = (a: GesturePoint,b: GesturePoint) => Math.hypot(a[0]-b[0],a[1]-b[1]);
  // Use the nearest allowed end point, but never alter official stroke acceptance.
  const path = first && !config.direction && distance(first, guide.at(-1)!) < distance(first, guide[0])
    ? [...guide].reverse() : guide;
  const pathLength = path.slice(1).reduce((sum,p,i) => sum + distance(path[i],p),0);
  const sampleStep = Math.max(.025,pathLength/96);
  const samples: GesturePoint[] = [path[0]];
  for (let i=1;i<path.length;i++) {
    const a=path[i-1], b=path[i], steps=Math.max(1,Math.ceil(distance(a,b)/sampleStep));
    for (let n=1;n<=steps;n++) samples.push([a[0]+(b[0]-a[0])*n/steps,a[1]+(b[1]-a[1])*n/steps]);
  }
  if (!first || distance(first,path[0]) > tolerance) return {percent:0,next:path[0],near:false};
  let checkpoint=0, low=0;
  // Match progressively instead of awarding progress when a pointer simply jumps to the end.
  for (const sample of samples) {
    let found=false;
    for (let i=low;i<drawn.length;i++) {
      if (distance(drawn[i], sample) <= tolerance ||
          (i>0 && segmentPointDistance(drawn[i-1],drawn[i],sample) <= tolerance)) {
        low=Math.max(low,i); found=true; break;
      }
    }
    if (!found) break;
    checkpoint++;
  }
  const last=drawn.at(-1)!;
  return {percent:Math.round(100*checkpoint/samples.length),next:samples[Math.min(checkpoint,samples.length-1)],
    near: path.some((point,i) => distance(last,point)<=tolerance ||
      (i>0 && segmentPointDistance(path[i-1],point,last)<=tolerance))};
}

export function segmentPointDistance(a:GesturePoint,b:GesturePoint,p:GesturePoint): number {
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const t=dx || dy ? Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy))) : 0;
  return Math.hypot(a[0]+dx*t-p[0],a[1]+dy*t-p[1]);
}

/** First ordered contact of a swept segment with the target circle, at or after minFraction. */
export function checkpointContact(a:GesturePoint,b:GesturePoint,p:GesturePoint,radius:number,minFraction=0):number|null {
  const dx=b[0]-a[0],dy=b[1]-a[1],x=a[0]-p[0],y=a[1]-p[1],aa=dx*dx+dy*dy;
  const startX=x+dx*minFraction,startY=y+dy*minFraction;
  if(startX*startX+startY*startY<=radius*radius)return minFraction;
  if(!aa)return null;
  const bb=2*(x*dx+y*dy),cc=x*x+y*y-radius*radius,disc=bb*bb-4*aa*cc;
  if(disc<0)return null;
  const t=(-bb-Math.sqrt(disc))/(2*aa);
  return t>=minFraction&&t<=1?t:null;
}
