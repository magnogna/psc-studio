/**
 * Tracciatore di dipendenze tra fasi, lavorazioni e contenuti generati.
 *
 * Nella FASE 4C questa è un'implementazione di base; nella FASE 4D
 * sarà estesa con il tracciamento completo delle dipendenze tra
 * contenuti AI generati e fasi/lavorazioni del progetto.
 */

import type { PhaseProposal, WorkOperationProposal } from "./phase-selection-types";

/**
 * Traccia le dipendenze di un contenuto generato rispetto a fasi e lavorazioni.
 */
export interface DependencyTrace {
  contentId: string;
  contentType: "risk" | "measure" | "equipment" | "ppe" | "material" | "interference" | "gantt" | "section";
  dependsOn: {
    phaseIds: string[];
    workOperationIds: string[];
  };
}

/**
 * Gestore delle dipendenze.
 */
export class DependencyTracker {
  private traces: Map<string, DependencyTrace> = new Map();

  /**
   * Registra una dipendenza tra un contenuto generato e fasi/lavorazioni.
   */
  registerDependency(trace: DependencyTrace): void {
    this.traces.set(trace.contentId, trace);
  }

  /**
   * Restituisce tutte le dipendenze per un contenuto.
   */
  getDependencies(contentId: string): DependencyTrace | undefined {
    return this.traces.get(contentId);
  }

  /**
   * Verifica se una modifica a una fase o lavorazione ha dipendenti.
   */
  checkDependents(
    phaseIds: string[],
    workOperationIds: string[]
  ): {
    hasDependents: boolean;
    dependentContents: DependencyTrace[];
    message: string | null;
  } {
    const dependents: DependencyTrace[] = [];
    for (const trace of this.traces.values()) {
      const phaseDep = trace.dependsOn.phaseIds.some((id) => phaseIds.includes(id));
      const woDep = trace.dependsOn.workOperationIds.some((id) => workOperationIds.includes(id));
      if (phaseDep || woDep) {
        dependents.push(trace);
      }
    }

    if (dependents.length === 0) {
      return { hasDependents: false, dependentContents: [], message: null };
    }

    const types = [...new Set(dependents.map((d) => d.contentType))];
    return {
      hasDependents: true,
      dependentContents: dependents,
      message: `Questa modifica potrebbe influenzare ${dependents.length} contenuto(i) generato(i) precedentemente: ${types.join(", ")}`,
    };
  }

  /**
   * Rimuove tutte le dipendenze registrate.
   */
  clear(): void {
    this.traces.clear();
  }
}
