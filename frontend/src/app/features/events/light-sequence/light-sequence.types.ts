import { LIGHT_SEQUENCE_MODES } from '../../../models/content.types';
import type { LightSequenceConfig, LightSignal, MusicStudioConfig, StudioArtControls, StudioArtRect, StudioArtSlider } from '../../../models/content.types';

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

  const studio=candidate.music_studio;
  if(studio!==undefined){
    if(!studio||candidate.mode!=='free_play'||sequence.length!==0||signals.length!==13||!candidate.instrument_background||
       !signals.every(s=>s.hit_shape==='rectangle'&&s.height!==undefined&&!!s.key)||new Set(signals.map(s=>s.key?.toLowerCase())).size!==13||
       !Array.isArray(studio.black_keys)||studio.black_keys.length!==5||new Set(studio.black_keys).size!==5||!studio.black_keys.every(id=>ids.has(id))||!validStudioGeometry(signals,studio.black_keys)||
       !Array.isArray(studio.banks)||studio.banks.length!==4||new Set(studio.banks.map((b:MusicStudioConfig['banks'][number])=>b?.id)).size!==4||
       !studio.banks.every((b:MusicStudioConfig['banks'][number])=>!!b&&['piano','guitar','synth','drums'].includes(b.id)&&Array.isArray(b.samples)&&b.samples.length===13&&new Set(b.samples.map((x:MusicStudioConfig['banks'][number]['samples'][number])=>x?.signal_id)).size===13&&b.samples.every((x:MusicStudioConfig['banks'][number]['samples'][number])=>!!x&&ids.has(x.signal_id)&&media(x.sound_asset_id)&&(x.semitones===undefined||integer(x.semitones,-12,12))))||
       !Array.isArray(studio.beats)||studio.beats.length!==4||new Set(studio.beats.map((b:MusicStudioConfig['beats'][number])=>b?.id)).size!==4||
       !studio.beats.every((b:MusicStudioConfig['beats'][number])=>!!b&&['pop','edm','lofi','hiphop'].includes(b.id)&&integer(b.bpm,60,180)&&Array.isArray(b.lanes)&&b.lanes.length>=1&&b.lanes.length<=4&&b.lanes.every((l:MusicStudioConfig['beats'][number]['lanes'][number])=>!!l&&media(l.sound_asset_id)&&Array.isArray(l.hits)&&l.hits.length>=1&&l.hits.length<=16&&new Set(l.hits).size===l.hits.length&&l.hits.every((h:unknown)=>integer(h,0,15))))||
       !studio.scratch||(!studio.art_controls&&!media(studio.scratch.sprite))||(studio.scratch.sprite!==undefined&&!media(studio.scratch.sprite))||!media(studio.scratch.sound_asset_id)||
       (studio.art_controls!==undefined&&!validStudioArt(studio.art_controls,signals))||
       (studio.volume!==undefined&&!integer(studio.volume,0,100))||(studio.bpm!==undefined&&!integer(studio.bpm,60,180)))return false;
  }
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

const integer=(v:unknown,min:number,max:number):boolean=>typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
const media=(v:unknown):boolean=>typeof v==='string'&&/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(v);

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

/** In a chromatic keyboard the shorter black keys cover the white keys below.
 * Follow actual visible topmost keys over a sweep, rather than sounding both
 * overlapping rectangles. The legacy non-overlapping sweep remains untouched. */
export function studioSweep(views:readonly LightSignalView[],from:InstrumentPoint,to:InstrumentPoint,previous:string|null,black:readonly string[]):{entered:LightSignalView[];current:string|null}{
  const order=[...views.filter(v=>!black.includes(v.id)),...views.filter(v=>black.includes(v.id))];
  const boundaries=[0,1];
  for(const view of order){
    if(view.x===undefined||view.y===undefined||view.size===undefined||view.height===undefined)continue;
    for(const [axis,center,extent] of [[0,view.x,view.size],[1,view.y,view.height]] as const){
      const delta=to[axis]-from[axis];if(Math.abs(delta)<1e-8)continue;
      for(const edge of [center-extent/2,center+extent/2]){
        const t=(edge-from[axis])/delta;if(t>0&&t<1)boundaries.push(t);
      }
    }
  }
  boundaries.sort((a,b)=>a-b);
  const topmost=[...order].reverse();
  const at=(t:number)=>topmost.find(v=>v.x!==undefined&&v.y!==undefined&&v.size!==undefined&&v.height!==undefined&&
    Math.abs(from[0]+(to[0]-from[0])*t-v.x)<v.size/2+1e-8&&Math.abs(from[1]+(to[1]-from[1])*t-v.y)<v.height/2+1e-8);
  const entered:LightSignalView[]=[];let last=previous;
  for(let i=1;i<boundaries.length;i++){
    if(boundaries[i]-boundaries[i-1]<1e-8)continue;
    const v=at((boundaries[i]+boundaries[i-1])/2);if(v&&v.id!==last)entered.push(v);last=v?.id??null;
  }
  const end=at(1);if(end&&end.id!==last)entered.push(end);
  return {entered,current:end?.id??null};
}

