/** Aus einem längeren Musik-Render eine nahtlose Schleife schneiden und mit fester Verstärkung aussteuern. */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { RenderError } from './profile.mjs';

const RATE = 44100;
const CHANNELS = 2;
const FADE = 3;
const BLOCK = 0.1;
const TARGET_LUFS = -18;
const PEAK_LIMIT = -1.5;
// Die MP3-Kodierung hebt Spitzen leicht an.
const PEAK_MARGIN = 0.5;
const MAX_SEAM_STEP = 3;
const SILENCE_DB = -45;
const SILENCE_SECONDS = 2.5;

const decibel = energy => 10 * Math.log10(Math.max(energy, 1e-12));
const index = seconds => Math.round(seconds * RATE) * CHANNELS;
const format = ['-f', 'f32le', '-ar', String(RATE), '-ac', String(CHANNELS)];
const quiet = { windowsHide: true, maxBuffer: 4 * 1024 * 1024, timeout: 90000 };

async function decode(run, source, target) {
  await run('ffmpeg', ['-y', '-v', 'error', '-i', source, '-vn', ...format, target], quiet);
  const bytes = await readFile(target);
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length >> 2);
}

/** RMS-Pegel in dBFS für beliebige Ausschnitte, aus Summen je 0,1 Sekunden. */
export function meter(pcm) {
  const size = index(BLOCK);
  const sums = [0];
  for (let start = 0; start + size <= pcm.length; start += size) {
    let sum = 0;
    for (let i = start; i < start + size; i++) sum += pcm[i] * pcm[i];
    sums.push(sums.at(-1) + sum / size);
  }
  return (from, to) => {
    const a = Math.max(0, Math.round(from / BLOCK));
    const b = Math.min(sums.length - 1, Math.round(to / BLOCK));
    return b > a ? decibel((sums[b] - sums[a]) / (b - a)) : -120;
  };
}

/** Startzeit wählen: ohne leises Intro oder Ausklang, mit gleich lauten Enden und ruhiger Nahtstelle. */
export function chooseStart(level, duration, seconds) {
  const whole = [];
  for (let at = 0; at + 1 <= duration; at++) whole.push(level(at, at + 1));
  const usual = whole.sort((a, b) => a - b)[Math.floor(whole.length / 2)];
  // Jede Sekunde der Überblendung zählt, damit ein halb ausgeblendeter Rand nicht durchrutscht.
  const weakness = from => {
    let penalty = 0;
    for (let at = from; at < from + FADE; at++) penalty += Math.max(0, usual - 6 - level(at, at + 1));
    return penalty;
  };
  let best;
  for (let start = 0; start + seconds + FADE <= duration + 1e-6; start = Math.round((start + BLOCK) * 10) / 10) {
    const seam = start + FADE;
    const head = level(start, seam);
    const tail = level(start + seconds, start + seconds + FADE);
    const step = Math.abs(level(seam - 1, seam) - level(seam, seam + 1));
    const score = weakness(start) * 3 + weakness(start + seconds) * 3 + step * 2 + Math.abs(head - tail)
      + Math.abs(tail - level(start + seconds - FADE, start + seconds));
    if (!best || score < best.score) best = { start, score };
  }
  if (!best) throw new RenderError('audio_duration');
  return best.start;
}

/** Das Ende blendet mit gleicher Leistung in den Vorlauf über; letzter und erster Ton folgen auch im Original aufeinander. */
export function assemble(pcm, start, seconds) {
  const loop = pcm.slice(index(start + FADE), index(start + FADE) + index(seconds));
  if (loop.length !== index(seconds)) throw new RenderError('audio_duration');
  const frames = index(FADE) / CHANNELS;
  const offset = loop.length - index(FADE);
  const head = index(start);
  const tail = index(start + seconds);
  for (let frame = 0; frame < frames; frame++) {
    const angle = (frame + 0.5) / frames * Math.PI / 2;
    for (let channel = 0; channel < CHANNELS; channel++) {
      const i = frame * CHANNELS + channel;
      loop[offset + i] = pcm[tail + i] * Math.cos(angle) + pcm[head + i] * Math.sin(angle);
    }
  }
  return loop;
}

async function loudness(run, input) {
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', ...input, '-af', 'ebur128=peak=true:framelog=verbose', '-f', 'null', '-'], quiet);
  const summary = String(stderr).split('Summary:').at(-1);
  const integrated = Number(/\bI:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1]);
  const peak = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(summary)?.[1]);
  if (!Number.isFinite(integrated) || !Number.isFinite(peak)) throw new RenderError('audio_format');
  return { integrated, peak };
}

export async function makeLoop(run, raw, dir, seconds, target) {
  const pcm = await decode(run, raw, join(dir, 'raw.pcm'));
  const duration = pcm.length / CHANNELS / RATE;
  if (duration < seconds + FADE) throw new RenderError('audio_duration');
  const start = chooseStart(meter(pcm), duration, seconds);
  const loop = assemble(pcm, start, seconds);
  const level = meter(loop);
  for (let at = 0; at + SILENCE_SECONDS <= seconds; at += 0.5) {
    if (level(at, at + SILENCE_SECONDS) < SILENCE_DB) throw new RenderError('audio_silent_segment');
  }
  const assembled = join(dir, 'loop.pcm');
  await writeFile(assembled, new Uint8Array(loop.buffer));
  const before = await loudness(run, [...format, '-i', assembled]);
  // Ein einziger Faktor für das ganze Stück: nichts wird im Verlauf nachgeregelt. Reicht die Spitze nicht, bleibt es leiser.
  let gain = Math.min(TARGET_LUFS - before.integrated, PEAK_LIMIT - PEAK_MARGIN - before.peak);
  const encode = () => run('ffmpeg', ['-y', '-v', 'error', ...format, '-i', assembled, '-af', `volume=${gain.toFixed(2)}dB`,
    '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '128k', target], quiet);
  await encode();
  let after = await loudness(run, ['-i', target]);
  // LAME dämpft selbst um rund 0,5 dB und verschiebt Spitzen: einmal am Messwert der MP3 nachstellen.
  const correction = Math.min(TARGET_LUFS - after.integrated, PEAK_LIMIT - 0.2 - after.peak);
  if (Math.abs(correction) > 0.2) {
    gain += correction;
    await encode();
    after = await loudness(run, ['-i', target]);
  }
  if (after.peak > PEAK_LIMIT + 0.1) throw new RenderError('audio_format');
  // Gemessen wird die fertige Datei: Sekunde vor dem Ende gegen die erste Sekunde, so wie der Player wiederholt.
  const finished = await decode(run, target, join(dir, 'final.pcm'));
  const played = meter(finished);
  const end = finished.length / CHANNELS / RATE;
  const measured = {
    start, gain, integrated: after.integrated, peak: after.peak,
    seam: played(0, 1) - played(end - 1, end),
    fade: played(end - FADE, end) - played(end - 2 * FADE, end - FADE),
    jump: Math.max(...[0, 1].map(channel => Math.abs(finished[channel] - finished[finished.length - CHANNELS + channel]))),
  };
  if (Math.abs(measured.seam) > MAX_SEAM_STEP) throw new RenderError('audio_loop_seam');
  return measured;
}
