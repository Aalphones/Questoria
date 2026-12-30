/**
 * Optionale Navigation über übliche Standard-Gamepads. Die eigentliche Aktion
 * bleibt der gleiche Button wie für Maus, Touch und Tastatur; keine zweite
 * Mechanik. Nur positive Flanken auslösen, nicht jedes Polling-Intervall.
 */
export function bindGamepadFocus(host: HTMLElement): () => void {
  if (!navigator.getGamepads) return () => undefined;
  let previousDirection = 0;
  let previousAction = false;
  let timer: ReturnType<typeof setTimeout>;
  const poll = (): void => {
    timer = setTimeout(poll, 70);
    if(document.hidden || !host.isConnected) return;
    const focused = document.activeElement;
    if(focused && focused !== document.body && !host.contains(focused)) return;
    let pad: Gamepad | undefined;
    try { pad=Array.from(navigator.getGamepads()).find((p):p is Gamepad=>!!p&&p.connected&&p.mapping==='standard'); }
    catch {return;}
    if(!pad){previousDirection=0;previousAction=false;return;}
    const direction=(pad.buttons[14]?.pressed||pad.buttons[12]?.pressed||(pad.axes[0]??0)<-.65||(pad.axes[1]??0)<-.65)?-1:
      (pad.buttons[15]?.pressed||pad.buttons[13]?.pressed||(pad.axes[0]??0)>.65||(pad.axes[1]??0)>.65)?1:0;
    const action=pad.buttons[0]?.pressed??false;
    const moved=direction!==0&&direction!==previousDirection;
    const selected=action&&!previousAction;
    previousDirection=direction;
    previousAction=action;
    if(!moved&&!selected)return;
    const buttons=Array.from(host.querySelectorAll<HTMLButtonElement>('button:not([disabled])')).filter(button=>
      button.getAttribute('aria-disabled')!=='true'&&button.getClientRects().length>0&&!button.closest('[aria-hidden="true"]'));
    if(!buttons.length)return;
    const index=buttons.indexOf(focused as HTMLButtonElement);
    if(moved){
      const next=index<0?(direction>0?0:buttons.length-1):(index+direction+buttons.length)%buttons.length;
      buttons[next].focus({preventScroll:true});
    }else if(selected){
      if(index<0)buttons[0].focus({preventScroll:true});
      else buttons[index].click();
    }
  };
  timer=setTimeout(poll,70);
  return ()=>clearTimeout(timer);
}
