import { LIGHT_SEQUENCE_MODES } from '../../../models/content.types';
import type { LightSequenceConfig, LightSignal } from '../../../models/content.types';

/** Form, Farbe und Ton hängen an der Stelle des Signals in `signals`. */
const SHAPES = ['circle', 'triangle', 'square', 'diamond', 'hexagon'] as const;
export type LightShape = (typeof SHAPES)[number];

export const DEFAULT_START_LENGTH = 2;

export interface LightSignalView {
  readonly id: string;
  readonly label: string;
  readonly image: string | undefined;
  readonly reaction?: LightSignal['reaction'];
  readonly shape: LightShape;
  readonly toneStep: number;
  readonly sound_asset_id?: string;
  readonly color?: string;
  readonly x?: number;
  readonly y?: number;
  readonly size?: number;
  readonly height?: number;
  readonly key?: string;
  readonly hit_shape?: LightSignal['hit_shape'];
  readonly hit_polygon?: readonly (readonly [number, number])[];
  readonly clip?: string;
}

/** Ein Platz der Reihe über den Signalen. */
export interface LightPlace {
  readonly number: number;
  readonly signal: LightSignalView | null;
  readonly isNext: boolean;
}

export function isLightSequenceConfig(config: unknown): config is LightSequenceConfig {
  const candidate = config as Partial<LightSequenceConfig> | null;
  const signals = candidate?.signals;
  const sequence = candidate?.sequence;
  if (
    typeof candidate?.question !== 'string' ||
    (candidate.question_simple !== undefined && typeof candidate.question_simple !== 'string') ||
    (candidate.question_audio_path !== undefined && typeof candidate.question_audio_path !== 'string') ||
    !LIGHT_SEQUENCE_MODES.some((mode: string) => mode === candidate.mode) ||
    !Array.isArray(signals) || signals.length < (candidate.mode==='count_taps' ? 1 : 2) || signals.length > ((candidate.mode === 'repeat' || candidate.mode === 'continue') ? SHAPES.length : 24) ||
    !signals.every(isLightSignal) ||
    !Array.isArray(sequence) || sequence.length < (candidate.mode === 'free_play' ? 0 : ['repeat','continue'].includes(candidate.mode ?? '') ? 3 : 1) || sequence.length > (['repeat','continue'].includes(candidate.mode ?? '') ? 10 : 64)
  ) {
    return false;
  }

  if(signals.some((s:LightSignal)=>s.height!==undefined&&(!candidate.instrument_background||s.hit_shape!=='rectangle'||
    typeof s.x!=='number'||typeof s.y!=='number'||typeof s.size!=='number'||
    ![s.x,s.y,s.size,s.height].every(Number.isFinite)||s.size<5||s.size>50||s.height<5||s.height>50||
    s.x-s.size/2<0||s.x+s.size/2>100||s.y-s.height/2<0||s.y+s.height/2>100)))return false;
  const ids = new Set(signals.map((signal: LightSignal) => signal.id));
  if (ids.size !== signals.length || !sequence.every((id: string) => ids.has(id))) return false;

  const { mode, start_length, hidden } = candidate;
  if (mode === 'repeat') {
    return hidden === undefined &&
      (start_length === undefined || isCount(start_length, sequence.length));
  }
  if (mode === 'continue') return start_length === undefined && isCount(hidden, 3) && sequence.length - hidden >= 3;
  if (start_length !== undefined || hidden !== undefined) return false;
  if (mode === 'count_taps' && signals.length !== 1) return false;
  if (candidate.timing_ms !== undefined &&
      (!Array.isArray(candidate.timing_ms) || candidate.timing_ms.length !== sequence.length || candidate.timing_ms.some((v,i,a) => !Number.isInteger(v) || v < 0 || (i > 0 && v <= a[i-1])))) return false;
  return true;
}

function isCount(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max;
}

function isLightSignal(value: unknown): value is LightSignal {
  if (typeof value !== 'object' || value === null) return false;
  const signal = value as Partial<LightSignal>;
  return typeof signal.id === 'string' && signal.id !== '' &&
    typeof signal.label === 'string' && signal.label.trim() !== '' &&
    (signal.image === undefined || (typeof signal.image === 'string' && signal.image !== '')) &&
    (signal.reaction === undefined || (signal.reaction === 'swing' && !!signal.image)) &&
    (signal.height===undefined || (typeof signal.height==='number' && Number.isFinite(signal.height) && signal.height>=5 && signal.height<=50)) &&
    (signal.hit_shape === undefined || ['circle','polygon','rectangle'].includes(signal.hit_shape)) &&
    (signal.hit_shape !== 'polygon' || (Array.isArray(signal.hit_polygon) && validPadPolygon(signal.hit_polygon))) &&
    (signal.hit_polygon === undefined || signal.hit_shape === 'polygon');
}

