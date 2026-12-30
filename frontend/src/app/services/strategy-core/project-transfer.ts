import {checkBoard,restoredBoard} from '../../features/events/assembly/assembly.rules';
import type {AssemblyProject} from '../../models/world-progress.types';
import type {OpsAction,OpsProduct,OpsProductRevision} from './operations.types';

/** Only the existing same-profile, same-world project catalog is a source.
 * The accepted result is pinned in the deterministic strategy journal. */
export function projectImportAction(product:OpsProduct,projects:Readonly<Record<string,AssemblyProject>>,revisions:readonly OpsProductRevision[]):Extract<OpsAction,{type:'product_import'}>|null{
  const slot=product.project_slot;
  if(!slot||!Object.hasOwn(projects,slot))return null;
  const source=projects[slot];
  if(source.result.length>16000||!Number.isSafeInteger(source.revision)||source.revision<1||source.revision>1000000000||
    revisions.some(r=>r.product===product.id&&r.source?.slot===slot&&r.source.revision>=source.revision))return null;
  const restored=restoredBoard({...product.board,restore:source.result});
  if(!restored||!checkBoard(product.board,restored)||!restored.length)return null;
  return {type:'product_import',product:product.id,slot,revision:source.revision,result:source.result,price:product.price};
}

/** Journal-save guard: newly added source imports must still refer to the current
 * catalog. Previously accepted imports remain pinned after a later edit. The
 * ordinary strategy replay remains responsible for complete gameplay rules. */
export function projectImportsMatchCatalog(previous:unknown,next:unknown,projects:Readonly<Record<string,AssemblyProject>>):boolean{
  const history=(raw:unknown):unknown[]|null=>{
    if(raw===undefined||raw===null)return [];
    if(typeof raw!=='string'||raw.length>180000)return null;
    try{const parsed=JSON.parse(raw);return Array.isArray(parsed?.history)?parsed.history:null;}catch{return null;}
  };
  const old=history(previous),incoming=history(next);
  if(!old||!incoming)return false;
  let prefix=0;
  while(prefix<old.length&&prefix<incoming.length&&JSON.stringify(old[prefix])===JSON.stringify(incoming[prefix]))prefix++;
  return incoming.slice(prefix).every(entry=>{
    if(!entry||typeof entry!=='object')return false;
    const cmd=entry as {kind?:string;action?:Extract<OpsAction,{type:'product_import'}>};
    if(cmd.kind!=='operations'||cmd.action?.type!=='product_import')return true;
    const a=cmd.action;
    if(!Object.hasOwn(projects,a.slot))return false;
    const source=projects[a.slot];
    return source.revision===a.revision&&source.result===a.result;
  });
}
