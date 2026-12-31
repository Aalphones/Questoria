let lastPulse = -Infinity;
let pulses = 0;
let touchInput = false;
let enabled = true;
const PREFERENCE = 'qst-game-haptics';
try { enabled = typeof localStorage === 'undefined' || localStorage.getItem(PREFERENCE) !== 'false'; } catch { /* optional storage */ }

/** A mouse or keyboard must never vibrate a touch device after switching inputs. */
export function setHapticTouch(active: boolean): void { touchInput = active; }
export function hapticsEnabled(): boolean { return enabled; }
export function setHapticsEnabled(value:boolean):void {
  enabled=value;
  try { localStorage.setItem(PREFERENCE,String(value)); } catch { /* optional storage */ }
  if(!value)try { if(typeof navigator!=='undefined'&&typeof navigator.vibrate==='function')navigator.vibrate(0); } catch { /* optional */ }
}
export function hapticsAvailable():boolean {
  return typeof navigator!=='undefined' && typeof navigator.vibrate==='function' &&
    typeof matchMedia!=='undefined' && matchMedia('(any-pointer: coarse)').matches;
}
/** Used to deduplicate the generic activation feedback against explicit gameplay feedback. */
export function hapticPulseCount():number { return pulses; }
/** Short optional feedback for explicit actions; no repeated buzz from a held key or frame. */
export function pulseHaptic(ms = 12, pad?: Gamepad | null): void {
  if (!enabled || typeof navigator === 'undefined' || typeof performance === 'undefined' ||
      (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  if(!pad?.vibrationActuator && (!touchInput || !hapticsAvailable()))return;
  const now = performance.now();
  if (now - lastPulse < 90) return;
  const duration = Math.max(8, Math.min(60, ms));
  try {
    if (pad?.vibrationActuator) {
      void pad.vibrationActuator.playEffect('dual-rumble', {
        duration, startDelay: 0, strongMagnitude: 0.15, weakMagnitude: 0.3,
      }).catch(() => undefined);
    } else if (!navigator.vibrate(duration)) return;
    lastPulse=now;pulses++;
  } catch { /* Haptics may be disabled or absent. Never block input. */ }
}
