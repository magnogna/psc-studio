/**
 * Validatori aggiuntivi per il modulo AI.
 *
 * Estende i validatori base definiti in model-validator.ts con schemi
 * specifici per le proposte, i checkpoint e le generazioni.
 */

import { z } from "zod";
import type { PhaseProposal } from "../../checkpoint/phase-selection-types";

/**
 * Schema per una proposta di fase lavorativa.
 */
export const phaseProposalSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional().nullable(),
  phaseType: z.string().optional().nullable(),
  source: z.enum(["catalog", "user", "ai"]),
  catalogId: z.string().optional(),
  justification: z.string().optional(),
  workOperations: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      description: z.string().optional().nullable(),
      source: z.enum(["catalog", "user", "ai"]),
      catalogId: z.string().optional(),
      justification: z.string().optional(),
      selected: z.boolean(),
    })
  ),
  selected: z.boolean(),
});

/**
 * Valida una proposta di fase.
 */
export function validatePhaseProposal(data: unknown): PhaseProposal {
  const result = phaseProposalSchema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Proposta fase non valida: ${issues}`);
  }
  return result.data as PhaseProposal;
}

/**
 * Schema per il checkpoint di selezione fasi.
 */
export const phaseSelectionCheckpointSchema = z.object({
  id: z.string().min(1),
  interventionDescription: z.string().min(1),
  phases: z.array(phaseProposalSchema),
  status: z.enum(["open", "approved", "rejected"]),
  approvedAt: z.string().optional().nullable(),
  userModifications: z.boolean(),
  createdAt: z.string().min(1),
});

/**
 * Valida un checkpoint di selezione fasi.
 */
export function validatePhaseSelectionCheckpoint(data: unknown): unknown {
  const result = phaseSelectionCheckpointSchema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Checkpoint non valido: ${issues}`);
  }
  return result.data;
}
