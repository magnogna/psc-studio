"use client";

import * as React from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BriefData, MissingInfoItem } from "@/lib/ai/brief/brief-types";

interface BriefInputProps {
  description: string;
  setDescription: (description: string) => void;
  onAnalyze: (description: string) => Promise<void>;
  analyzing: boolean;
  error: string | null;
  extractedData: BriefData | null;
  onDataEdit: (field: keyof BriefData, value: unknown) => void;
}

export function BriefInput({
  description,
  setDescription,
  onAnalyze,
  analyzing,
  error,
  extractedData,
  onDataEdit,
}: BriefInputProps) {
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Descrizione intervento</CardTitle>
        <CardDescription>
          Descrivi l'intervento in linguaggio naturale. L'AI analizzerà il testo e
          estrarrà le informazioni rilevanti per il PSC.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <label className="text-sm font-medium text-muted-foreground">
            Descrizione dell'intervento
          </label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Es: Sostituzione del manto di copertura di un villino monofamiliare. Edificio con terreno di proprietà, accesso da strada pubblica con traffico medio, durata prevista sei mesi, due imprese coinvolte, importo lavori 50.000 euro."
            className="min-h-[120px]"
            rows={4}
          />
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Errore</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Button
          onClick={() => onAnalyze(description)}
          disabled={analyzing || !description.trim()}
          className="w-full"
        >
          {analyzing ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Analisi in corso...
            </>
          ) : (
            "Analizza intervento"
          )}
        </Button>

        {extractedData && (
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
              Informazioni estratte
            </h3>
            <div className="grid gap-2">
              <div className="flex items-start gap-2 text-sm">
                <Badge variant="outline">Tipologia</Badge>
                <span>{extractedData.interventionType ?? "Non specificata"}</span>
              </div>
              <div className="flex items-start gap-2 text-sm">
                <Badge variant="outline">Durata</Badge>
                <span>{extractedData.durationDays ?? "Non specificata"} giorni</span>
              </div>
              <div className="flex items-start gap-2 text-sm">
                <Badge variant="outline">Imprese</Badge>
                <span>{extractedData.companiesCount ?? "Non specificato"}</span>
              </div>
              <div className="flex items-start gap-2 text-sm">
                <Badge variant="outline">Importo</Badge>
                <span>{extractedData.worksAmount ?? "Non specificato"} €</span>
              </div>
            </div>

            {extractedData.aiInterpretations.length > 0 && (
              <div className="p-3 rounded-md bg-yellow-50 border border-yellow-100">
                <p className="text-xs font-medium text-yellow-800 mb-1">
                  Interpretazioni AI (verificare):
                </p>
                <ul className="text-sm text-yellow-700 space-y-1 list-disc list-inside">
                  {extractedData.aiInterpretations.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>
            )}

            {extractedData.missingInfo.length > 0 && (
              <div className="p-3 rounded-md bg-blue-50 border border-blue-100">
                <p className="text-xs font-medium text-blue-800 mb-1">
                  Informazioni mancanti ({extractedData.missingInfo.length}):
                </p>
                <ul className="text-sm text-blue-700 space-y-1 list-disc list-inside">
                  {extractedData.missingInfo.map((item, i) => (
                    <li key={i}>
                      <strong>{item.label}:</strong> {item.description}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface CardDescriptionProps {
  children: React.ReactNode;
}
const CardDescription = React.forwardRef<HTMLDivElement, CardDescriptionProps>(
  ({ className, children }, ref) => (
    <div ref={ref} className={cn("text-sm text-muted-foreground", className)}>
      {children}
    </div>
  )
);
CardDescription.displayName = "CardDescription";
