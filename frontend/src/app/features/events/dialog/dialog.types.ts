import {validSceneDecoration} from '../storybook/cinematic-stage';
import {isScenePresentation} from '../scene-media/scene-presets';
import { DialogConfig } from '../../../models/content.types';

/**
 * Trägt die Konfiguration wenigstens eine Dialogzeile? Ohne diese Prüfung
 * zeigte eine kaputte Content-Datei eine leere Bühne statt der Fehlermeldung.
 */
export function isDialogConfig(config: unknown): config is DialogConfig {
  const candidate=config as Partial<DialogConfig>|null;
  const lines=candidate?.lines;
  const oneOf=(value:unknown,choices:readonly unknown[]):boolean=>value===undefined||choices.includes(value);

  if(!oneOf(candidate?.scene_preset,['dialogue','illustrated']))return false;
  const scene=candidate?.scene;
  if(scene!==undefined&&candidate?.scene_preset==='illustrated')return false;
  if(scene!==undefined){
    const layers=scene?.layers??[];
    if(!scene||scene.viewport!==true||!Array.isArray(layers)||layers.length>24||new Set(layers.map(l=>l.id)).size!==layers.length||layers.some(l=>!validSceneDecoration(l,true,true))||layers.reduce((n,l)=>n+1+(l.frames?.length??0),0)>144)return false;
    const validPoint=(p:unknown)=>{const a=p as {x:number;y:number;zoom:number}|null;return !!a&&Number.isFinite(a.x)&&Number.isFinite(a.y)&&Number.isFinite(a.zoom)&&a.x>=0&&a.x<=1&&a.y>=0&&a.y<=1&&a.zoom>=1&&a.zoom<=3;};
    if(scene.camera&&(!validPoint(scene.camera.start)||!validPoint(scene.camera.end)))return false;
    if(scene.duration_ms!==undefined&&(!Number.isInteger(scene.duration_ms)||scene.duration_ms<1000||scene.duration_ms>30000))return false;
  }
  return (
    Array.isArray(lines) &&
    lines.length > 0 &&
    (oneOf(candidate?.presentation,['classic','cinematic'])||isScenePresentation(candidate?.presentation)) &&
    oneOf(candidate?.subtitles,['full','brief','hidden']) &&
    (candidate?.auto_advance===undefined||typeof candidate.auto_advance==='boolean') &&
    lines.every(
      (line) =>
        typeof line?.text === 'string' &&
        (line.text_simple === undefined || typeof line.text_simple === 'string') &&
        (line.subtitle===undefined || typeof line.subtitle==='string' && Array.from(line.subtitle).length<=280) &&
        oneOf(line.motion,['still','nod','bright','thoughtful']) &&
        oneOf(line.transition,['cut','fade','slide']) &&
        (line.linger_ms===undefined || Number.isInteger(line.linger_ms) && line.linger_ms>=0 && line.linger_ms<=5000),
    )
  );
}
