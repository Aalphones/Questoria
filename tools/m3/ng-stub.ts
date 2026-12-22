// Minimaler Ersatz für @angular/core: die Regeln brauchen nur Dekoratoren und inject, die Probe nutzt nie die Dienste.
const deco = () => () => undefined;
export const Service = deco;
export const Injectable = deco;
export const inject = (): never => {
  throw new Error('inject ist in der Probe nicht verfügbar');
};
export const untracked = <T>(fn: () => T): T => fn();
export const signal = <T>(v: T) => Object.assign(() => v, { set: () => undefined, update: () => undefined });
export const computed = <T>(fn: () => T) => fn;
export const effect = () => undefined;
export class InjectionToken {
  constructor(readonly name: string) {}
}
export const DestroyRef = class {};
export const NgZone = class {};
