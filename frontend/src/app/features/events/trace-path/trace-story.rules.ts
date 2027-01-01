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
          if(!record(letter,['char','strokes'])||typeof letter['char']!=='string'||!/^[A-Za-zÄÖÜäöüß]$/.test(letter['char'])||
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
export interface TraceStorySave {version:1;id:string;page:number;ink:readonly (readonly GesturePoint[])[];spoken:number;retries:number}
export function readTraceStorySave(raw:unknown):TraceStorySave{
  if(typeof raw!=='string'||raw.length>96000)throw new Error('Invalid story save');
  const r:unknown=JSON.parse(raw);
  if(!record(r,['version','id','page','ink','spoken','retries'])||r['version']!==1||typeof r['id']!=='string'||!/^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/.test(r['id'])||
      typeof r['page']!=='number'||!Number.isInteger(r['page'])||r['page']<0||r['page']>2||
      typeof r['spoken']!=='number'||!Number.isInteger(r['spoken'])||r['spoken']<0||r['spoken']>99||
      typeof r['retries']!=='number'||!Number.isInteger(r['retries'])||r['retries']<0||r['retries']>999||
      !list(r['ink'],0,96)||!r['ink'].every(strokeValid))throw new Error('Invalid story save');
  return r as unknown as TraceStorySave;
}
export function storyMatch(config:TraceConfig,stroke:StoryStroke,ink:readonly GesturePoint[]):boolean{
  return matchesGesture(ink,{...config,path:stroke.points,anchored:true,tolerance:config.tolerance??.115,coverage:config.coverage??.92,min_size:.03,max_size:1,direction:config.direction??true});
}
export function validateStorySave(save:TraceStorySave,config:TraceConfig,plan:StoryPlan):boolean{
  const page=plan.pages[save.page],start=save.page===0?0:plan.pages[save.page-1]?.end;
  return save.id===config.id&&!!page&&start!==undefined&&save.ink.length>=start&&save.ink.length<=page.end&&
    save.spoken<=plan.audio.filter(a=>a.end<=save.ink.length).length&&
    plan.audio.slice(0,save.spoken).every(a=>a.end<=save.ink.length)&&
    plan.audio.filter(a=>a.page<save.page).length<=save.spoken&&
    save.ink.every((ink,i)=>storyMatch(config,plan.strokes[i],ink));
}
/** Uniform arc-length sampling preserves the child's actual ink while bounding the journal. */
export function compactStoryInk(points:readonly GesturePoint[]):readonly GesturePoint[]{
  if(points.length<=40)return points.map(([x,y])=>[Math.round(x*1000)/1000,Math.round(y*1000)/1000]);
  const length=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]));
  const total=length.reduce((a,b)=>a+b,0);if(!total)return points.slice(0,2);
  let i=0,passed=0;
  return Array.from({length:40},(_,n):GesturePoint=>{
    const goal=total*n/39;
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
  return state.ink.length>wordStart?{...state,ink:state.ink.slice(0,-1),retries:Math.min(999,state.retries+1)}:state;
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
