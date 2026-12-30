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
