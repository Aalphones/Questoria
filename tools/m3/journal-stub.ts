export class RulesUnavailable extends Error {}
export class SaveJournal {}
export class SaveSizeError extends Error {}
export const sealState = (): never => {
  throw new Error('nicht in der Probe');
};
