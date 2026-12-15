"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogTitle,
} from "@/components/ui/dialog";

interface PrivacyConsentProps {
  isOpen: boolean;
  onClose: () => void;
  /**
   * Snapshot di invio autorizzato dall'utente.
   * Contiene payload, operazione e ID modello esattamente come mostrati nel dialogo.
   */
  onConfirm: (snapshot: ConsentSnapshot) => Promise<void>;
  operation: string;
  /** ID effettivo del modello OpenRouter selezionato (null se nessuno selezionato). */
  modelId: string | null;
  /** Nome leggibile del modello per la visualizzazione. */
  modelName: string;
  contextToSend: string;
  excludedData: string[];
  onContextChange: (context: string) => void;
  analyzing: boolean;
}

/**
 * Snapshot immutabile dei valori autorizzati dall'utente al momento del consenso.
 * Deve corrispondere esattamente ai valori inviati nella richiesta OpenRouter.
 */
export interface ConsentSnapshot {
  payload: string;
  operation: string;
  modelId: string;
}

export function PrivacyConsentDialog({
  isOpen,
  onClose,
  onConfirm,
  operation,
  modelId,
  modelName,
  contextToSend,
  excludedData,
  onContextChange,
}: PrivacyConsentProps) {
  const [hasConsented, setHasConsented] = React.useState(false);
  const [consentedPayload, setConsentedPayload] = React.useState<string | null>(null);
  const [consentedOperation, setConsentedOperation] = React.useState<string | null>(null);
  const [consentedModelId, setConsentedModelId] = React.useState<string | null>(null);
  // Synchronous guard (React ref, not state) to prevent double-clicks
  // even when React batches state updates in React 19.
  const isSubmittingRef = React.useRef(false);

  // Reset consenso quando il dialogo si apre (copre close, cancel, riapertura).
  React.useEffect(() => {
    if (isOpen) {
      setHasConsented(false);
      setConsentedPayload(null);
      setConsentedOperation(null);
      setConsentedModelId(null);
    }
  }, [isOpen]);

  // Invalida il consenso se il payload cambia dopo che il consenso è stato dato.
  React.useEffect(() => {
    if (
      hasConsented &&
      consentedPayload !== null &&
      consentedPayload !== contextToSend
    ) {
      setHasConsented(false);
      setConsentedPayload(null);
    }
  }, [contextToSend, hasConsented, consentedPayload]);

  // Invalida il consenso se l'operazione cambia dopo il consenso.
  React.useEffect(() => {
    if (
      hasConsented &&
      consentedOperation !== null &&
      consentedOperation !== operation
    ) {
      setHasConsented(false);
      setConsentedPayload(null);
      setConsentedOperation(null);
    }
  }, [operation, hasConsented, consentedOperation]);

  // Invalida il consenso se il modello cambia dopo il consenso.
  React.useEffect(() => {
    if (
      hasConsented &&
      consentedModelId !== null &&
      consentedModelId !== modelId
    ) {
      setHasConsented(false);
      setConsentedPayload(null);
      setConsentedModelId(null);
    }
  }, [modelId, hasConsented, consentedModelId]);

  const handleConsentChange = (checked: boolean) => {
    setHasConsented(checked);
    if (checked) {
      setConsentedPayload(contextToSend);
      setConsentedOperation(operation);
      setConsentedModelId(modelId);
    } else {
      setConsentedPayload(null);
      setConsentedOperation(null);
      setConsentedModelId(null);
    }
  };

  const handleConfirm = async () => {
    if (!hasConsented || !consentedPayload || !consentedOperation || !consentedModelId || isSubmittingRef.current || analyzing) {
      return;
    }
    // Verifica che il modello sia effettivamente selezionato prima di trasmettere.
    if (!modelId) {
      return;
    }
    const snapshot: ConsentSnapshot = {
      payload: consentedPayload,
      operation: consentedOperation,
      modelId,
    };
    isSubmittingRef.current = true;
    try {
      await onConfirm(snapshot);
    } finally {
      isSubmittingRef.current = false;
      // Il consenso viene consumato una sola volta: per ritentare serve nuovo consenso esplicito.
      setHasConsented(false);
      setConsentedPayload(null);
      setConsentedOperation(null);
      setConsentedModelId(null);
    }
  };

  const handleContextChange = (next: string) => {
    onContextChange(next);
    if (hasConsented) {
      setHasConsented(false);
      setConsentedPayload(null);
      setConsentedOperation(null);
      setConsentedModelId(null);
    }
  };

  const consentInvalidated =
    hasConsented &&
    consentedPayload !== null &&
    consentedPayload !== contextToSend;
  const consentInvalidatedByModel =
    hasConsented &&
    consentedModelId !== null &&
    consentedModelId !== modelId;

  return (
    <Dialog open={isOpen} onOpenChange={onClose} modal>
      <DialogOverlay />
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Consenso trasmissione dati a OpenRouter</DialogTitle>
          <DialogDescription>
            Prima di inviare dati a OpenRouter per l'operazione selezionata, verifica cosa verrà trasmesso.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="bg-muted/50 p-3 rounded-md">
            <p className="text-xs font-semibold text-muted-foreground mb-1">Operazione richiesta</p>
            <p className="text-sm">{operation}</p>
          </div>

          <div className="bg-muted/50 p-3 rounded-md">
            <p className="text-xs font-semibold text-muted-foreground mb-1">Modello AI</p>
            <p className="text-sm">{modelId || "Nessun modello selezionato"}</p>
          </div>

          <div className="bg-blue-50 border border-blue-100 rounded-md p-3">
            <p className="text-xs font-semibold text-blue-800 mb-1">
              Dati che verranno trasmessi
            </p>
            <Textarea
              value={contextToSend}
              onChange={(e) => handleContextChange(e.target.value)}
              readOnly={hasConsented && !consentInvalidated}
              className="mt-2 w-full text-sm bg-white/50 border border-blue-200 rounded"
              rows={6}
            />
            {consentInvalidated && (
              <p className="text-xs text-orange-700 mt-1">
                Il contenuto è stato modificato dopo il consenso. Rivedi e riconferma prima di inviare.
              </p>
            )}
            {consentInvalidatedByModel && (
              <p className="text-xs text-orange-700 mt-1">
                Il modello è stato modificato dopo il consenso. Rivedi e riconferma prima di inviare.
              </p>
            )}
            {hasConsented && !consentInvalidated && !consentInvalidatedByModel && (
              <p className="text-xs text-green-700 mt-1">
                Consenso espresso per questo contenuto esatto. Qualsiasi modifica lo annullerà.
              </p>
            )}
          </div>

          <div className="bg-green-50 border border-green-100 rounded-md p-3">
            <p className="text-xs font-semibold text-green-800 mb-1">
              Dati esclusi dalla trasmissione
            </p>
            <ul className="text-sm text-green-700 space-y-1 list-disc list-inside">
              {excludedData.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="bg-muted/50 p-3 rounded-md">
            <Checkbox
              id="consent-checkbox"
              checked={hasConsented}
              onCheckedChange={handleConsentChange}
            />
            <label htmlFor="consent-checkbox" className="text-sm text-foreground ml-2 cursor-pointer">
              Confermo di aver letto e autorizzo la trasmissione dei dati sopra mostrati a OpenRouter per questa operazione.
            </label>
            {hasConsented && !consentInvalidated && !consentInvalidatedByModel && (
              <p className="text-xs text-green-700 mt-1">
                Consenso registrato. I dati mostrati saranno trasmessi così come appaiono sopra.
              </p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annulla
          </Button>
          <Button
            variant="primary"
            onClick={handleConfirm}
            disabled={!hasConsented || consentInvalidated || isSubmittingRef.current || analyzing}
          >
            {isSubmittingRef.current ? (
              <>
                Invio in corso...
              </>
            ) : hasConsented && !consentInvalidated ? (
              "Conferma e invia"
            ) : (
              "Autorizza e invia"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
