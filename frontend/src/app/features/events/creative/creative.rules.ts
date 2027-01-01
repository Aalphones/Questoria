import type { GesturePoint } from '../../../models/gesture.types';

export interface PaintColor { readonly id: string; readonly label: string; readonly hex: string }
export interface PaintRegion {
  readonly id: string;
  readonly label: string;
  readonly points: readonly GesturePoint[];
  readonly target?: string;
}
export interface Sticker {
  readonly id: string;
  readonly label: string;
  readonly image?: string;
  readonly symbol?: string;
}
export interface MixRule { readonly ingredients: readonly [string, string]; readonly result: string }
export interface PaintingArt {
  readonly palette: string;
  readonly dab: string;
  readonly brush: string;
  readonly erase: string;
  readonly undo: string;
  readonly aspect: number;
  /** Centers in the unrotated original palette image; the page repeats this physical layout. */
  readonly positions: readonly GesturePoint[];
}
export interface CreativeConfig {
  readonly id: string;
  readonly question: string;
  readonly question_audio_path?: string;
  readonly mode: 'free' | 'paint' | 'mix' | 'pattern' | 'collage' | 'gallery';
  readonly palette: readonly PaintColor[];
  readonly painting_art?: PaintingArt;
  readonly background?: string;
  readonly regions?: readonly PaintRegion[];
  readonly stickers?: readonly Sticker[];
  readonly mix_rules?: readonly MixRule[];
  readonly mix_target?: string;
  readonly layers?: number;
  readonly frames?: number;
  readonly work_id?: string;
}
export interface DrawStroke {
  readonly color: string;
  readonly size: number;
  readonly layer: number;
  readonly points: readonly GesturePoint[];
}
export interface PlacedSticker {
  readonly id: string;
  readonly layer: number;
  readonly point: GesturePoint;
  readonly rotation: number;
  readonly size: number;
}
export interface Artwork {
  readonly fills: Readonly<Record<string, string>>;
  readonly strokes: readonly DrawStroke[];
  readonly stickers: readonly PlacedSticker[];
}
export const emptyArtwork = (): Artwork => ({ fills: {}, strokes: [], stickers: [] });
export const MAX_STROKES = 120;
export const MAX_STROKE_POINTS = 128;
export const MAX_ART_POINTS = 8192;
/** Six fully occupied frames of quantized points fit comfortably below this bound. */
export const MAX_WORK_BYTES = 1000000;

export function quantizePoint(x: number, y: number): GesturePoint {
  const axis = (value: number): number => Number.isFinite(value) ? Math.round(Math.max(0, Math.min(1, value)) * 1000) / 1000 : .5;
  return [axis(x), axis(y)];
}
export function boundedStrokePoints(points: readonly GesturePoint[]): readonly GesturePoint[] {
  return points.length > MAX_STROKE_POINTS
    ? points.filter((_, n) => n % 2 === 0 || n === points.length - 1) : points;
}
export function canAddStroke(art: Artwork, stroke: DrawStroke): boolean {
  return art.strokes.length < MAX_STROKES && stroke.points.length <= MAX_STROKE_POINTS &&
    art.strokes.reduce((count, item) => count + item.points.length, 0) + stroke.points.length <= MAX_ART_POINTS;
}
export function pointInRegion(point: GesturePoint, points: readonly GesturePoint[]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [x, y] = points[i];
    const [px, py] = points[j];
    if ((y > point[1]) !== (py > point[1]) &&
      point[0] < (px - x) * (point[1] - y) / (py - y) + x) inside = !inside;
  }
  return inside;
}

