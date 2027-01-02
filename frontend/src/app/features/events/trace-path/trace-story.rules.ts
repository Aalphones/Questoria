import type { GesturePoint } from '../../../models/gesture.types';
import type { TraceConfig } from './trace-path.rules';
import { matchesGesture } from '../gesture/path-match';

export interface StoryLetter { readonly char:string; readonly strokes:readonly (readonly GesturePoint[])[] }
export interface StoryWord { readonly text:string; readonly audio_path:string; readonly letters:readonly StoryLetter[]; readonly punctuation?:'.'|'!'|'?'|',' }
export interface StoryRow { readonly words:readonly StoryWord[] }
export interface StoryPage { readonly rows:readonly StoryRow[]; readonly sentence?:{readonly text:string;readonly audio_path:string};readonly result_sprite?:string }
export interface TraceStoryConfig { readonly version:1; readonly paper:string;readonly pages:readonly StoryPage[] }

const record=(x:unknown,keys:readonly string[]):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k));
const list=(x:unknown,min:number,max:number):x is unknown[]=>Array.isArray(x)&&x.length>=min&&x.length<=max;
const media=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g|gif|avif|svg|mp3|ogg|wav|m4a)$/.test(x);
const text=(x:unknown,max:number):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const point=(p:unknown):p is GesturePoint=>Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1);
function strokeValid(s:unknown):s is GesturePoint[]{return list(s,2,64)&&s.every(point)&&s.some(p=>Math.hypot(p[0]-s[0][0],p[1]-s[0][1])>=.03);}
export function isTraceStory(value:unknown):value is TraceStoryConfig{
  if(!record(value,['version','paper','pages'])||value['version']!==1||!media(value['paper'])||!list(value['pages'],1,3))return false;
  let strokes=0;
  for(const page of value['pages']){
    if(!record(page,['rows','sentence','result_sprite'])||!list(page['rows'],1,4)||page['result_sprite']!==undefined&&!media(page['result_sprite']))return false;
    const sentence=page['sentence'];
    if(sentence!==undefined&&(!record(sentence,['text','audio_path'])||!text(sentence['text'],160)||!media(sentence['audio_path'])))return false;
    const words:string[]=[];
    for(const row of page['rows']){
      if(!record(row,['words'])||!list(row['words'],1,4))return false;
      let letters=0;
      for(const word of row['words']){
        if(!record(word,['text','audio_path','letters','punctuation'])||!text(word['text'],12)||!media(word['audio_path'])||
          !list(word['letters'],1,6)||word['punctuation']!==undefined&&!['.','!','?',','].includes(String(word['punctuation'])))return false;
        let chars='';
        for(const letter of word['letters']){
          if(!record(letter,['char','strokes'])||typeof letter['char']!=='string'||!/^[A-Za-zÄÖÜäöüß0-9]$/.test(letter['char'])||
            !list(letter['strokes'],1,5)||!letter['strokes'].every(strokeValid))return false;
          chars+=letter['char'];strokes+=letter['strokes'].length;letters++;
        }
        if(chars.toLocaleLowerCase('de')!==word['text'].toLocaleLowerCase('de'))return false;
        words.push(word['text']+String(word['punctuation']??''));
      }
      if(letters>8)return false;
    }
    if(sentence&&String(sentence['text']).toLocaleLowerCase('de')!==words.join(' ').toLocaleLowerCase('de'))return false;
  }
  return strokes>0&&strokes<=96;
}
export interface StoryStroke { readonly index:number; readonly points:readonly GesturePoint[] }
export interface StoryGlyph { readonly char:string; readonly strokes:readonly StoryStroke[]; readonly punctuation?:string }
export interface StoryWordLayout { readonly glyphs:readonly StoryGlyph[]; readonly end:number;readonly text:string;readonly audio_path:string; }
export interface StoryLine { readonly words:readonly StoryWordLayout[] }
export interface StoryPageLayout { readonly lines:readonly StoryLine[];readonly end:number;readonly result?:string }
export interface StoryAudio { readonly end:number;readonly text:string;readonly path:string;readonly page:number }
export interface StoryPlan { readonly pages:readonly StoryPageLayout[];readonly strokes:readonly StoryStroke[];readonly audio:readonly StoryAudio[] }
export function compileStory(story:TraceStoryConfig):StoryPlan{
  const strokes:StoryStroke[]=[],audio:StoryAudio[]=[];
  const pages=story.pages.map((page,p)=>{
    const lines=page.rows.map(row=>({words:row.words.map(word=>{
      const glyphs=word.letters.map((letter,i)=>({char:letter.char,punctuation:i===word.letters.length-1?word.punctuation:undefined,
        strokes:letter.strokes.map(points=>{const s={index:strokes.length,points};strokes.push(s);return s;})}));
      const end=strokes.length;audio.push({end,text:word.text,path:word.audio_path,page:p});
      return {glyphs,end,text:word.text,audio_path:word.audio_path};
    })}));
    if(page.sentence)audio.push({end:strokes.length,text:page.sentence.text,path:page.sentence.audio_path,page:p});
    return {lines,end:strokes.length,result:page.result_sprite};
  });
  return {pages,strokes,audio};
}
export interface StoryDrawGlyph extends StoryGlyph { readonly x:number }
export interface StoryDrawRow { readonly glyphs:readonly StoryDrawGlyph[]; readonly width:number;readonly first:number;readonly end:number }
export function drawRows(page:StoryPageLayout,narrow:boolean):readonly StoryDrawRow[]{
  const rows=page.lines.flatMap(row=>narrow?row.words.map(word=>[word]):[row.words]);
  return rows.map(words=>{
    let x=0;const glyphs:StoryDrawGlyph[]=[];
    for(const word of words){
      for(const glyph of word.glyphs){glyphs.push({...glyph,x});x+=1;}
      if(word.glyphs.at(-1)?.punctuation)x+=.28;
      x+=.34;
    }
    return {glyphs,width:x-.34,first:glyphs[0].strokes[0].index,end:glyphs.at(-1)!.strokes.at(-1)!.index+1};
  });
}
export type StoryInk=readonly GesturePoint[];
export type StoryPieces=readonly StoryInk[];
/** Optional bounded segments retain actual lifts without inventing connecting ink.
 * Old version-1 saves have only ink and are accepted unchanged. */
