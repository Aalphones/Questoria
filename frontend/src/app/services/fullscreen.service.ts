import { DOCUMENT } from '@angular/common';
import { DestroyRef, Service, computed, inject, signal } from '@angular/core';

/** Manifest fullscreen and the standard user-gesture API are different.
 * The system may still show its navigation transiently or deny a request. */
@Service()
export class FullscreenService {
  private readonly document=inject(DOCUMENT);
  private readonly media=this.document.defaultView?.matchMedia('(display-mode: fullscreen)');
  private readonly requested=signal(!!this.document.fullscreenElement);
  private readonly installed=signal(this.media?.matches??false);
  readonly active=computed(()=>this.requested()||this.installed());
  readonly available=computed(()=>!!this.document.fullscreenEnabled&&typeof this.document.documentElement.requestFullscreen==='function'&&(!this.installed()||this.requested()));
  readonly error=signal(false);
  constructor(){
    const changed=()=>{this.requested.set(!!this.document.fullscreenElement);this.installed.set(this.media?.matches??false);};
    this.document.addEventListener('fullscreenchange',changed);
    this.media?.addEventListener?.('change',changed);
    inject(DestroyRef).onDestroy(()=>{this.document.removeEventListener('fullscreenchange',changed);this.media?.removeEventListener?.('change',changed);});
  }
  /** Called directly by the existing menu button, not delayed until a timer. */
  async toggle():Promise<void>{
    this.error.set(false);
    if(!this.available())return;
    try{
      if(this.document.fullscreenElement)await this.document.exitFullscreen();
      else await this.document.documentElement.requestFullscreen({navigationUI:'hide'});
    }catch{this.error.set(true);}
  }
}
