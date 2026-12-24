/** Konzepte und Leitfäden, wie die Browser-Routen sie liefern. */
export type DocumentSource = 'browser' | 'mcp';

export interface DocumentVersion {
  readonly version: number;
  readonly title: string;
  readonly note: string;
  readonly source: DocumentSource;
  readonly created_at: string;
}

export interface ConceptSummary {
  readonly concept_id: string;
  readonly title: string;
  readonly version: number;
  readonly world_id: string | null;
  readonly account_id: string;
  readonly owner_name: string;
  readonly updated_at: string;
}

export interface ConceptFile {
  readonly file_id: string;
  readonly name: string;
  readonly mime: string;
  readonly bytes: number;
  readonly origin: string | null;
  readonly license: string | null;
  readonly created_at: string;
}

export interface Concept extends ConceptSummary {
  readonly body: string;
  readonly current_version: number;
  readonly versions: readonly DocumentVersion[];
  readonly files: readonly ConceptFile[];
}

export interface OldConceptVersion extends DocumentVersion {
  readonly body: string;
}

export interface ConceptInput {
  readonly title: string;
  readonly body: string;
  readonly note?: string;
}

export interface GuideSummary {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly version: number;
  readonly updated_at: string;
}

export interface GuideVersion extends DocumentVersion {
  readonly account_id: string | null;
  /** Namen liefert der Server nur dem Betreiber. */
  readonly author_name?: string;
  readonly approved_by_name?: string | null;
}

export interface Guide extends GuideSummary {
  readonly body: string;
  readonly current_version: number;
  readonly versions: readonly GuideVersion[];
}

export interface GuideInput {
  readonly title: string;
  readonly summary: string;
  readonly body: string;
  readonly note: string;
  readonly expected_version: number;
}

export interface GuideProposal {
  readonly proposal_id: string;
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly body: string;
  readonly base_version: number;
  /** 0, wenn es den Leitfaden nicht oder nicht mehr gibt. */
  readonly current_version: number;
  readonly note: string;
  readonly account_id: string | null;
  readonly author_name: string;
  readonly created_at: string;
}

export interface ProposalDecision {
  readonly proposal_id: string;
  readonly slug: string;
  readonly status: 'approved' | 'rejected';
  readonly version: number | null;
}
