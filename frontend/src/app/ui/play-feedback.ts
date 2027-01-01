import { hapticPulseCount, pulseHaptic } from '../services/haptics';

const CONTROL = 'button,summary,a[href],[role="button"],[data-board-target],[draggable="true"]';
const DISABLED = ':disabled,[aria-disabled="true"],[inert]';
const SURFACE = '[data-game-surface],qst-game-menu';
const PRESSED = 'data-qst-pressed';

/** Only actual controls: never scale an entire canvas or a gesture/pan surface. */
export function feedbackTarget(target: EventTarget | null): Element | null {
  const item = target instanceof Element ? target.closest(CONTROL) : null;
  if(!item || !item.closest(SURFACE) || item.closest(DISABLED) || item.closest('[data-no-press-feedback]') ||
      item.hasAttribute('data-board-canvas') || item.matches('input,textarea,select,[contenteditable="true"]')) return null;
  return item;
}

/** Delegated pointer/keyboard feedback; never steals capture or cancels an event. */
export function attachPlayFeedback(root: HTMLElement): ()=>void {
  const abort=new AbortController();
  const capture={signal:abort.signal,capture:true} as const;
  const bubble={signal:abort.signal} as const;
  let press:{element:Element; id:number; x:number; y:number; touch:boolean; pulse:number; moved:boolean}|null=null;
  let activation:{element:Element; pulse:number; at:number}|null=null;
  let key:Element|null=null;
  let flash:Element|null=null;
  let timeout:ReturnType<typeof setTimeout>|undefined;
  const clearPress=()=>{press?.element.removeAttribute(PRESSED);press=null;};
  const clearKey=()=>{key?.removeAttribute(PRESSED);key=null;};
  const clearFlash=()=>{clearTimeout(timeout);flash?.removeAttribute(PRESSED);flash=null;};
  const clear=()=>{clearPress();clearKey();clearFlash();activation=null;};
  root.addEventListener('pointerdown',event=>{
    // A second finger or non-primary button must not erase the first
    // finger's immediate feedback or its pending activation. Older pointer
    // implementations may omit isPrimary; only an explicit false rejects it.
    if(event.button!==0||event.isPrimary===false)return;
    clear(); const element=feedbackTarget(event.target);
    if(!element)return;
    press={element,id:event.pointerId,x:event.clientX,y:event.clientY,touch:event.pointerType==='touch',pulse:hapticPulseCount(),moved:false};
    element.setAttribute(PRESSED,'');
  },capture);
  window.addEventListener('pointermove',event=>{
    if(!press||event.pointerId!==press.id)return;
    if(Math.hypot(event.clientX-press.x,event.clientY-press.y)>12){press.moved=true;press.element.removeAttribute(PRESSED);}
  },capture);
  window.addEventListener('pointerup',event=>{
    if(!press||event.pointerId!==press.id)return;
    if(press.touch&&!press.moved&&feedbackTarget(event.target)===press.element)activation={element:press.element,pulse:press.pulse,at:performance.now()};
    clearPress();
  },capture);
  window.addEventListener('pointercancel',event=>{
    if(press&&event.pointerId===press.id){clearPress();activation=null;}
  },capture);
  window.addEventListener('blur',clear,capture);
  root.addEventListener('keydown',event=>{
    if(event.repeat||!['Enter',' '].includes(event.key))return;
    const element=feedbackTarget(event.target);if(!element)return;
    clearKey();key=element;key.setAttribute(PRESSED,'');
  },capture);
  window.addEventListener('keyup',clearKey,capture);
  root.addEventListener('focusout',clearKey,capture);
  root.addEventListener('click',event=>{
    const element=feedbackTarget(event.target);
    if(!element||event.defaultPrevented){activation=null;return;}
    // Existing successful drops/steps already called pulseHaptic in their handlers.
    if(activation&&activation.element===element&&performance.now()-activation.at<600&&activation.pulse===hapticPulseCount())pulseHaptic(12);
    activation=null;
    // Synthetic gamepad/keyboard activations also visibly depress and release, without a phone buzz.
    if(event.detail===0&&!key){clearFlash();flash=element;flash.setAttribute(PRESSED,'');timeout=setTimeout(clearFlash,100);}
  },bubble);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();},capture);
  return ()=>{abort.abort();clear();};
}
