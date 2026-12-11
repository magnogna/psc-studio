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

/**
 * Calcola un hash semplice del contenuto per rilevare modifiche
 * al payload dopo che il consenso è stato espresso.
 */
function hashContent(content: string): string {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return hash.toString();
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
  const [hasConsented, setHasConsented] = React.useState(false);
  const [consentedContentHash, setConsentedContentHash] = React.useState<string | null>(null);

  // Invalida il consenso se il contenuto viene modificato dopo il consenso
  React.useEffect(() => {
    if (hasConsented) {
      const currentHash = hashContent(contextToSend);
      if (consentedContentHash !== null && consentedContentHash !== currentHash) {
        setHasConsented(false);
        setConsentedContentHash(null);
      }
    }
  }, [contextToSend, hasConsented, consentedContentHash]);

  const handleConfirm = () => {
    if (!hasConsented) {
      // Primo clic: l'utente dichiara di aver letto e dà il consenso alla trasmissione
      setHasConsented(true);
      setConsentedContentHash(hashContent(contextToSend));
      return;
    }
    // Secondo clic: effettua la trasmissione
    onConfirm(contextToSend);
    onClose();
  };

  const handleContextChange = (next: string) => {
    onContextChange(next);
    // Se l'utente modifica il payload dopo aver dato il consenso, invalida il consenso
    if (hasConsented) {
      setHasConsented(false);
      setConsentedContentHash(null);
    }
  };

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
              className="mt-2 w-full text-sm bg-white/50 border border-blue-200 rounded"
              rows={6}
            />
            {hasConsented && (
              <p className="text-xs text-green-700 mt-1">
                Consenso espresso per questo contenuto. Qualsiasi modifica lo annullerà.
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
        </DialogContent>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annulla
          </Button>
          <Button
            variant="primary"
            onClick={handleConfirm}
            disabled={!hasConsented}
          >
            {hasConsented ? "Conferma e invia" : "Ho letto e confermo l'invio"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
