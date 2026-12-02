/**
 * Tipi per il passaggio di selezione fasi e lavorazioni.
 */

import type { AIProposal } from "../../types";

export interface PhaseProposal {
  id: string;
  name: string;
  description: string | null;
  phaseType: string | null;
  source: "catalog" | "user" | "ai";
  catalogId?: string;
  catalogVersion?: string;
  justification?: string;
  sources?: Array<{
    authority: string;
    title: string;
    url?: string;
    verified: boolean;
  }>;
  workOperations: WorkOperationProposal[];
  selected: boolean;
}

export interface WorkOperationProposal {
  id: string;
  name: string;
  description: string | null;
  source: "catalog" | "user" | "ai";
  catalogId?: string;
  justification?: string;
  selected: boolean;
}

export interface PhaseSelectionCheckpoint {
  id: string;
  interventionDescription: string;
  phases: PhaseProposal[];
  status: "open" | "approved" | "rejected";
  approvedAt: string | null;
  userModifications: boolean;
  createdAt: string;
}

export interface PhaseSelectionResult {
  checkpoint: PhaseSelectionCheckpoint;
  canProceed: boolean;
}
