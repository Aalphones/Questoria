/** Gerechnet wird in festen Schritten von 1/60 Sekunde und in Kacheln (ADR-047). */
export const STEPS_PER_SECOND = 60;
export const STEP_SECONDS = 1 / STEPS_PER_SECOND;

/** Rundungsspielraum: wer genau auf einer Kante steht, zählt nicht zur Nachbarkachel. */
export const EDGE = 1e-6;

export const GRAVITY = 44;
export const MAX_FALL_SPEED = 20;