export interface TraceStorySave {version:1;id:string;page:number;ink:readonly StoryInk[];spoken:number;retries:number;partial?:StoryPieces;pieces?:Readonly<Record<string,StoryPieces>>}
const pieceList=(v:unknown):v is StoryPieces=>list(v,1,8)&&v.every(strokeValid)&&v.reduce((n,p)=>n+(p as GesturePoint[]).length,0)<=64;
export function readTraceStorySave(raw:unknown):TraceStorySave{
  if(typeof raw!=='string'||raw.length>96000)throw new Error('Invalid story save');
  const r:unknown=JSON.parse(raw);
  if(!record(r,['version','id','page','ink','spoken','retries','partial','pieces'])||r['version']!==1||typeof r['id']!=='string'||!/^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/.test(r['id'])||
      typeof r['page']!=='number'||!Number.isInteger(r['page'])||r['page']<0||r['page']>2||
      typeof r['spoken']!=='number'||!Number.isInteger(r['spoken'])||r['spoken']<0||r['spoken']>99||
      typeof r['retries']!=='number'||!Number.isInteger(r['retries'])||r['retries']<0||r['retries']>999||
      !list(r['ink'],0,96)||!r['ink'].every(strokeValid)||r['partial']!==undefined&&!pieceList(r['partial']))throw new Error('Invalid story save');
  const ink=r['ink'] as StoryInk[];
  if(r['pieces']!==undefined){
    const value=r['pieces'];
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.entries(value).some(([k,p])=>!/^\d+$/.test(k)||String(Number(k))!==k||Number(k)>=ink.length||!pieceList(p)||p.length<2||JSON.stringify(p[0])!==JSON.stringify(ink[Number(k)])))throw new Error('Invalid story pieces');
  }
  return r as unknown as TraceStorySave;
}
const distance=(a:GesturePoint,b:GesturePoint)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const length=(p:StoryInk)=>p.slice(1).reduce((n,b,i)=>n+distance(p[i],b),0);
function segmentDistance(p:GesturePoint,a:GesturePoint,b:GesturePoint):number{
  const x=b[0]-a[0],y=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1)));
  return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y);
}
function nearPath(p:GesturePoint,line:StoryInk):number{
  return Math.min(...line.slice(1).map((b,i)=>segmentDistance(p,line[i],b)));
}
function samples(line:StoryInk,step=.035):GesturePoint[]{
  const out:GesturePoint[]=[line[0]];
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],n=Math.max(1,Math.ceil(distance(a,b)/step));
    for(let j=1;j<=n;j++)out.push([a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n]);
  }
  return out;
}
/** Story-only motor practice: forgiving anchored path coverage, either natural
 * direction, independent pen lifts. Require substantial genuine path travel
 * and local coverage on every authored leg; disallow random/off-guide scribble. */
