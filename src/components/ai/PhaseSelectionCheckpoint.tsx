"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";
import type { PhaseProposal, WorkOperationProposal } from "@/lib/ai/checkpoint/phase-selection-types";

interface PhaseSelectionCheckpointProps {
  phases: PhaseProposal[];
  onTogglePhase: (phaseId: string) => void;
  onToggleWorkOperation: (phaseId: string, workOpId: string) => void;
  onEditPhaseDescription: (phaseId: string, description: string) => void;
  onEditWorkOperationDescription: (phaseId: string, workOpId: string, description: string) => void;
  onEditPhaseName: (phaseId: string, name: string) => void;
  onEditWorkOperationName: (phaseId: string, workOpId: string, name: string) => void;
  onAddPhase: (phase: Omit<PhaseProposal, "id" | "selected">) => void;
  onAddWorkOperation: (
    phaseId: string,
    workOp: Omit<WorkOperationProposal, "id" | "selected">
  ) => void;
  onRemovePhase: (phaseId: string) => void;
  onRemoveWorkOperation: (phaseId: string, workOpId: string) => void;
  onApprove: () => void;
  onReject: () => void;
  onReopen: () => void;
  status: "open" | "approved" | "rejected";
  /** Se true, il checkpoint è eleggibile per l'approvazione (almeno una fase e una lavorazione selezionate). */
  canApprove: boolean;
  /** Se true, il checkpoint è già stato approvato (la pipeline può procedere). */
  canProceed: boolean;
  analyzing: boolean;
}

interface EditState {
  phaseId: string | null;
  workOpId: string | null;
  type: "phaseName" | "phaseDesc" | "workOpName" | "workOpDesc" | null;
  value: string;
}

