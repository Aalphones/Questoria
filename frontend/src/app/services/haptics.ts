let lastPulse = -Infinity;
/** Short optional feedback for explicit actions; no repeated buzz from a held key or frame. */
export function pulseHaptic(ms = 12, pad?: Gamepad | null): void {
  if (typeof navigator === 'undefined' || typeof performance === 'undefined' ||
      (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  const now = performance.now();
  if (now - lastPulse < 90) return;
  lastPulse = now;
  const duration = Math.max(8, Math.min(60, ms));
  try {
    if (pad?.vibrationActuator) {
      void pad.vibrationActuator.playEffect('dual-rumble', {
        duration, startDelay: 0, strongMagnitude: 0.15, weakMagnitude: 0.3,
      }).catch(() => undefined);
    } else if (typeof navigator.vibrate === 'function') navigator.vibrate(duration);
  } catch { /* Haptics may be disabled or absent. Never block input. */ }
}
