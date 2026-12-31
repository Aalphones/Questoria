/** Local action-game pad guard. A held button/stick after pause, reconnect,
 * tab switch or input-mode change never becomes a fresh start/action. */
export const padButton=(pad:Gamepad|null|undefined,index:number,threshold=.2):boolean=>!!pad?.buttons[index]?.pressed||Number(pad?.buttons[index]?.value??0)>threshold;
export const padNeutral=(pad:Gamepad):boolean=>pad.axes.every(v=>Number.isFinite(v)&&Math.abs(v)<.25)&&pad.buttons.every(b=>!b.pressed&&Number(b.value??0)<=.12);
export class ActionPad {
  private index:string|null=null;
  private selected=false;
  private armed=false;
  /** Keep identity while blocking actions so disconnect remains observable. */
  block():void{this.armed=false;}
  reset():void{this.index=null;this.selected=false;this.armed=false;}
  read(pad:Gamepad|null|undefined,selected:boolean):{pad:Gamepad|null;lost:boolean}{
    const connected=pad?.connected!==false&&pad?.mapping==='standard'?pad:null;
    const identity=connected?`${connected.index}:${connected.id}`:null;
    const changed=this.index!==null&&identity!==this.index;
    const lost=changed&&this.selected;
    if(changed||this.index!==identity||this.selected!==selected)this.armed=false;
    this.index=identity;this.selected=selected&&!!connected;
    if(!this.selected||!connected){this.armed=false;return {pad:null,lost};}
    if(!this.armed){this.armed=padNeutral(connected);return {pad:null,lost};}
    return {pad:connected,lost};
  }
}
