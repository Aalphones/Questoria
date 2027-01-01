/** Browser/WebView layout height can lag the actual visible screen (navigation
 * bars, soft keyboard, orientation). Measure the visible bottom in layout
 * coordinates, then cap the real Galaxy route/root, not its text or zoom.
 * The root and route are distinct when a preview banner occupies a row. */
export function visibleBlockSize(top:number,viewportTop:number,viewportHeight:number):number {
  return Math.max(0,Math.floor(viewportTop+viewportHeight-top));
}

export function attachGalaxyViewport(host:HTMLElement,view=window):()=>void {
  const root=host.closest<HTMLElement>('qst-root');
  let frame=0,disposed=false;
  const viewport=view.visualViewport;
  const update=():void=>{
    frame=0;
    if(disposed||!host.isConnected)return;
    const top=viewport?.offsetTop??0;
    const height=viewport?.height??view.innerHeight;
    if(!Number.isFinite(height)||height<=0)return;
    const rootTop=root?.getBoundingClientRect().top??host.getBoundingClientRect().top;
    const hostTop=host.getBoundingClientRect().top;
    root?.style.setProperty('--galaxy-root-visible-block',visibleBlockSize(rootTop,top,height)+'px');
    host.style.setProperty('--galaxy-visible-block',visibleBlockSize(hostTop,top,height)+'px');
  };
  const schedule=():void=>{if(!disposed&&!frame)frame=view.requestAnimationFrame(update);};
  view.addEventListener('resize',schedule);
  view.addEventListener('orientationchange',schedule);
  viewport?.addEventListener('resize',schedule);
  viewport?.addEventListener('scroll',schedule);
  // A preview notice or parent layout change can move the route without a
  // window resize. Observing the root/parent is safe; writes are idempotent.
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(schedule);
  if(root)observer?.observe(root);
  if(host.parentElement)observer?.observe(host.parentElement);
  update();
  return ()=>{
    disposed=true;if(frame)view.cancelAnimationFrame(frame);
    observer?.disconnect();
    view.removeEventListener('resize',schedule);
    view.removeEventListener('orientationchange',schedule);
    viewport?.removeEventListener('resize',schedule);
    viewport?.removeEventListener('scroll',schedule);
    host.style.removeProperty('--galaxy-visible-block');
    root?.style.removeProperty('--galaxy-root-visible-block');
  };
}