export function PhaseSelectionCheckpoint({
  phases,
  onTogglePhase,
  onToggleWorkOperation,
  onEditPhaseDescription,
  onEditWorkOperationDescription,
  onEditPhaseName,
  onEditWorkOperationName,
  onAddPhase,
  onAddWorkOperation,
  onRemovePhase,
  onRemoveWorkOperation,
  onApprove,
  onReject,
  onReopen,
  status,
  canApprove,
  canProceed,
  analyzing,
}: PhaseSelectionCheckpointProps) {
  const [expandedPhases, setExpandedPhases] = React.useState<Set<string>>(new Set());
  const [editState, setEditState] = React.useState<EditState>({
    phaseId: null,
    workOpId: null,
    type: null,
    value: "",
  });

  const togglePhaseExpansion = (phaseId: string) => {
    setExpandedPhases((prev) => {
      const next = new Set(prev);
      if (next.has(phaseId)) next.delete(phaseId);
      else next.add(phaseId);
      return next;
    });
  };

  const phaseSourceBadge = (source: string) => {
    switch (source) {
      case "catalog":
        return <Badge variant="outline" size="xs">Catalogo</Badge>;
      case "user":
        return <Badge variant="secondary" size="xs">Utente</Badge>;
      case "ai":
        return <Badge variant="destructive" size="xs">AI</Badge>;
      default:
        return null;
    }
  };

  const selectedPhases = phases.filter((p) => p.selected);
  const phasesWithNoWorkOps = selectedPhases.filter(
    (p) => p.workOperations.filter((w) => w.selected).length === 0
  );

  const isEditMode = (phaseId: string, type: "phaseName" | "phaseDesc", workOpId?: string) => {
    return editState.phaseId === phaseId && editState.type === type && (!workOpId || editState.workOpId === workOpId);
  };

  const isWorkOpEditMode = (phaseId: string, workOpId: string, type: "workOpName" | "workOpDesc") => {
    return editState.phaseId === phaseId && editState.workOpId === workOpId && editState.type === type;
  };

  const handleEditStart = (field: "phaseName" | "phaseDesc" | "workOpName" | "workOpDesc", phaseId: string, workOpId?: string, currentValue: string) => {
    setEditState({ phaseId, workOpId: workOpId ?? null, type: field, value: currentValue });
  };

  const handleEditChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEditState((prev) => ({ ...prev, value: e.target.value }));
  };

  const handleEditSave = () => {
    const { phaseId, workOpId, type, value } = editState;
    if (!phaseId || !type) return;

    const trimmed = value.trim();
    if (!trimmed) return; // Don't save empty values

    if (type === "phaseName") {
      onEditPhaseName(phaseId, trimmed);
    } else if (type === "phaseDesc") {
      onEditPhaseDescription(phaseId, trimmed);
    } else if (type === "workOpName" && workOpId) {
      onEditWorkOperationName(phaseId, workOpId, trimmed);
    } else if (type === "workOpDesc" && workOpId) {
      onEditWorkOperationDescription(phaseId, workOpId, trimmed);
    }

    setEditState({ phaseId: null, workOpId: null, type: null, value: "" });
  };

  const handleEditCancel = () => {
    setEditState({ phaseId: null, workOpId: null, type: null, value: "" });
  };

  const handleEditKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleEditSave();
    } else if (e.key === "Escape") {
      handleEditCancel();
    }
  };

  const canApproveNow = canApprove;

  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle className="text-lg font-semibold">
          Selezione fasi e lavorazioni
        </CardTitle>
        <CardDescription>
          Verifica e conferma le fasi lavorative e le relative lavorazioni.
          Questo passaggio è obbligatorio prima di procedere alla generazione
          di rischi, misure e cronoprogramma.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">
            Stato:{status === "approved" ? " Approvato" : status === "rejected" ? " Rifiutato" : " Aperto"}
          </span>
          {status === "approved" && (
            <Badge variant="secondary">Checkpoint superato</Badge>
          )}
          {status === "rejected" && (
            <Badge variant="destructive">Checkpoint rifiutato</Badge>
          )}
        </div>

        {/* Validazione: almeno una fase e una lavorazione per fase selezionata */}
        {status === "open" && selectedPhases.length === 0 && (
          <div className="rounded-md border border-orange-200 bg-orange-50 p-3 text-orange-800 text-sm">
            Seleziona almeno una fase per procedere.
          </div>
        )}
        {phasesWithNoWorkOps.length > 0 && (
          <div className="rounded-md border border-orange-200 bg-orange-50 p-3 text-orange-800 text-sm">
            Seleziona almeno una lavorazione per:{""}
            {phasesWithNoWorkOps.map((p) => p.name).join(", ")}.
          </div>
        )}

        {phases.map((phase) => (
          <Card key={phase.id} className="border-[1px]">
            <CardHeader className="flex items-center justify-between p-3">
              <div className="flex items-center gap-2 cursor-pointer" onClick={() => togglePhaseExpansion(phase.id)}>
                <Checkbox
                  id={`phase-${phase.id}`}
                  checked={phase.selected}
                  onCheckedChange={() => onTogglePhase(phase.id)}
                  aria-label={`Seleziona fase ${phase.name}`}
                />
                {isEditMode(phaseId, "phaseName") ? (
                  <div className="flex items-center gap-2">
                    <Input
                      id={`edit-phase-name-${phase.id}`}
                      value={editState.value}
                      onChange={handleEditChange}
                      onKeyDown={handleEditKeyDown}
                      onBlur={handleEditSave}
                      autoFocus
                      className="text-sm font-medium text-foreground w-40"
                    />
                    <div className="flex items-center gap-1">
                      <Button
                        variant="size-sm"
                        onClick={handleEditSave}
                        disabled={!editState.value.trim()}
                        className="text-xs px-2 py-1"
                      >
                        Salva
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleEditCancel}
                        className="text-xs px-2 py-1"
                      >
                        Annulla
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <span className="font-medium">{phase.name}</span>
                    {phaseSourceBadge(phase.source)}
                  </>
                )}
              </div>
              <button
                onClick={() => onRemovePhase(phase.id)}
                className="text-xs text-destructive hover:text-destructive/80"
                aria-label={`Rimuovi fase ${phase.name}`}
              >
                Rimuovi
              </button>
            </CardHeader>
            <CardContent
              className={cn("p-3", !expandedPhases.has(phase.id) && "hidden")}
            >
              <div className="space-y-3">
                {/* Descrizione */}
                <div className="flex items-start gap-2">
                  <label htmlField={`desc-${phase.id}`} className="text-xs font-medium text-muted-foreground w-20">
                    Descrizione:
                  </label>
                  {phase.description ? (
                    isEditMode(phaseId, "phaseDesc") ? (
                      <div className="flex items-center gap-2">
                        <Input
                          id={`edit-phase-desc-${phase.id}`}
                          value={editState.value}
                          onChange={handleEditChange}
                          onKeyDown={handleEditKeyDown}
                          onBlur={handleEditSave}
                          autoFocus
                          className="text-sm text-sm w-64"
                        />
                        <div className="flex items-center gap-1">
                          <Button
                            variant="size-sm"
                            onClick={handleEditSave}
                            disabled={!editState.value.trim()}
                            className="text-xs px-2 py-1"
                          >
                            Salva
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleEditCancel}
                            className="text-xs px-2 py-1"
                          >
                            Annulla
                          </Button>
                        </div>
                      ) : (
                        <>
                          <span className="text-sm">{phase.description}</span>
                          <button
                            id={`edit-desc-${phase.id}`}
                            onClick={() => handleEditStart("phaseDesc", phase.id, phase.description || "")}
                            className="text-xs text-primary underline underline-offset-4 hover:text-primary/80"
                          >
                            Modifica
                          </button>
                        </>
                      )}
                    </div>

                {/* Lavorazioni */}
                <div className="mt-3">
                  <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                    Lavorazioni ({phase.workOperations.length})
                  </h4>
                  {phase.workOperations.map((wo) => (
                    <div key={wo.id} className="flex items-start gap-2 p-2 rounded-md border border-muted/50 bg-muted/20">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id={`wo-${phase.id}-${wo.id}`}
                          checked={wo.selected}
                          onCheckedChange={() => onToggleWorkOperation(phase.id, wo.id)}
                          aria-label={`Seleziona lavorazione ${wo.name}`}
                        />
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            {isEditMode(phaseId, "workOpName", wo.id) ? (
                              <div className="flex items-center gap-2">
                                <Input
                                  id={`edit-wo-name-${wo.id}`}
                                  value={editState.value}
                                  onChange={handleEditChange}
                                  onKeyDown={handleEditKeyDown}
                                  onBlur={handleEditSave}
                                  autoFocus
                                  className="text-sm font-medium text-sm w-40"
                                />
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="size-sm"
                                    onClick={handleEditSave}
                                    disabled={!editState.value.trim()}
                                    className="text-xs px-2 py-1"
                                  >
                                    Salva
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={handleEditCancel}
                                    className="text-xs px-2 py-1"
                                  >
                                    Annulla
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <span className="text-sm font-medium">{wo.name}</span>
                            )}
                            {phaseSourceBadge(wo.source)}
                          </div>
                          <button
                            onClick={() => onRemoveWorkOperation(phase.id, wo.id)}
                            className="text-xs text-destructive hover:text-destructive/80"
                            aria-label={`Rimuovi lavorazione ${wo.name}`}
                          >
                            Rimuovi
                          </button>
                        </div>
                        <div className="flex items-start gap-2">
                          {/* Descrizione lavorazione */}
                          <div className="flex items-start gap-2">
                            <label className="text-xs font-medium text-muted-foreground w-20">
                              Descrizione:
                            </label>
                            {isEditMode(phaseId, "workOpDesc", wo.id) ? (
                              <div className="flex items-center gap-2">
                                <Input
                                  id={`edit-wo-desc-${wo.id}`}
                                  value={editState.value}
                                  onChange={handleEditChange}
                                  onKeyDown={handleEditKeyDown}
                                  onBlur={handleEditSave}
                                  autoFocus
                                  className="text-sm text-sm w-64"
                                />
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="size-sm"
                                    onClick={handleEditSave}
                                    disabled={!editState.value.trim()}
                                    className="text-xs px-2 py-1"
                                  >
                                    Salva
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={handleEditCancel}
                                    className="text-xs px-2 py-1"
                                  >
                                    Annulla
                                  </Button>
                                </div>
                              ) : (
                                <>
                                  <span className="text-sm">{wo.description || "—"}</span>
                                  <button
                                    id={`edit-wo-desc-${wo.id}`}
                                    onClick={() => handleEditStart("workOpDesc", phaseId, wo.id, wo.description || "")}
                                    className="text-xs text-primary underline underline-offset-4 hover:text-primary/80"
                                  >
                                    Modifica
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
            </CardContent>
          </Card>
        ))}

        <div className="flex items-center gap-2 mt-4">
          <Button
            id="add-phase-btn"
            variant="outline"
            size="sm"
            onClick={() => onAddPhase({ name: "", description: "", source: "user", phaseType: "", workOperations: [], selected: false })}
          >
            Aggiungi fase
          </Button>
        </div>

        <div className="flex justify-end gap-2 mt-6">
          {status === "open" ? (
            <>
              <Button variant="outline" id="reject-btn" onClick={onReject}>
                Rifiuta
              </Button>
              <Button
                id="approve-btn"
                onClick={onApprove}
                disabled={!canApprove || analyzing}
                className="bg-primary hover:bg-primary/90"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Conferma...
                  </>
                ) : (
                  "Conferma fasi e lavorazioni e procedi"
                )}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" id="reopen-btn" onClick={onReopen}>
                Riapri modifica
              </Button>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
