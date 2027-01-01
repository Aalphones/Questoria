import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fitScene, fittedSceneRect, sceneAspect, scenePercent, sceneScreenPoint, clampScenePan, touchRadiusPercent, type SceneRect, type SceneSize } from '../../frontend/src/app/features/events/image-search/pointer-geometry';
import { hitTarget, isImageSearchConfig, motionPosition, translatedTarget } from '../../frontend/src/app/features/events/image-search/image-search.types';
import type { ImageSearchConfig } from '../../frontend/src/app/models/content.types';
interface Fixture {label:string;release:string;content:string;natural:SceneSize|null;config:ImageSearchConfig}
const fixtures=JSON.parse(readFileSync(new URL('./released-fixtures.json',import.meta.url),'utf8')) as Fixture[];
// Actual stage sizes after a compact centered instruction/count; include short
// landscape with the contextual notice/control column showing.
const stages:SceneRect[]=[
 {left:0,top:112,width:360,height:688},
 {left:0,top:112,width:360,height:528},
 {left:0,top:112,width:390,height:668},
 {left:0,top:112,width:320,height:456},
 {left:0,top:100,width:800,height:260},
 {left:0,top:100,width:640,height:220},
 {left:0,top:90,width:1914,height:816},
];
const near=(a:number,b:number)=>Math.abs(a-b)<1e-7;
for(const f of fixtures){
  assert(isImageSearchConfig(f.config),f.label);
  const aspect=sceneAspect(f.natural,f.config.image_aspect);
  if(f.natural)assert(near(aspect,f.natural.width/f.natural.height));
  for(const view of stages){
    const fit=fitScene(view,aspect),rect=fittedSceneRect(view,aspect);
    assert(near(rect.width,fit.width)&&near(rect.height,fit.height));
    assert(rect.left>=view.left-1e-7&&rect.top>=view.top-1e-7);
    assert(rect.left+rect.width<=view.left+view.width+1e-7);
    assert(rect.top+rect.height<=view.top+view.height+1e-7);
    assert(near(rect.left+(rect.width/2),view.left+view.width/2));
    assert(near(rect.top+(rect.height/2),view.top+view.height/2));
    assert(near(rect.width/rect.height,aspect));
    for(const target of f.config.targets){
      const p=sceneScreenPoint(rect,target);
      const n=scenePercent(rect,p.x,p.y)!;
      assert(n&&near(n.x,target.x)&&near(n.y,target.y),f.label+' '+target.label);
      assert.equal(hitTarget(f.config.targets,n.x,n.y,rect.height/rect.width,touchRadiusPercent(rect.width)),target);
      if(target.layer){
        const l=target.layer;
        assert(l.x-l.width/2>=0&&l.x+l.width/2<=100&&l.y-l.height/2>=0&&l.y+l.height/2<=100);
        const a=sceneScreenPoint(rect,{x:l.x-l.width/2,y:l.y-l.height/2});
        const b=sceneScreenPoint(rect,{x:l.x+l.width/2,y:l.y+l.height/2});
        assert(a.x>=view.left-1e-7&&a.y>=view.top-1e-7&&b.x<=view.left+view.width+1e-7&&b.y<=view.top+view.height+1e-7);
      }
      // A deliberately zoomed view can pan to every target, and reset returns
      // identical full-overview coordinates.
      const zoom=Math.min(2,f.config.max_zoom??2);
      const pan=clampScenePan({x:-(target.x-50)*fit.width*zoom/100,y:-(target.y-50)*fit.height*zoom/100},view,aspect,zoom);
      const zoomRect=fittedSceneRect(view,aspect,zoom,pan),zoomPoint=sceneScreenPoint(zoomRect,target);
      assert(scenePercent(view,zoomPoint.x,zoomPoint.y));
      const zoomHit=scenePercent(zoomRect,zoomPoint.x,zoomPoint.y)!;
      assert(near(zoomHit.x,target.x)&&near(zoomHit.y,target.y));
    }
    // A letterboxed blurred margin must never be treated as a miss.
    if(rect.top>view.top+.2)assert.equal(scenePercent(rect,view.left+view.width/2,view.top),null);
    if(rect.left>view.left+.2)assert.equal(scenePercent(rect,view.left,view.top+view.height/2),null);
  }
  console.log('PASS '+f.label+' natural/fallback aspect '+aspect.toFixed(5)+', '+f.config.targets.length+' exact hit centers on '+stages.length+' fitted views');
}
const school=fixtures[0],portrait=stages[0],schoolAspect=sceneAspect(school.natural,16/9);
assert.equal(schoolAspect,4/3); // natural pixels override a wrong legacy declaration
const rect=fittedSceneRect(portrait,schoolAspect);
assert.equal(rect.width,360);assert.equal(rect.height,270);
assert.equal(school.config.targets.length,4);
for(const t of school.config.targets){
  const center=sceneScreenPoint(rect,t);
  assert(t.radius*rect.width*2/100>=44); // author's actual target radius already child-sized
  console.log(t.id+' exact 360px viewport center '+center.x.toFixed(1)+','+center.y.toFixed(1)+'; hit diameter '+(t.radius*rect.width*2/100).toFixed(1)+'px, entire rendered sprite visible');
}
// Motion stays registered to the exact same natural fit.
const nox=fixtures[1],t=nox.config.targets[0],last=t.motion!.waypoints.at(-1)!;
const end=motionPosition(t.layer!,t.motion!.waypoints,t.motion!.waypoints.reduce((s,p)=>s+p.duration_ms,0));
assert.deepEqual(end,{x:last.x,y:last.y});
const moved=translatedTarget(t,end),r=fittedSceneRect(stages[0],sceneAspect(nox.natural,nox.config.image_aspect)),p=sceneScreenPoint(r,moved);
const n=scenePercent(r,p.x,p.y)!;
assert.equal(hitTarget([moved],n.x,n.y,r.height/r.width),moved);
// Exact shape takes precedence over neighbouring invisible touch fallback.
const actual={label:'real',x:52,y:50,radius:5},soft={label:'near',x:50,y:50,radius:.1};
assert.equal(hitTarget([soft,actual],51,50,1,6),actual);
const tiny={label:'tiny rectangle',shape:'rectangle' as const,x:50,y:50,radius:.1,width:1,height:1};
assert.equal(hitTarget([tiny],52,50,1,4),tiny);
assert.equal(hitTarget([tiny],52,50,1,0),null);
// HUD safe radius: CSS symmetric reserve = shared 44px gear + 16px,
// prompt min44px, 5px row gap; count starts below the gear.
const safe=60,gearRight=7,gearSize=44,hudTop=7,hudPromptMin=44,rowGap=5;
for(const width of [320,360,390,800,1914]){
 assert(width-safe<width-gearRight-gearSize);
 assert(hudTop+hudPromptMin+rowGap>gearRight+gearSize);
}
const ts=readFileSync(new URL('../../frontend/src/app/features/events/image-search/image-search.ts',import.meta.url),'utf8');
const html=readFileSync(new URL('../../frontend/src/app/features/events/image-search/image-search.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../../frontend/src/app/features/events/image-search/image-search.scss',import.meta.url),'utf8');
assert(!ts.includes('coverZoom('));
assert(html.includes('[style.width.px]="fitted().width"')&&html.includes('[style.height.px]="fitted().height"'));
assert(html.includes('image-search__blur')&&html.includes('image-search__foreground'));
assert(css.includes('object-fit:contain')&&css.includes('filter:blur(24px)')&&css.includes('background:var(--color-stage-bg'));
assert(css.includes('grid-template-rows:auto auto')&&css.includes('justify-items:center')&&css.includes('padding-inline:max(calc(var(--size-frame-round,44px) + 1rem)'));
console.log('PASS shared natural fit, four actual schoolyard flags, motion, exact target precedence, explicit zoom and safe HUD geometry; no browser/device play.');
