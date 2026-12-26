import type {
  JobAction,
  JobStatus,
  JobType,
  Proposal,
  ProposalAction,
  ProposalStatus,
} from '../../models/development.types';
import type { Decision } from './decision-dialog/decision-dialog';

export const JOB_TYPE_LABELS: Readonly<Record<JobType, string>> = {
  plan: 'Planung',
  implement: 'Umsetzung',
  content: 'Inhalt',
  asset: 'Handarbeit',
  image: 'Bild',
  speech: 'Sprache',
  scene_compile: 'Szene',
};

export const JOB_STATUS_LABELS: Readonly<Record<JobStatus, string>> = {
  draft: 'Wartet auf Freigabe',
  pending: 'Offen',
  claimed: 'In Arbeit',
  review: 'Wartet auf Abnahme',
  ready: 'Fertig',
  blocked: 'Blockiert',
  failed: 'Gescheitert',
  cancelled: 'Abgebrochen',
};

export const EVENT_LABELS: Readonly<Record<string, string>> = {
  create: 'Angelegt',
  claim: 'Übernommen',
  heartbeat: 'Zwischenstand',
  complete: 'Ergebnis gemeldet',
  fail: 'Fehlschlag gemeldet',
  expire: 'Übernahme abgelaufen',
  approve: 'Abgenommen',
  return: 'Zurückgegeben',
  release: 'Freigegeben',
  block: 'Blockiert',
  unblock: 'Fortgesetzt',
  reopen: 'Neu geöffnet',
  cancel: 'Abgebrochen',
};

/** Zustand, in dem ein Auftrag nach der Entscheidung steht. */
export const ACTION_TARGETS: Readonly<Record<JobAction, JobStatus>> = {
  approve: 'ready',
  return: 'pending',
  release: 'pending',
  block: 'blocked',
  unblock: 'pending',
  reopen: 'pending',
  cancel: 'cancelled',
};

const NOTE_LENGTH = 4000;
const REASON_LENGTH = 500;

export function jobDecision(action: JobAction, status: JobStatus, title: string): Decision {
  const texts: Record<JobAction, Pick<Decision, 'confirmLabel' | 'explanation'>> = {
    approve: { confirmLabel: 'Abnehmen', explanation: 'Der Auftrag ist fertig. Aufträge, die darauf warten, werden übernehmbar.' },
    return: { confirmLabel: 'Zurückgeben', explanation: 'Der Auftrag ist wieder offen. Schreibe in die Notiz, was noch fehlt.' },
    release: {
      confirmLabel: status === 'claimed' ? 'Zurücklegen' : 'Freigeben',
      explanation: status === 'claimed'
        ? 'Die Übernahme endet, der Auftrag ist wieder offen.'
        : 'Der Entwurf wird offen und lässt sich übernehmen.',
    },
    block: { confirmLabel: 'Blockieren', explanation: 'Niemand übernimmt den Auftrag, bis du ihn fortsetzt.' },
    unblock: { confirmLabel: 'Fortsetzen', explanation: 'Der Auftrag ist wieder offen, auch ohne abgebrochene Vorgänger.' },
    reopen: { confirmLabel: 'Neu öffnen', explanation: 'Der Auftrag ist wieder offen und bekommt neue Versuche.' },
    cancel: {
      confirmLabel: 'Auftrag abbrechen',
      explanation: 'Endgültig. Offene Aufträge, die auf diesen warten, werden blockiert.',
    },
  };

  return {
    title,
    ...texts[action],
    isNoteRequired: action === 'return' || action === 'block',
    noteLength: NOTE_LENGTH,
  };
}

/** Beschriftung des Knopfs in der Liste; „Abbrechen“ heißt im Dialog der Rückzieher. */
export function actionLabel(action: JobAction, status: JobStatus): string {
  return action === 'cancel' ? 'Abbrechen' : jobDecision(action, status, '').confirmLabel;
}

export function proposalDecision(action: ProposalAction, title: string, priority: number): Decision {
  const decisions: Record<ProposalAction, Decision> = {
    accept: {
      title,
      confirmLabel: 'Annehmen',
      explanation: 'Der Vorschlag wird angenommen und bekommt einen Auftrag zur Planung.',
      isNoteRequired: false,
      noteLength: REASON_LENGTH,
      priority,
    },
    reject: {
      title,
      confirmLabel: 'Ablehnen',
      explanation: 'Alle offenen Aufträge werden abgebrochen. Die Begründung sieht, wer den Vorschlag eingereicht hat.',
      isNoteRequired: true,
      noteLength: REASON_LENGTH,
    },
    release_plan: {
      title,
      confirmLabel: 'Plan freigeben',
      explanation: 'Alle Aufträge im Entwurf werden offen, der Planauftrag gilt als abgenommen.',
      isNoteRequired: false,
      noteLength: REASON_LENGTH,
    },
  };

  return decisions[action];
}

const PROPOSAL_STATUS_LABELS: Readonly<Record<ProposalStatus, string>> = {
  submitted: 'Wartet auf Entscheidung',
  accepted: 'Angenommen',
  rejected: 'Abgelehnt',
};

export function proposalState(proposal: Proposal): string {
  return proposal.done ? 'Erledigt' : PROPOSAL_STATUS_LABELS[proposal.status];
}

/** Zeitstempel der Aufträge kommen ohne Zone und sind UTC. */
export function utcTime(value: string): string {
  return `${value.replace(' ', 'T')}Z`;
}
