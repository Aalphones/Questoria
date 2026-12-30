import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const profileFile = join(import.meta.dirname, 'render-profile.json');

// Auf diesem Rechner bestätigt (RTX 3060, 12 GB), gezählt samt Auffüllung. Das Profil kann die Grenze nur senken.
const pixelCeiling = 2_000_000;
const pixelFloor = 512 * 512;
// Die Modelle füllen jede Kante auf dieses Raster auf.
const raster = 16;

const defaults = {
  paused: false,
  max_pixels: pixelCeiling,
  sizes: {
    background: [1872, 1056],
    map: [1872, 1056],
    card: [1024, 1440],
    answer_image: [1024, 1024],
    icon: [1024, 1024],
    sprite: [1040, 1568],
    prop: [1024, 1024],
  },
};

export class RenderError extends Error {
  constructor(code, message = code) {
    super(message);
    this.code = code;
  }
}

function validate(own, profile) {
  const unknown = [
    ...Object.keys(own).filter(key => !Object.hasOwn(defaults, key)),
    ...Object.keys(profile.sizes).filter(role => !Object.hasOwn(defaults.sizes, role)),
  ];
  if (unknown.length) return 'unbekannte Einträge: ' + unknown.join(', ');
  if (typeof profile.paused !== 'boolean') return 'paused muss true oder false sein';
  const { max_pixels: maxPixels } = profile;
  if (!Number.isInteger(maxPixels) || maxPixels < pixelFloor || maxPixels > pixelCeiling) {
    return `max_pixels muss zwischen ${pixelFloor} und ${pixelCeiling} liegen`;
  }
  const isEdge = edge => Number.isInteger(edge) && edge >= 256 && edge <= 4096;
  if (!Object.values(profile.sizes).every(size => Array.isArray(size) && size.length === 2 && size.every(isEdge))) {
    return 'jede Größe ist [Breite, Höhe] mit Kanten von 256 bis 4096';
  }
}

export async function loadProfile() {
  let own = {};
  try {
    own = JSON.parse((await readFile(profileFile, 'utf8')).replace(/^\uFEFF/, ''));
  } catch (error) {
    if (error.code !== 'ENOENT') throw new RenderError('render_profile', 'kein lesbares JSON');
  }
  const profile = { ...defaults, ...own, sizes: { ...defaults.sizes, ...own.sizes } };
  const problem = validate(own, profile);
  if (problem) throw new RenderError('render_profile', problem);
  return profile;
}

// Die Größe, die ComfyUI wirklich rendert. Zielformate entstehen erst danach durch Zuschnitt und Skalierung.
export function renderSize(profile, role, requested) {
  const edges = requested === undefined ? profile.sizes[role] : [requested?.width, requested?.height];
  if (!Array.isArray(edges) || edges.length !== 2 || !edges.every(edge => Number.isInteger(edge) && edge >= (requested === undefined ? 256 : 512) && edge <= 4096)) throw new RenderError('image_size');
  let [width, height] = edges.map(edge => Math.ceil(edge / raster) * raster);
  if (requested !== undefined && width * height > pixelCeiling) throw new RenderError('image_size');
  if (width * height > profile.max_pixels) {
    const scale = Math.sqrt(profile.max_pixels / (width * height));
    [width, height] = [width, height].map(edge => Math.floor(edge * scale / raster) * raster);
  }
  return { width, height };
}


/** Individuelle Ausgabegröße wird erst nach dem Rendern angewendet. */
export function outputSizeArgs(requested) {
  if (requested === undefined) return [];
  const {width,height} = requested ?? {};
  if (![width,height].every(edge => Number.isInteger(edge) && edge >= 64 && edge <= 4096) || width*height > 4194304) throw new RenderError('image_size');
  return ['--width',String(width),'--height',String(height)];
}
