/** Reusable raster artwork for context-specific control skins. */
export const CONTROL_ART_KEYS = ['bezel','knob','steer','drive','gas','brake','boost','left','right','up','down','jump','slide','action'] as const;
export type ControlArtKey = typeof CONTROL_ART_KEYS[number];
export type ControlArt = Partial<Record<ControlArtKey,string>>;
export function isControlArt(value:unknown):value is ControlArt|undefined {
  return value===undefined || (!!value && typeof value==='object' && !Array.isArray(value) &&
    Object.entries(value).every(([key,asset])=>(CONTROL_ART_KEYS as readonly string[]).includes(key)&&typeof asset==='string'&&asset.length<=200&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g|avif|gif)$/i.test(asset)));
}
