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
  onConfirm: (contextToSend: string) => void;
  operation: string;
  modelName: string;
  contextToSend: string;
  excludedData: string[];
  onContextChange: (context: string) => void;
}

export function PrivacyConsentDialog({
  isOpen,
  onClose,
  onConfirm,
  operation,
  modelName,
  contextToSend,
  excludedData,
  onContextChange,
}: PrivacyConsentProps) {
  // Consent state is fully scoped to this dialog instance.
  // It resets whenever the dialog mounts (reopens) or unmounts (closes/cancels).
  const [hasConsented, setHasConsented] = React.useState(false);
  // Snapshot of the exact payload at consent time, used to detect mutation.
  const [consentedPayload, setConsentedPayload] = React.useState<string | null>(null);

  // Reset consent when dialog opens/closes (covers close, cancel, reopen).
  React.useEffect(() => {
    if (isOpen) {
      setHasConsented(false);
      setConsentedPayload(null);
    }
  }, [isOpen]);

  // Invalidate consent if the payload changes after consent was given.
  // Uses exact string comparison (not a weak hash) as the identity mechanism.
  React.useEffect(() => {
    if (hasConsented && consentedPayload !== null && consentedPayload !== contextToSend) {
      setHasConsented(false);
      setConsentedPayload(null);
    }
  }, [contextToSend, hasConsented, consentedPayload]);

  const handleConsentChange = (checked: boolean) => {
    setHasConsented(checked);
    if (checked) {
      // Snapshot the exact payload at consent time.
      setConsentedPayload(contextToSend);
    } else {
      setConsentedPayload(null);
    }
  };

  const handleConfirm = () => {
    if (!hasConsented || !consentedPayload) {
      return;
    }
    // Transmit the exact snapshot that was consented to, not the live (possibly mutated) state.
    onConfirm(consentedPayload);
    onClose();
  };

  const handleContextChange = (next: string) => {
    onContextChange(next);
    // If the user edits the payload after consenting, invalidate the consent.
    if (hasConsented) {
      setHasConsented(false);
      setConsentedPayload(null);
    }
  };

  const consentInvalidated =
    hasConsented && consentedPayload !== null && consentedPayload !== contextToSend;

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
        <DialogContent className="space-y-4">
          <div className="bg-muted/50 p-3 rounded-md">
            <p className="text-xs font-semibold text-muted-foreground mb-1">Operazione richiesta</p>
            <p className="text-sm">{operation}</p>
          </div>

          <div className="bg-muted/50 p-3 rounded-md">
            <p className="text-xs font-semibold text-muted-foreground mb-1">Modello AI</p>
            <p className="text-sm">{modelName}</p>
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
            {hasConsented && !consentInvalidated && (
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
            {hasConsented && !consentInvalidated && (
              <p className="text-xs text-green-700 mt-1">
                Consenso registrato. I dati mostrati saranno trasmessi così come appaiono sopra.
              </p>
            )}
          </div>
        </DialogContent>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annulla
          </Button>
          <Button
            variant="primary"
            onClick={handleConfirm}
            disabled={!hasConsented || consentInvalidated}
          >
            {hasConsented && !consentInvalidated ? "Conferma e invia" : "Autorizza e invia"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