/** Exact hit first; a small touch miss can select only an unambiguous nearby region. */
export function paintRegionAt(point:GesturePoint,regions:readonly PaintRegion[],slop=0):PaintRegion|undefined {
  const exact=[...regions].reverse().find(item=>pointInRegion(point,item.points));
  if(exact||slop<=0)return exact;
  const edgeDistance=(a:GesturePoint,b:GesturePoint)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],t=dx||dy?Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/(dx*dx+dy*dy))):0;
    return Math.hypot(point[0]-a[0]-dx*t,point[1]-a[1]-dy*t);
  };
  const nearby=regions.map(region=>({region,distance:Math.min(...region.points.map((p,i)=>edgeDistance(p,region.points[(i+1)%region.points.length])))}))
    .filter(row=>row.distance<=slop).sort((a,b)=>a.distance-b.distance);
  if(nearby[0]&&nearby[1]&&Math.abs(nearby[0].distance-nearby[1].distance)<.006)return undefined;
  return nearby[0]?.region;
}


const ID = /^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/;
const HEX = /^#[0-9a-f]{6}$/i;
export const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const text = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0;
const inRange = (x: unknown, min: number, max: number): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
const identifier = (x: unknown): x is string => text(x) && ID.test(x) &&
  !['__proto__', 'constructor', 'prototype'].includes(x);
const point = (x: unknown): x is GesturePoint => Array.isArray(x) &&
  x.length === 2 && x.every(axis => inRange(axis, 0, 1));
const unique = (rows: readonly { id: string }[]): boolean => new Set(rows.map(row => row.id)).size === rows.length;

export function validPaintingArt(value: unknown): value is PaintingArt {
  if (!isRecord(value) || !['palette','dab','brush','erase','undo'].every(key => text(value[key])) ||
      !inRange(value['aspect'], .5, 2) || !Array.isArray(value['positions']) ||
      value['positions'].length < 1 || value['positions'].length > 12 ||
      !value['positions'].every(p => point(p) && p.every(v => inRange(v,.08,.92)))) return false;
  const points=value['positions'] as GesturePoint[];
  const aspect=value['aspect'];
  return points.every(([x,y],i) => points.slice(i+1).every(([a,b]) =>
    Math.hypot((x-a)*Math.max(1,aspect),(y-b)*Math.max(1,1/aspect)) >= .18));
}

export function paintingPage<T>(items: readonly T[], positions: readonly GesturePoint[], page: number):
  readonly {entry:T; position:GesturePoint}[] {
  const size=positions.length;
  if (!size) return [];
  const start=Math.max(0,Math.min(Math.ceil(items.length/size)-1,Math.floor(page))) * size;
  return items.slice(start,start+size).map((entry,i)=>({entry,position:positions[i]}));
}
export function isCreativeConfig(value: unknown): value is CreativeConfig {
  if (!isRecord(value) || !identifier(value['id']) || !text(value['question']) ||
      !['free', 'paint', 'mix', 'pattern', 'collage', 'gallery'].includes(String(value['mode']))) return false;
  const palette = value['palette'];
  if (!Array.isArray(palette) || palette.length < 1 || palette.length > 20 ||
      !palette.every(c => isRecord(c) && identifier(c['id']) && text(c['label']) && text(c['hex']) && HEX.test(c['hex'])) ||
      !unique(palette)) return false;
  if (value['painting_art'] !== undefined && !validPaintingArt(value['painting_art'])) return false;
  const colors = new Set(palette.map(c => c.id));
  const regions = value['regions'] ?? [];
  if (!Array.isArray(regions) || regions.length > 32 || !regions.every(r => isRecord(r) &&
      identifier(r['id']) && text(r['label']) && Array.isArray(r['points']) && r['points'].length >= 3 &&
      r['points'].length <= 64 && r['points'].every(point) &&
      (r['target'] === undefined || colors.has(r['target']))) || !unique(regions)) return false;
  const stickers = value['stickers'] ?? [];
  if (!Array.isArray(stickers) || stickers.length > 16 || !stickers.every(s => isRecord(s) &&
      identifier(s['id']) && text(s['label']) && (text(s['image']) || text(s['symbol']))) || !unique(stickers)) return false;
  const rules = value['mix_rules'] ?? [];
  if (!Array.isArray(rules) || rules.length > 32 || !rules.every(r => isRecord(r) &&
      Array.isArray(r['ingredients']) && r['ingredients'].length === 2 &&
      r['ingredients'].every(c => colors.has(c)) && colors.has(r['result']))) return false;
  const seen = new Set(rules.map(r => [...r.ingredients].sort().join('/')));
  if (seen.size !== rules.length) return false;
  if (value['mode'] === 'mix' && (!colors.has(value['mix_target']) ||
      !rules.some(r => r.result === value['mix_target']))) return false;
  if (['paint', 'pattern'].includes(String(value['mode'])) && (!regions.length ||
      regions.some(r => !r.target))) return false;
  if (value['mode'] === 'gallery' && !identifier(value['work_id'])) return false;
  return (value['work_id'] === undefined || identifier(value['work_id'])) &&
    [value['background'], value['question_audio_path']].every(v => v === undefined || text(v)) &&
    (value['layers'] === undefined || (inRange(value['layers'], 1, 4) && Number.isInteger(value['layers']))) &&
    (value['frames'] === undefined || (inRange(value['frames'], 1, 6) && Number.isInteger(value['frames']))) &&
    (['free', 'collage', 'gallery'].includes(String(value['mode'])) || (value['frames'] ?? 1) === 1);
}

