/**
 * Calcola le differenze tra due proposte per visualizzazione.
 */

import type { Proposal } from "./proposal-types";

export function computeProposalDiff(
  oldProposal: Proposal,
  newProposal: Proposal
): {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}[] {
  const diffs: { field: string; oldValue: unknown; newValue: unknown }[] = [];
  const oldData = oldProposal.data as Record<string, unknown>;
  const newData = newProposal.data as Record<string, unknown>;
  const allKeys = new Set([...Object.keys(oldData), ...Object.keys(newData)]);
  for (const key of allKeys) {
    if (!(key in oldData)) {
      diffs.push({ field: key, oldValue: undefined, newValue: newData[key] });
    } else if (!(key in newData)) {
      diffs.push({ field: key, oldValue: oldData[key], newValue: undefined });
    } else if (oldData[key] !== newData[key]) {
      diffs.push({ field: key, oldValue: oldData[key], newValue: newData[key] });
    }
  }
  return diffs;
}