export function storyCoverage(config:TraceConfig,stroke:StoryStroke,pieces:StoryPieces):{valid:boolean;complete:boolean;coverage:number;next:GesturePoint|null}{
  const path=stroke.points,tolerance=Math.max(.18,Math.min(.22,(config.tolerance??.115)*1.6));
  const target=samples(path),pathLen=length(path),actualLen=pieces.reduce((n,p)=>n+length(p),0);
  const valid=pieces.length>0&&pieces.length<=8&&actualLen<=pathLen*1.72&&pieces.every(p=>{
    if(p.length<2||length(p)<.035)return false;
    const d=samples(p).map(q=>nearPath(q,path));
    return d.every(n=>n<=tolerance*1.65)&&d.filter(n=>n<=tolerance).length>=d.length*.87;
  });
  const found=(q:GesturePoint)=>pieces.some(p=>nearPath(q,p)<=tolerance*.85);
  const covered=target.filter(found).length/target.length;
  const enoughOnEveryLeg=path.slice(1).every((b,i)=>{
    const segment=samples([path[i],b],.035);
    return segment.filter(found).length>=segment.length*.72;
  });
  const complete=valid&&actualLen>=pathLen*.60&&covered>=.84&&enoughOnEveryLeg;
  return {valid,complete,coverage:covered,next:target.find(q=>!found(q))??null};
}
export function storyMatch(config:TraceConfig,stroke:StoryStroke,ink:StoryInk):boolean{
  // Preserve all accepted historic witnesses; new motor-practice witnesses
  // may use a natural reverse direction instead of a precise same-speed path.
  return matchesGesture(ink,{...config,path:stroke.points,anchored:true,tolerance:config.tolerance??.115,coverage:config.coverage??.92,min_size:.03,max_size:1,direction:config.direction??true})||storyCoverage(config,stroke,[ink]).complete;
}
export function completedStoryPieces(save:TraceStorySave,index:number):StoryPieces{
  return save.pieces?.[String(index)]??(save.ink[index]?[save.ink[index]]:[]);
}
export function validateStorySave(save:TraceStorySave,config:TraceConfig,plan:StoryPlan):boolean{
  const page=plan.pages[save.page],start=save.page===0?0:plan.pages[save.page-1]?.end,active=plan.strokes[save.ink.length];
  return save.id===config.id&&!!page&&start!==undefined&&save.ink.length>=start&&save.ink.length<=page.end&&
    save.spoken<=plan.audio.filter(a=>a.end<=save.ink.length).length&&
    plan.audio.slice(0,save.spoken).every(a=>a.end<=save.ink.length)&&
    plan.audio.filter(a=>a.page<save.page).length<=save.spoken&&
    save.ink.every((ink,i)=>save.pieces?.[String(i)]?storyCoverage(config,plan.strokes[i],completedStoryPieces(save,i)).complete:storyMatch(config,plan.strokes[i],ink))&&
    (!save.partial||!!active&&save.ink.length<page.end&&storyCoverage(config,active,save.partial).valid&&!storyCoverage(config,active,save.partial).complete);
}
/** Keep every accepted actual piece. Reject non-contributing scribbles/lifts
 * without deleting preceding ink. Compact only the new segment as needed;
 * save cap still bounds total coordinates and exact replay validation. */