/** Black overlays may overlap neighbouring white keys, never each other.
 * Reject authored rectangles with inaccessible/hidden playable regions. */
export function validStudioGeometry(signals:readonly LightSignal[],blackKeys:readonly string[]):boolean{
  const whites=signals.filter(s=>!blackKeys.includes(s.id)).sort((a,b)=>a.x!-b.x!);
  const blacks=signals.filter(s=>blackKeys.includes(s.id)).sort((a,b)=>a.x!-b.x!);
  const overlap=(a:LightSignal,b:LightSignal)=>Math.min(a.x!+a.size!/2,b.x!+b.size!/2)-Math.max(a.x!-a.size!/2,b.x!-b.size!/2);
  if(whites.length!==8||blacks.length!==5||[...whites,...blacks].some(v=>[v.x,v.y,v.size,v.height].some(x=>!Number.isFinite(x))))return false;
  for(const list of [whites,blacks])for(let i=1;i<list.length;i++)if(overlap(list[i-1],list[i])>.05)return false;
  const gaps:number[]=[];
  for(const b of blacks){
    const covered=whites.map((w,i)=>({w,i})).filter(({w})=>overlap(w,b)>.05);
    if(covered.length!==2||covered[1].i!==covered[0].i+1||covered.some(({w})=>b.height!>=w.height!||
      b.y!+b.height!/2>=w.y!+w.height!/2||b.y!+b.height!/2<=w.y!-w.height!/2))return false;
    gaps.push(covered[0].i);
  }
  // C# D# | F# G# A#: no black key between E/F or B/C.
  return gaps.join(',')==='0,1,3,4,5';
}

/** Authored hit regions are disjoint from all other controls and piano keys.
 * The only permitted overlap is the existing chromatic black/white layering. */
export function validStudioArt(art:StudioArtControls,signals:readonly LightSignal[]):boolean {
  const valid=(r:StudioArtRect|undefined):r is StudioArtRect=>!!r&&[r.x,r.y,r.width,r.height].every(Number.isFinite)&&r.width>=1&&r.height>=1&&r.x-r.width/2>=0&&r.x+r.width/2<=100&&r.y-r.height/2>=0&&r.y+r.height/2<=100;
  const overlaps=(a:StudioArtRect,b:StudioArtRect)=>Math.abs(a.x-b.x)<(a.width+b.width)/2-.001&&Math.abs(a.y-b.y)<(a.height+b.height)/2-.001;
  const slider=(s:StudioArtSlider|undefined):s is StudioArtSlider=>!!s&&valid(s.track)&&valid(s.track_source)&&valid(s.handle)&&s.track.width>=s.handle.width&&s.track.height>s.handle.height&&Math.abs(s.track.x-s.handle.x)+s.handle.width/2<=s.track.width/2+.001&&Math.abs(s.track.y-s.handle.y)+s.handle.height/2<=s.track.height/2+.001;
  if(!art||!slider(art.volume)||!slider(art.tempo)||!art.banks||!art.beats)return false;
  const regions=[art.platter,art.volume.track,art.tempo.track,art.stop,...(['piano','guitar','synth','drums'] as const).map(id=>art.banks[id]),...(['pop','edm','lofi','hiphop'] as const).map(id=>art.beats[id])];
  if(!regions.every(valid))return false;
  const keys=signals.map(s=>({x:s.x!,y:s.y!,width:s.size!,height:s.height!}));
  return regions.every((r,i)=>!regions.slice(i+1).some(o=>overlaps(r,o))&&!keys.some(k=>overlaps(r,k)));
}