export function creativeScored(config: CreativeConfig): boolean {
  return ['paint', 'pattern', 'mix'].includes(config.mode);
}

export function mixColors(config: CreativeConfig, left: string, right: string): string | undefined {
  return config.mix_rules?.find(rule => rule.ingredients.includes(left) &&
    rule.ingredients.includes(right) && (left !== right || rule.ingredients[0] === rule.ingredients[1]))?.result;
}

/** Free mixing, independent of the authored teaching recipes. */
export function blendHex(left: string, right: string): string {
  const channel = (offset: number): string =>
    Math.round((Number.parseInt(left.slice(offset, offset + 2), 16) + Number.parseInt(right.slice(offset, offset + 2), 16)) / 2)
      .toString(16).padStart(2, '0');
  return '#' + channel(1) + channel(3) + channel(5);
}

export function filledCorrectly(config: CreativeConfig, artwork: Artwork): boolean {
  return !!config.regions?.length && config.regions.every(region => artwork.fills[region.id] === region.target);
}

export const svgPoints = (points: readonly GesturePoint[]): string =>
  points.map(p => p.map(n => Math.round(n * 10000) / 100).join(',')).join(' ');

function outsideStroke(stroke:DrawStroke, center:GesturePoint, radius:number): readonly DrawStroke[] {
  const distance=(p:GesturePoint)=>Math.hypot(p[0]-center[0],p[1]-center[1]);
  if (stroke.points.length===1) return distance(stroke.points[0])>radius ? [stroke] : [];
  const pieces: GesturePoint[][]=[];
  let piece:GesturePoint[]=[];
  let affected=false;
  const flush=()=>{ if (piece.length) pieces.push(piece); piece=[]; };
  const append=(q:GesturePoint)=>{
    const last=piece.at(-1);
    if (!last || last[0]!==q[0] || last[1]!==q[1]) piece.push(q);
  };
  for (let i=1;i<stroke.points.length;i++) {
    const a=stroke.points[i-1],b=stroke.points[i],dx=b[0]-a[0],dy=b[1]-a[1];
    const x=a[0]-center[0],y=a[1]-center[1],aa=dx*dx+dy*dy;
    const bb=2*(dx*x+dy*y),cc=x*x+y*y-radius*radius;
    const disc=bb*bb-4*aa*cc;
    const intervals=[0,1];
    if (aa>0 && disc>0) {
      const root=Math.sqrt(disc);
      for (const t of [(-bb-root)/(2*aa),(-bb+root)/(2*aa)]) if (t>0&&t<1) intervals.push(t);
      intervals.sort((l,r)=>l-r);
    }
    const at=(t:number):GesturePoint=>[a[0]+t*dx,a[1]+t*dy];
    for (let j=1;j<intervals.length;j++) {
      const lo=intervals[j-1],hi=intervals[j];
      if (distance(at((lo+hi)/2)) < radius) { affected=true;flush(); }
      else { append(quantizePoint(...at(lo))); append(quantizePoint(...at(hi))); }
    }
  }
  flush();
  if (!affected) return [stroke];
  return pieces.map(points=>({...stroke,points:boundedStrokePoints(points)}));
}

