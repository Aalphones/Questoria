export type VoiceStatus = 'idle' | 'waiting' | 'playing' | 'ended' | 'error' | 'blocked';
export type SubtitleMode = 'full' | 'brief' | 'hidden';

/** Never skip a scene because sound was blocked, unavailable, paused or manually stopped. */
export function mayAutoAdvance(auto: boolean, status: VoiceStatus, sound: boolean, paused: boolean, listenMode: boolean): boolean {
  return auto && status === 'ended' && sound && !paused && listenMode;
}

export function visibleSubtitle(
  preferred: SubtitleMode, status: VoiceStatus, sound: boolean, paused: boolean, readMode: boolean, forceFull: boolean,
): SubtitleMode {
  if (forceFull || paused || readMode || !sound || status === 'idle' || status === 'waiting' ||
      status === 'error' || status === 'blocked') return 'full';
  return preferred;
}

/** A successful spoken line advances after its natural end. A muted/read-only
 * or unavailable voice instead receives a generous reading interval; a pause
 * or disabled Auto always cancels the timer. */
export function autoAdvanceDelay(auto:boolean,status:VoiceStatus,sound:boolean,paused:boolean,listenMode:boolean,text:string,linger=450):number|null {
  if(!auto || paused)return null;
  if(mayAutoAdvance(auto,status,sound,paused,listenMode))return linger;
  if(!sound || !listenMode || status==='blocked' || status==='error') {
    const words=text.trim().split(/\s+/).filter(Boolean).length;
    return Math.max(3600,1800+words*480)+linger;
  }
  return null;
}
