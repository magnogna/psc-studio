/**
 * Gestore del checkpoint obbligatorio per la selezione di fasi e lavorazioni.
 *
 * Il checkpoint è un requisito architetturale vincolante: la pipeline
 * non può procedere alla generazione di rischi, misure, interferenze
 * o Gantt senza che l'utente abbia approvato esplicitamente le fasi
 * e le lavorazioni selezionate.
 */

import type {
  PhaseSelectionCheckpoint,
  PhaseProposal,
  WorkOperationProposal,
  PhaseSelectionResult,
} from "./phase-selection-types";
import { v4 as uuidv4 } from "crypto";

/**
 * Genera un UUID semplice (fallback se crypto.randomUUID non disponibile).
 */
function generateUuid(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Gestore del checkpoint di selezione fasi.
 */
export class PhaseSelectionManager {
  private checkpoint: PhaseSelectionCheckpoint | null = null;
  private listeners: Set<(checkpoint: PhaseSelectionCheckpoint | null) => void> = new Set();

  /**
   * Crea un nuovo checkpoint a partire dalla descrizione dell'intervento
   * e dalle proposte AI.
   */
  createCheckpoint(
    interventionDescription: string,
    phases: PhaseProposal[]
  ): PhaseSelectionCheckpoint {
    const now = new Date().toISOString();
    this.checkpoint = {
      id: generateUuid(),
      interventionDescription,
      phases: phases.map((p) => ({ ...p, selected: false })),
      status: "open",
      approvedAt: null,
      userModifications: false,
      createdAt: now,
    };
    this.notify();
    return { ...this.checkpoint };
  }

  /**
   * Restituisce il checkpoint corrente o null se non esiste.
   */
  getCheckpoint(): PhaseSelectionCheckpoint | null {
    return this.checkpoint ? { ...this.checkpoint } : null;
  }

  /**
   * Iscrittore a cambiamenti del checkpoint.
   */
  subscribe(listener: (checkpoint: PhaseSelectionCheckpoint | null) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const cp = this.getCheckpoint();
    this.listeners.forEach((l) => l(cp));
  }

  /**
   * Se una modifica avviene dopo l'approvazione, il checkpoint viene
   * riaperto e l'approvazione viene invalidata.
   */
  private requireReopenIfApproved(): void {
    if (this.checkpoint && this.checkpoint.status === "approved") {
      this.checkpoint.status = "open";
      this.checkpoint.approvedAt = null;
      this.checkpoint.userModifications = true;
    }
  }

  /**
   * Seleziona o deseleziona una fase.
   */
  togglePhase(phaseId: string): void {
    if (!this.checkpoint) throw new Error("Nessun checkpoint attivo");
    this.requireReopenIfApproved();
    const phase = this.checkpoint.phases.find((p) => p.id === phaseId);
    if (!phase) throw new Error(`Fase non trovata: ${phaseId}`);
    phase.selected = !phase.selected;
    this.checkpoint.userModifications = true;
    this.notify();
  }

  /**
   * Seleziona o deseleziona una lavorazione all'interno di una fase.
   */
  toggleWorkOperation(phaseId: string, workOpId: string): void {
    if (!this.checkpoint) throw new Error("Nessun checkpoint attivo");
    this.requireReopenIfApproved();
    const phase = this.checkpoint.phases.find((p) => p.id === phaseId);
    if (!phase) throw new Error(`Fase non trovata: ${phaseId}`);
    const wo = phase.workOperations.find((w) => w.id === workOpId);
    if (!wo) throw new Error(`Lavorazione non trovata: ${workOpId}`);
    wo.selected = !wo.selected;
    this.checkpoint.userModifications = true;
    this.notify();
  }

  /**
   * Modifica la descrizione di una fase.
   */
  editPhaseDescription(phaseId: string, description: string): void {
    if (!this.checkpoint) throw new Error("Nessun checkpoint attivo");
    this.requireReopenIfApproved();
    const phase = this.checkpoint.phases.find((p) => p.id === phaseId);
    if (!phase) throw new Error(`Fase non trovata: ${phaseId}`);
    phase.description = description;
    this.checkpoint.userModifications = true;
    this.notify();
  }

  /**
   * Modifica la descrizione di una lavorazione.
   */
  editWorkOperationDescription(phaseId: string, workOpId: string, description: string): void {
    if (!this.checkpoint) throw new Error("Nessun checkpoint attivo");
    this.requireReopenIfApproved();
    const phase = this.checkpoint.phases.find((p) => p.id === phaseId);
    if (!phase) throw new Error(`Fase non trovata: ${phaseId}`);
    const wo = phase.workOperations.find((w) => w.id === workOpId);
    if (!wo) throw new Error(`Lavorazione non trovata: ${workOpId}`);
    wo.description = description;
    this.checkpoint.userModifications = true;
    this.notify();
  }

  /**
   * Aggiunge una nuova fase al checkpoint.
   */
  addPhase(phase: Omit<PhaseProposal, "id" | "selected">): void {
    if (!this.checkpoint) throw new Error("Nessun checkpoint attivo");
    this.requireReopenIfApproved();
    const newPhase: PhaseProposal = {
      ...phase,
      id: generateUuid(),
      selected: false,
    };
    this.checkpoint.phases.push(newPhase);
    this.checkpoint.userModifications = true;
    this.notify();
  }

  /**
   * Aggiunge una nuova lavorazione a una fase.
   */
  addWorkOperation(
    phaseId: string,
    workOp: Omit<WorkOperationProposal, "id" | "selected">
  ): void {
    if (!this.checkpoint) throw new Error("Nessun checkpoint attivo");
    this.requireReopenIfApproved();
    const phase = this.checkpoint.phases.find((p) => p.id === phaseId);
    if (!phase) throw new Error(`Fase non trovata: ${phaseId}`);
    const newWo: WorkOperationProposal = {
      ...workOp,
      id: generateUuid(),
      selected: false,
    };
    phase.workOperations.push(newWo);
    this.checkpoint.userModifications = true;
    this.notify();
  }

  /**
   * Rimuove una fase dal checkpoint.
   */
  removePhase(phaseId: string): void {
    if (!this.checkpoint) throw new Error("Nessun checkpoint attivo");
    this.requireReopenIfApproved();
    const idx = this.checkpoint.phases.findIndex((p) => p.id === phaseId);
    if (idx === -1) throw new Error(`Fase non trovata: ${phaseId}`);
    this.checkpoint.phases.splice(idx, 1);
    this.checkpoint.userModifications = true;
    this.notify();
  }

  /**
   * Rimuove una lavorazione da una fase.
   */
  removeWorkOperation(phaseId: string, workOpId: string): void {
    if (!this.checkpoint) throw new Error("Nessun checkpoint attivo");
    this.requireReopenIfApproved();
    const phase = this.checkpoint.phases.find((p) => p.id === phaseId);
    if (!phase) throw new Error(`Fase non trovata: ${phaseId}`);
    const woIdx = phase.workOperations.findIndex((w) => w.id === workOpId);
    if (woIdx === -1) throw new Error(`Lavorazione non trovata: ${workOpId}`);
    phase.workOperations.splice(woIdx, 1);
    this.checkpoint.userModifications = true;
    this.notify();
  }

  /**
   * Riordina le fasi nell'ordine specificato.
   *
   * Accetta solo un ordinamento che contenga esattamente tutti gli
   * identificativi esistenti. Rifiuta ordinamenti incompleti o non validi
   * senza modificare lo stato originale.
   */
  reorderPhases(phaseIds: string[]): void {
    if (!this.checkpoint) throw new Error("Nessun checkpoint attivo");
    this.requireReopenIfApproved();

    const existingIds = new Set(this.checkpoint.phases.map((p) => p.id));
    const inputIds = new Set(phaseIds);

    // Verifica che non ci siano duplicati nell'input
    if (phaseIds.length !== inputIds.size) {
      throw new Error("L'ordinamento contiene identificativi duplicati");
    }

    // Verifica che l'input contenga esattamente gli stessi ID esistenti
    if (phaseIds.length !== existingIds.size) {
      throw new Error(
        "L'ordinamento non contiene esattamente tutte le fasi esistenti"
      );
    }

    for (const id of phaseIds) {
      if (!existingIds.has(id)) {
        throw new Error(`Fase non trovata: ${id}`);
      }
    }

    const ordered = phaseIds.map((id) => {
      const phase = this.checkpoint.phases.find((p) => p.id === id);
      if (!phase) throw new Error(`Fase non trovata: ${id}`);
      return phase;
    });
    this.checkpoint.phases = ordered;
    this.checkpoint.userModifications = true;
    this.notify();
  }

  /**
   * Approva il checkpoint. Dopo questa operazione la pipeline può procedere.
   * Richiede che almeno una fase sia selezionata.
   */
  approve(): PhaseSelectionCheckpoint {
    if (!this.checkpoint) throw new Error("Nessun checkpoint attivo");
    if (this.checkpoint.status !== "open") {
      throw new Error("Checkpoint già approvato o rifiutato");
    }

    // Verifica che almeno una fase sia selezionata
    const selectedPhases = this.checkpoint.phases.filter((p) => p.selected);
    if (selectedPhases.length === 0) {
      throw new Error("È necessario selezionare almeno una fase prima dell'approvazione");
    }

    // Verifica che ogni fase selezionata abbia almeno una lavorazione selezionata
    for (const phase of selectedPhases) {
      const selectedWorkOps = phase.workOperations.filter((w) => w.selected);
      if (selectedWorkOps.length === 0) {
        throw new Error(
          `La fase "${phase.name}" deve avere almeno una lavorazione selezionata`
        );
      }
    }

    this.checkpoint.status = "approved";
    this.checkpoint.approvedAt = new Date().toISOString();
    this.notify();
    return { ...this.checkpoint };
  }

  /**
   * Rifiuta il checkpoint.
   */
  reject(): PhaseSelectionCheckpoint {
    if (!this.checkpoint) throw new Error("Nessun checkpoint attivo");
    if (this.checkpoint.status !== "open") {
      throw new Error("Checkpoint già approvato o rifiutato");
    }
    this.checkpoint.status = "rejected";
    this.notify();
    return { ...this.checkpoint };
  }

  /**
   * Riapre un checkpoint già approvato o rifiutato per nuove modifiche.
   * Qualsiasi modifica dopo l'approvazione invalida l'approvazione.
   */
  reopen(): PhaseSelectionCheckpoint {
    if (!this.checkpoint) throw new Error("Nessun checkpoint attivo");
    this.checkpoint.status = "open";
    this.checkpoint.approvedAt = null;
    this.checkpoint.userModifications = true;
    this.notify();
    return { ...this.checkpoint };
  }

  /**
   * Verifica se il checkpoint può procedere (è stato approvato).
   */
  canProceed(): boolean {
    return this.checkpoint?.status === "approved" ?? false;
  }

  /**
   * Verifica se il checkpoint è eleggibile per l'approvazione.
   *
   * Un checkpoint è eleggibile se:
   * - esiste,
   * - è in stato "open" (non già approvato o rifiutato),
   * - ha almeno una fase selezionata,
   * - ogni fase selezionata ha almeno una lavorazione selezionata.
   *
   * Questo è distinto da canProceed(): canProceed() è true solo dopo
   * l'approvazione, canApprove() è true prima dell'approvazione quando
   * i requisiti di selezione sono soddisfatti.
   */
  canApprove(): boolean {
    if (!this.checkpoint) return false;
    if (this.checkpoint.status !== "open") return false;

    const selectedPhases = this.checkpoint.phases.filter((p) => p.selected);
    if (selectedPhases.length === 0) return false;

    for (const phase of selectedPhases) {
      const selectedWorkOps = phase.workOperations.filter((w) => w.selected);
      if (selectedWorkOps.length === 0) return false;
    }

    return true;
  }

  /**
   * Restituisce il risultato del checkpoint.
   */
  getResult(): PhaseSelectionResult {
    return {
      checkpoint: this.getCheckpoint()!,
      canProceed: this.canProceed(),
    };
  }

  /**
   * Verifica se esistono dipendenze con contenuti generati successivamente.
   * Nella fase 4C questa è una verifica di base; nella FASE 4D sarà
   * integrata con il dependency tracker completo.
   */
  checkDependencies(): {
    hasDependents: boolean;
    dependentTypes: string[];
    message: string | null;
  } {
    if (!this.checkpoint) {
      return { hasDependents: false, dependentTypes: [], message: null };
    }

    // Nella FASE 4C non ci sono ancora contenuti generati successivamente
    // che dipendano dalle fasi. Questa verifica è predisposta per la FASE 4D.
    return {
      hasDependents: false,
      dependentTypes: [],
      message: null,
    };
  }
}
