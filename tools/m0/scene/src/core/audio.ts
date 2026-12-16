import type { Cue } from './renderer.ts';

export function sound(signal: AbortSignal) {
  let context: AudioContext | undefined;
  const clips = new Map<Cue, AudioBuffer>();
  function unlock(): void {
    if (context) return;
    const audio = (context = new AudioContext());
    void audio.resume();
    for (const name of ['collect', 'jump', 'land', 'finish'] as const) {
      void fetch('assets/audio/' + name + '.ogg', { signal })
        .then(async (response) => {
          if (!response.ok) throw Error(response.statusText);
          clips.set(name, await audio.decodeAudioData(await response.arrayBuffer()));
        })
        .catch(console.warn);
    }
  }
  for (const type of ['pointerdown', 'keydown'])
    window.addEventListener(type, unlock, { signal, once: true });
  signal.addEventListener('abort', () => context?.close());
  return {
    pause(value: boolean): void {
      if (value) void context?.suspend();
      else void context?.resume();
    },
    play(events: Cue[]): void {
      for (const cue of events) {
        const clip = clips.get(cue);
        if (!clip || !context) continue;
        const source = context.createBufferSource(),
          gain = context.createGain();
        gain.gain.value = 0.35;
        source.buffer = clip;
        source.connect(gain).connect(context.destination);
        source.start();
      }
    },
  };
}
