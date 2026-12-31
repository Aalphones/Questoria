/** Find only explicitly registered settings triggers inside the current game,
 * never an answer button, navigation link, or unrelated disclosure. Existing
 * components retain all state, action handlers and their own pause semantics. */
export function localOptionsTrigger(host:HTMLElement):HTMLElement|null {
  const trigger=host.querySelector<HTMLElement>('.qst-mechanic-options > summary, [data-qst-local-options]');
  return trigger && !(trigger instanceof HTMLButtonElement && trigger.disabled) ? trigger : null;
}
export function openLocalOptions(host:HTMLElement):boolean {
  const trigger=localOptionsTrigger(host);
  if(!trigger)return false;
  const details=trigger.closest<HTMLDetailsElement>('details.qst-mechanic-options');
  if(details){
    details.open=true;
    const action=details.querySelector<HTMLElement>('.qst-mechanic-options__panel button:not(:disabled), .qst-mechanic-options__panel input, .qst-mechanic-options__panel select');
    action?.focus({preventScroll:true});
  }else {
    trigger.click();
    // Existing component owns its panel. Focus only the exact registered
    // close action after Angular has rendered it; never a game answer.
    if(typeof requestAnimationFrame!=='undefined')requestAnimationFrame(()=>{
      if(host.isConnected)host.querySelector<HTMLElement>('[data-qst-local-options-close]')?.focus({preventScroll:true});
    });
  }
  return true;
}
export function closeLocalOptions(host:HTMLElement):boolean {
  const details=host.querySelector<HTMLDetailsElement>('details.qst-mechanic-options[open]');
  if(details){details.open=false;return true;}
  const close=host.querySelector<HTMLElement>('[data-qst-local-options-close]');
  if(close){close.click();return true;}
  return false;
}
