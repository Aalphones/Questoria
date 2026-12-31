import {standardGamepad} from '../../../services/input-mode.service';

const attached=new Set<BoardNavigation>();
export interface BoardNavigationOptions {blocked?:()=>boolean;cancel?:()=>boolean}

/** Spatial navigation over the same visible semantic controls as touch/mouse.
 * Canvas strokes are explicit, not solved by controller. */
export class BoardNavigation {
  private timer:ReturnType<typeof setInterval>|undefined;
  private active=new Set<string>();
  private drawingCanvas:HTMLElement|SVGElement|null=null;
  private drew=false;
  private padIndex:number|null=null;
  private suspended=true;
  private padFocus:HTMLElement|SVGElement|null=null;
  private readonly options:BoardNavigationOptions;
  constructor(private readonly host:HTMLElement,private readonly extended=false,options:BoardNavigationOptions|(()=>boolean)={}){
    this.options=typeof options==='function'?{blocked:options}:options;
  }
  attach():()=>void {
    attached.add(this);this.host.addEventListener('keydown',this.key);this.host.addEventListener('pointerdown',this.pointerFocus,{capture:true});
    if(typeof navigator.getGamepads==='function')this.timer=setInterval(()=>this.pad(),70);
    return ()=>{attached.delete(this);this.host.removeEventListener('keydown',this.key);this.host.removeEventListener('pointerdown',this.pointerFocus,{capture:true});this.markFocus(null);clearInterval(this.timer);this.releaseCanvas(false);this.active.clear();};
  }
  private scope():HTMLElement|null{
    if(document.hidden||!this.host.isConnected||this.host.closest('[inert]')||this.options.blocked?.())return null;
    const modals=Array.from(document.querySelectorAll<HTMLElement>('dialog:modal,[aria-modal="true"]:not([aria-hidden="true"])')).filter(el=>el.getClientRects().length>0);
    const modal=modals.slice().reverse().find(el=>el.contains(document.activeElement))??modals.at(-1);
    if(modal&&!this.host.contains(modal)&&!modal.contains(this.host))return null;
    if(modal&&this.host.contains(modal))return modal;
    const detail=document.activeElement?.closest<HTMLElement>('details[open].qst-mechanic-options');
    if(detail&&this.host.contains(detail))return detail;
    return this.host;
  }
  private ownsFocus():boolean{
    const focused=document.activeElement;
    if(focused&&focused!==document.body&&!this.host.contains(focused))return false;
    const eligible=[...attached].filter(nav=>!!nav.scope()&&(!focused||focused===document.body||nav.host.contains(focused)));
    // Embedded board/reward or modal gets exclusive controller ownership.
    const leaf=eligible.filter(nav=>!eligible.some(other=>other!==nav&&nav.host.contains(other.host)&&other.host!==nav.host)).at(-1);
    return leaf===this;
  }
  private readonly pointerFocus=():void=>this.markFocus(null);
  private markFocus(target:HTMLElement|SVGElement|null):void{
    if(target===this.padFocus)return;
    this.padFocus?.removeAttribute('data-gamepad-focus');this.padFocus=target;
    target?.setAttribute('data-gamepad-focus','');
  }
  private focus(target:HTMLElement|SVGElement|undefined,controller=false):void{if(target){target.focus();this.markFocus(controller?target:null);}}
  private readonly key=(event:KeyboardEvent):void=>{
    if(event.isTrusted)this.markFocus(null);
    const vectors:Record<string,readonly number[]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||!this.scope())return;
    if(event.key==='Escape'){
      if(this.closeDetails()||this.options.cancel?.()){event.preventDefault();return;}
    }
    const vector=vectors[event.key];if(!vector)return;
    const target=event.target;
    if(target instanceof Element&&target.closest('input,select,textarea,[contenteditable],[role="slider"],[data-board-canvas]'))return;
    if(this.navigate(vector[0],vector[1]))event.preventDefault();
  };
  private targets():readonly (HTMLElement|SVGElement)[]{
    const scope=this.scope();if(!scope)return [];
    const selector='button:not(:disabled),details>summary,a[href],input[type="range"]:not(:disabled),select:not(:disabled),[role="slider"]:not([aria-disabled="true"]),[data-gamepad-target]:not([aria-disabled="true"])'+(this.extended?', [data-board-target]:not([aria-disabled="true"]),[data-board-canvas]:not([aria-disabled="true"])':'');
    return Array.from(scope.querySelectorAll<HTMLElement|SVGElement>(selector)).filter(el=>
      el.getAttribute('aria-disabled')!=='true'&&(el.getAttribute('tabindex')!=='-1'||el.hasAttribute('data-gamepad-target'))&&el.getClientRects().length>0&&!el.closest('.visually-hidden,.sr-only,[inert],[aria-hidden="true"]')&&getComputedStyle(el).visibility!=='hidden');
  }
  private navigate(dx:number,dy:number,controller=false):boolean{
    const targets=this.targets(),current=targets.find(el=>el===document.activeElement);
    if(!current){const first=targets.find(el=>el.hasAttribute('data-gamepad-default'))??targets[0];this.focus(first,controller);return !!first;}
    const rect=current.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    const candidates=targets.filter(el=>el!==current).map(el=>{
      const r=el.getBoundingClientRect(),xx=r.left+r.width/2-x,yy=r.top+r.height/2-y,along=xx*dx+yy*dy;
      return {el,along,cost:Math.abs(xx*dy-yy*dx)*2+along};
    }).filter(row=>row.along>4).sort((a,b)=>a.cost-b.cost);
    if(!candidates.length)return false;
    this.focus(candidates[0].el,controller);return true;
  }
  private command(target:HTMLElement|SVGElement,type:'keydown'|'keyup',key:string,shiftKey=false):boolean{
    return !target.dispatchEvent(new KeyboardEvent(type,{key,shiftKey,bubbles:true,cancelable:true}));
  }
  private releaseCanvas(activate:boolean):void{
    const canvas=this.drawingCanvas;this.drawingCanvas=null;
    if(canvas&&this.host.contains(canvas)){
      if(!activate)this.command(canvas,'keydown','Escape');
      else if(this.drew)this.command(canvas,'keyup','Shift');
      else if(canvas===document.activeElement)this.command(canvas,'keydown','Enter');
    }
    this.drew=false;
  }
  private activate(target:HTMLElement|SVGElement):void{
    if(target instanceof HTMLElement&&target.matches('button,summary,a[href]'))target.click();
    else this.command(target,'keydown','Enter');
  }
  private closeDetails():boolean{
    const details=document.activeElement?.closest<HTMLDetailsElement>('details[open]');
    if(!details||!this.host.contains(details))return false;
    details.open=false;details.querySelector('summary')?.focus();return true;
  }
  private back():void{
    const cursor=this.drawingCanvas;
    if(cursor){this.releaseCanvas(false);return;}
    const focus=this.targets().find(el=>el===document.activeElement);
    const detail=focus?.closest<HTMLDetailsElement>('details[open]');
    if(this.command(focus??this.host,'keydown','Escape')||detail&&!detail.open)return;
    if(this.options.cancel?.()||this.closeDetails())return;
    if(focus?.hasAttribute('data-board-canvas'))this.focus(this.targets().find(el=>el!==focus),true);
  }
  private adjust(target:HTMLElement|SVGElement,direction:-1|1):boolean{
    if(target instanceof HTMLInputElement&&target.type==='range'){
      const old=target.value;try{if(direction>0)target.stepUp();else target.stepDown();}catch{return false;}
      if(old!==target.value){target.dispatchEvent(new Event('input',{bubbles:true}));target.dispatchEvent(new Event('change',{bubbles:true}));}
      return true;
    }
    if(target instanceof HTMLSelectElement){
      const start=target.selectedIndex;
      for(let i=start+direction;i>=0&&i<target.options.length;i+=direction){if(target.options[i].disabled)continue;target.selectedIndex=i;target.dispatchEvent(new Event('change',{bubbles:true}));break;}
      return true;
    }
    if(target.getAttribute('role')==='slider'){this.command(target,'keydown',direction<0?'ArrowLeft':'ArrowRight');return true;}
    return false;
  }
  private pad():void{
    let pad:Gamepad|null;
    try{pad=standardGamepad(navigator.getGamepads());}catch{pad=null;}
    if(!pad){this.markFocus(null);this.releaseCanvas(false);this.active.clear();this.padIndex=null;this.suspended=true;return;}
    const b=pad.buttons,[x=0,y=0]=pad.axes;
    const next=new Set(Object.entries({left:!!b[14]?.pressed||x<-.55,right:!!b[15]?.pressed||x>.55,up:!!b[12]?.pressed||y<-.55,down:!!b[13]?.pressed||y>.55,activate:!!b[0]?.pressed,back:!!b[1]?.pressed}).filter(([,pressed])=>pressed).map(([key])=>key));
    if(!this.scope()||!this.ownsFocus()){
      this.markFocus(null);this.releaseCanvas(false);this.active=next;this.suspended=true;return;
    }
    // A held confirmation from the prior stage/closed menu/reconnected pad cannot click.
    if(this.padIndex!==pad.index||this.suspended){this.padIndex=pad.index;this.active=next;this.suspended=false;return;}
    const edge=(key:string)=>next.has(key)&&!this.active.has(key);
    const current=this.targets().find(el=>el===document.activeElement);
    const canvas=this.extended&&current?.hasAttribute('data-board-canvas')?current:null;
    if(edge('back')){this.back();this.markFocus(this.targets().find(el=>el===document.activeElement)??null);this.active=next;return;}
    if(this.drawingCanvas&&(canvas!==this.drawingCanvas||!next.has('activate')))this.releaseCanvas(canvas===this.drawingCanvas);
    if(canvas){
      if(edge('activate')){this.drawingCanvas=canvas;this.drew=false;}
      const dirs:Record<string,string>={left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown'};
      for(const [dir,key] of Object.entries(dirs))if(next.has(dir)){
        const drawing=this.drawingCanvas===canvas&&next.has('activate');
        if(drawing)this.drew=true;this.markFocus(canvas);this.command(canvas,'keydown',key,drawing);
      }
    }else{
      const dirs:Record<string,readonly [number,number]>={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]};
      for(const [dir,[dx,dy]] of Object.entries(dirs))if(edge(dir)){
        const focus=this.targets().find(el=>el===document.activeElement);
        if(dx&&focus&&this.adjust(focus,dx as -1|1))continue;
        this.navigate(dx,dy,true);break;
      }
      if(edge('activate')){
        const focus=this.targets().find(el=>el===document.activeElement);
        if(focus){this.markFocus(focus);if(!focus.hasAttribute('data-board-canvas'))this.activate(focus);}
        else {const preferred=this.targets().find(el=>el.hasAttribute('data-gamepad-default'));if(preferred){this.focus(preferred,true);if(!preferred.hasAttribute('data-board-canvas'))this.activate(preferred);}else this.focus(this.targets()[0],true);}
      }
    }
    this.active=next;
  }
}