export function addStoryPiece(config:TraceConfig,plan:StoryPlan,save:TraceStorySave,raw:StoryInk):TraceStorySave{
  const stroke=plan.strokes[save.ink.length];if(!stroke||save.ink.length>=plan.pages[save.page].end)return save;
  const prior=save.partial??[],available=64-prior.reduce((n,p)=>n+p.length,0);
  if(prior.length>=8||available<2||raw.length<2||length(raw)<.035)return save;
  let ink=compactStoryInk(raw,Math.min(available,prior.length?12:32));
  let parts=[...prior,ink],next=storyCoverage(config,stroke,parts);
  if(!next.complete&&ink.length>12){
    ink=compactStoryInk(raw,12);parts=[...prior,ink];next=storyCoverage(config,stroke,parts);
  }
  const old=storyCoverage(config,stroke,prior);
  if(!next.valid||!next.complete&&next.coverage<=old.coverage+.014)return save;
  if(!next.complete)return {...save,partial:parts};
  const base={...save};delete base.partial;
  const pieces=parts.length>1?{...save.pieces,[String(save.ink.length)]:parts}:save.pieces;
  return {...base,ink:[...save.ink,parts[0]],...(pieces?{pieces}:{})};
}
/** Fit the actual row count to the visible parchment, not a phone preset.
 * Row drawing height equals its real glyph size, so there is no letterboxing
 * whitespace between the ruled lines. Tiny landscape stages paginate only
 * when all rows cannot sustain a 42 CSS-pixel square glyph. */
export function storySheetLayout(rows:readonly StoryDrawRow[],width:number,height:number):{perSheet:number;glyphSize:number;gap:number}{
  const gap=Math.min(16,Math.max(7,height*.025)),lineWidth=Math.max(1,...rows.map(r=>r.width));
  const perSheet=Math.max(1,Math.min(rows.length,Math.floor((height+gap)/(44+gap))));
  return {perSheet,glyphSize:Math.max(1,Math.min(width/lineWidth,(height-gap*(perSheet-1))/perSheet)),gap};
}
/** Uniform arc-length sampling preserves the child's actual ink while bounding the journal. */
export function compactStoryInk(points:readonly GesturePoint[],max=40):readonly GesturePoint[]{
  if(points.length<=max)return points.map(([x,y])=>[Math.round(x*1000)/1000,Math.round(y*1000)/1000]);
  const length=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]));
  const total=length.reduce((a,b)=>a+b,0);if(!total)return points.slice(0,2);
  let i=0,passed=0;
  return Array.from({length:max},(_,n):GesturePoint=>{
    const goal=total*n/(max-1);
    while(i<length.length-1&&passed+length[i]<goal){passed+=length[i++];}
    const f=length[i]?Math.max(0,Math.min(1,(goal-passed)/length[i])):0;
    return [Math.round((points[i][0]+(points[i+1][0]-points[i][0])*f)*1000)/1000,
      Math.round((points[i][1]+(points[i+1][1]-points[i][1])*f)*1000)/1000];
  });
}
export function nextStoryAudio(plan:StoryPlan,save:TraceStorySave):StoryAudio|null{
  const a=plan.audio[save.spoken];return a&&a.end<=save.ink.length?a:null;
}
export function undoStoryInk(plan:StoryPlan,state:TraceStorySave):TraceStorySave{
  const wordStart=Math.max(0,...plan.audio.filter(a=>a.end<=state.ink.length).map(a=>a.end));
  if(state.partial?.length){
    const {partial,...base}=state;
    return partial.length===1?base:{...base,partial:partial.slice(0,-1)};
  }
  if(state.ink.length<=wordStart)return state;
  const pieces=Object.fromEntries(Object.entries(state.pieces??{}).filter(([index])=>Number(index)<state.ink.length-1));
  return {...state,ink:state.ink.slice(0,-1),...(state.pieces?{pieces}:{}),retries:Math.min(999,state.retries+1)};
}

/** Exact local glyph coordinates after the SVG screen transform, independent of screen size/row wrapping. */
export function localStoryPoint(x:number,y:number,glyphX:number):GesturePoint|null{
  const a=x/100-glyphX,b=y/100;
  if(a<-.13||a>1.13||b<-.13||b>1.13)return null;
  return [Math.round(Math.max(0,Math.min(1,a))*1000)/1000,Math.round(Math.max(0,Math.min(1,b))*1000)/1000];
}
export function acknowledgeStoryAudio(plan:StoryPlan,state:TraceStorySave,index:number):TraceStorySave{
  return index===state.spoken&&nextStoryAudio(plan,state)?{...state,spoken:index+1}:state;
}
