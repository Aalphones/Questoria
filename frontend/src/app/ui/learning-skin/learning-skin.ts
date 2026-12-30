/** Reusable appearance only. Content supplies raster assets, never CSS, markup
 * or values. One built-in preset may be shared by explicitly suitable worlds. */
export interface LearningUiSkin {
  preset?:'wood';
  frame_asset_id?:string;
  ink?:'dark'|'light';
  keycaps?:readonly {sprite_asset_id:string;key?:string}[];
}
const raster=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g)$/.test(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const validKey=(v:unknown):v is string=>typeof v==='string'&&/^(?:[0-9.,-]|erase|submit)$/.test(v);
export function validLearningSkin(v:unknown,keys=false):boolean{
 if(v===undefined)return true;
 if(!object(v)||Object.keys(v).some(k=>!['preset','frame_asset_id','ink',...(keys?['keycaps']:[])].includes(k))||
    v['preset']!==undefined&&v['preset']!=='wood'||v['frame_asset_id']!==undefined&&!raster(v['frame_asset_id'])||
    v['ink']!==undefined&&!['dark','light'].includes(String(v['ink'])))return false;
 if(v['keycaps']!==undefined){
  if(!Array.isArray(v['keycaps'])||!v['keycaps'].length||v['keycaps'].length>16||!v['keycaps'].every(k=>object(k)&&Object.keys(k).every(p=>['sprite_asset_id','key'].includes(p))&&raster(k['sprite_asset_id'])&&(k['key']===undefined||validKey(k['key']))))return false;
  const assigned=v['keycaps'].filter(k=>k.key!==undefined).map(k=>k.key);if(new Set(assigned).size!==assigned.length)return false;
 }
 return true;
}
const cssUrl=(url:string):string=>'url('+JSON.stringify(url)+')';
export function frameImage(skin:LearningUiSkin|undefined,resolve:(id:string)=>string):string|null{
 if(skin?.frame_asset_id&&raster(skin.frame_asset_id))return cssUrl(resolve(skin.frame_asset_id));
 return skin?.preset==='wood'?cssUrl('/deco/learning-wood-plank.webp'):null;
}
export function keycapImage(skin:LearningUiSkin|undefined,key:string,index:number,resolve:(id:string)=>string):string|null{
 const rows=skin?.keycaps??[];
 const exact=rows.find(k=>k.key===key),alternates=rows.filter(k=>k.key===undefined);
 const choice=exact??(alternates.length?alternates[Math.max(0,index)%alternates.length]:undefined);
 if(choice&&raster(choice.sprite_asset_id))return cssUrl(resolve(choice.sprite_asset_id));
 return skin?.preset==='wood'?cssUrl('/deco/learning-wood-keycap.webp'):null;
}
export const skinInk=(skin:LearningUiSkin|undefined):'dark'|'light'|'theme'=>skin?.ink??(skin?.preset==='wood'?'dark':'theme');
