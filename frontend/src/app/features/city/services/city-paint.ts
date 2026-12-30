import { Injectable,inject } from '@angular/core';
import type { CityPaintCommand } from '../../../models/economy.types';
import { EMPTY_SAVEGAME_STATE,type WorldSave } from '../../../models/savegame.types';
import { cityOwner,localCityId } from '../../../services/city-catalog.rules';
import { CitySceneService,type LoadedCity } from '../../../services/city-scene.service';
import { previewCityPaint } from '../../../services/city-paint.rules';
import { cellsOf,type Cell } from '../../../services/city-land.rules';
import { thingAt } from '../../../services/city-view.rules';
import { paintAnchors,paintEntities } from '../../../services/strategy-core/grid-paint';
import type { CellMark } from '../canvas/city-canvas.types';
import { CityFeedback } from './city-feedback';

type PaintMode='build'|'store'|'remove';
interface PaintBatch {readonly worldId:string;readonly command:CityPaintCommand}
export interface CityPaintPreview {
  readonly marks:readonly CellMark[];
  readonly acceptedCount:number;
  readonly rejectedCount:number;
  readonly batches:readonly PaintBatch[];
}
const empty=():CityPaintPreview=>({marks:[],acceptedCount:0,rejectedCount:0,batches:[]});
function snapshotOf(loaded:LoadedCity):WorldSave{
  return {episodeId:null,nodeId:null,state:{...EMPTY_SAVEGAME_STATE,worldProgress:loaded.snapshot.world}};
}
@Injectable()
export class CityPaint {
  private readonly scene=inject(CitySceneService);
  private readonly feedback=inject(CityFeedback);
  preview(mode:PaintMode,buildingId:string|null,cells:readonly Cell[]):CityPaintPreview{
    if(!cells.length||this.scene.draft().size||this.scene.loading())return empty();
    const marks:CellMark[]=[],batches:PaintBatch[]=[];
    let acceptedCount=0,rejectedCount=0;
    if(mode==='build'){
      if(!buildingId)return empty();
      const owner=cityOwner(buildingId),local=localCityId(buildingId),loaded=this.scene.worldOf(owner);
      if(!loaded)return empty();
      const rule=loaded.rules.buildings[local];if(!rule)return empty();
      const anchors=paintAnchors(cells,rule.width,rule.height);
      if(!anchors.length)return empty();
      const command:CityPaintCommand={type:'city_paint',mode,buildingId:local,spots:anchors.map(p=>this.scene.local(loaded,p))};
      const {accepted,rejected}=previewCityPaint(snapshotOf(loaded),command,owner,loaded.snapshot.nowMs,loaded.rules);
      const ok=new Set(accepted);
      anchors.forEach((p,i)=>{for(const cell of cellsOf({...p,columns:rule.width,rows:rule.height}))marks.push({...cell,isOk:ok.has(i)});});
      acceptedCount=accepted.length;rejectedCount=rejected.length;
      if(accepted.length)batches.push({worldId:owner,command:{...command,spots:accepted.map(i=>command.spots[i])}});
    }else{
      const things=this.scene.things(),ids=paintEntities(cells,p=>thingAt(things,p)?.id);
      for(const owner of new Set(ids.map(cityOwner))){
        const loaded=this.scene.worldOf(owner),group=ids.filter(id=>cityOwner(id)===owner);
        if(!loaded)continue;
        const command:CityPaintCommand={type:'city_paint',mode,ids:group.map(localCityId)};
        const {accepted,rejected}=previewCityPaint(snapshotOf(loaded),command,owner,loaded.snapshot.nowMs,loaded.rules);
        const ok=new Set(accepted);
        group.forEach((id,i)=>{const thing=things.find(t=>t.id===id);if(!thing)return;for(const p of cellsOf({x:thing.x,y:thing.y,columns:thing.width,rows:thing.height}))marks.push({...p,isOk:ok.has(i)});});
        acceptedCount+=accepted.length;rejectedCount+=rejected.length;
        if(accepted.length)batches.push({worldId:owner,command:{...command,ids:accepted.map(i=>command.ids[i])}});
      }
    }
    return {marks,batches,acceptedCount,rejectedCount};
  }
  async apply(preview:CityPaintPreview):Promise<boolean>{
    if(!preview.acceptedCount||!preview.batches.length||this.feedback.isSaving()||this.scene.draft().size)return false;
    let completed=0;
    for(const {worldId,command} of preview.batches){
      const applied=await this.feedback.runFor(worldId,command);
      if(applied===null){
        if(completed>0)this.feedback.fail('Ein Teil wurde bereits gespeichert. Bitte Auswahl erneut prüfen.');
        return false;
      }
      completed++;
    }
    return true;
  }
}
