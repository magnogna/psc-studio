/**
 * Tipi per le proposte AI e il sistema di approvazione.
 */

export interface Proposal<T = unknown> {
  id: string;
  type: string;
  status: "pending" | "approved" | "rejected" | "modified" | "superseded";
  source: "catalog" | "user" | "ai";
  catalogId?: string;
  catalogVersion?: string;
  data: T;
  justification?: string;
  sources?: Array<{
    authority: string;
    title: string;
    url?: string;
    accessedAt: string;
    pageOrSection?: string;
    contentSupported: string;
    license?: string;
    verified: boolean;
  }>;
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  parentId?: string; // ID della proposta genitore (es. fase per un rischio)
}

export interface ProposalDiff {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface ProposalReview {
  proposalId: string;
  action: "approve" | "reject" | "modify";
  modifiedData?: unknown;
  reviewedAt: string;
  reviewer?: string;
  notes?: string;
}