export function eraseAt(artwork: Artwork, p: GesturePoint, layer: number, size: number): Artwork {
  // Circle/segment clipping erases sparse strokes at the actual intersection, not only sampled vertices.
  let slots = MAX_STROKES - artwork.strokes.length;
  let pointsLeft = MAX_ART_POINTS-artwork.strokes.reduce((n,stroke)=>n+stroke.points.length,0);
  let changed=false;
  const strokes = artwork.strokes.flatMap(s => {
    if (s.layer !== layer) return [s];
    const pieces=outsideStroke(s,p,size/100+s.size/200);
    if (pieces.length===1 && pieces[0]===s) return [s];
    const extraPoints=pieces.reduce((n,part)=>n+part.points.length,0)-s.points.length;
    if (pieces.length-1>slots || extraPoints>pointsLeft) return [s];
    slots -= pieces.length-1;pointsLeft-=extraPoints;changed=true;
    return pieces;
  });
  const stickers=artwork.stickers.filter(s =>
    s.layer !== layer || Math.hypot(p[0] - s.point[0], p[1] - s.point[1]) > s.size / 200 + size / 100);
  return changed || stickers.length!==artwork.stickers.length ? { ...artwork, strokes, stickers } : artwork;
}

/** A local file never becomes content. Validate it before displaying any saved values. */
export function readArtwork(value: unknown, config: CreativeConfig): Artwork | null {
  if (!isRecord(value) || !isRecord(value['fills']) || !Array.isArray(value['strokes']) ||
      !Array.isArray(value['stickers']) || value['strokes'].length > MAX_STROKES || value['stickers'].length > 32) return null;
  const colors = new Set(config.palette.map(c => c.id));
  const acceptedColor = (c: unknown): c is string => typeof c === 'string' &&
    (colors.has(c) || (!creativeScored(config) && HEX.test(c)));
  const layers = config.layers ?? 3;
  const layer = (x: unknown): x is number => inRange(x, 0, layers - 1) && Number.isInteger(x);
  if (!Object.entries(value['fills']).every(([id, c]) => config.regions?.some(r => r.id === id) &&
      acceptedColor(c))) return null;
  if (!value['strokes'].every(s => isRecord(s) && acceptedColor(s['color']) &&
      inRange(s['size'], 1, 10) && layer(s['layer']) && Array.isArray(s['points']) &&
      s['points'].length > 0 && s['points'].length <= MAX_STROKE_POINTS && s['points'].every(point))) return null;
  if (value['strokes'].reduce((count, s) => count + s.points.length, 0) > MAX_ART_POINTS) return null;
  if (!value['stickers'].every(s => isRecord(s) && config.stickers?.some(t => t.id === s['id']) &&
      layer(s['layer']) && point(s['point']) && inRange(s['rotation'], -360, 360) && inRange(s['size'], 5, 50))) return null;
  // Old saves may contain long floating point coordinates; retain the artwork with bounded precision.
  const art = value as unknown as Artwork;
  return { ...art, strokes: art.strokes.map(stroke => ({ ...stroke, points: stroke.points.map(([x, y]) => quantizePoint(x, y)) })),
    stickers: art.stickers.map(sticker => ({ ...sticker, point: quantizePoint(...sticker.point) })) };
}