export function signalViews(signals: readonly LightSignal[]): readonly LightSignalView[] {
  return signals.map((signal: LightSignal, index: number) => ({
    id: signal.id,
    label: signal.label,
    image: signal.image, reaction:signal.reaction,
    shape: signal.shape ?? SHAPES[index % SHAPES.length] ?? 'circle',
    toneStep: index % SHAPES.length,
    sound_asset_id: signal.sound_asset_id,
    color: signal.color,
    x: signal.x, y: signal.y, size: signal.size, height:signal.height, key: signal.key,
    hit_shape:signal.hit_shape, hit_polygon:signal.hit_polygon,
    clip: padClip(signal),
  }));
}

/** `ids` enthält je Platz das sichtbare Signal oder `null`, der erste leere Platz ist dran. */
export function lightPlaces(
  ids: readonly (string | null)[],
  signals: readonly LightSignalView[],
): readonly LightPlace[] {
  const next = ids.indexOf(null);

  return ids.map((id: string | null, index: number) => ({
    number: index + 1,
    signal: signals.find((signal: LightSignalView) => signal.id === id) ?? null,
    isNext: index === next,
  }));
}

function validPadPolygon(points: readonly (readonly [number,number])[]):boolean {
  if(points.length<3||points.length>24||!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=100)))return false;
  const area=points.reduce((sum,p,i)=>{const next=points[(i+1)%points.length];return sum+p[0]*next[1]-p[1]*next[0];},0);
  return Math.abs(area)>1;
}

function padClip(signal:LightSignal):string|undefined {
  if(signal.hit_shape==='circle')return 'circle(50%)';
  if(signal.hit_shape==='polygon'&&signal.hit_polygon&&validPadPolygon(signal.hit_polygon))
    return 'polygon('+signal.hit_polygon.map(([x,y])=>x+'% '+y+'%').join(',')+')';
  if(signal.hit_shape==='rectangle')return 'inset(0)';
  return undefined;
}

/** Pointer trifft exakt dieselbe lokal normalisierte Zone, die das CSS zeichnet. */
export function hitPad(view:LightSignalView,x:number,y:number):boolean {
  if(x<0||x>100||y<0||y>100)return false;
  if(view.hit_shape==='circle')return Math.hypot(x-50,y-50)<=50;
  if(view.hit_shape==='polygon'&&view.hit_polygon){
    let inside=false;
    const points=view.hit_polygon;
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [a,b]=points[i], [c,d]=points[j];
      if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
    }
    return inside;
  }
  return true;
}

/** Actual rectangular instrument keys traversed in segment order, including
 * keys skipped between two browser pointer samples. */
export type InstrumentPoint=readonly [number,number];
export function sweptInstrumentKeys(views:readonly LightSignalView[],from:InstrumentPoint,to:InstrumentPoint,previous:string|null):{entered:LightSignalView[];current:string|null}{
  const hits:{view:LightSignalView;enter:number;end:boolean}[]=[];
  for(const view of views){
    if(view.hit_shape!=='rectangle'||view.x===undefined||view.y===undefined||view.size===undefined||view.height===undefined)continue;
    const min=[view.x-view.size/2,view.y-view.height/2],max=[view.x+view.size/2,view.y+view.height/2];
    let enter=0,exit=1;
    for(let axis=0;axis<2;axis++){
      const delta=to[axis]-from[axis];
      if(Math.abs(delta)<1e-8){if(from[axis]<min[axis]||from[axis]>max[axis]){exit=-1;break;}continue;}
      const a=(min[axis]-from[axis])/delta,b=(max[axis]-from[axis])/delta;
      enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
    }
    if(exit>=enter&&exit>=0&&enter<=1)hits.push({view,enter,end:to.every((n,i)=>n>=min[i]&&n<=max[i])});
  }
  hits.sort((a,b)=>a.enter-b.enter);
  const current=hits.filter(hit=>hit.end).at(-1)?.view.id??null;
  return {entered:hits.filter(hit=>hit.view.id!==previous).map(hit=>hit.view),current};
}
