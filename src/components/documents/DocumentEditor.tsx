"use client";

import * as React from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface DocumentEditorProps {
  templateId: string;
  templateTitle: string;
  content: string;
  onContentChange: (content: string) => void;
  onSave: (content: string) => Promise<void>;
  onExport: (format: "pdf" | "docx") => Promise<void>;
  saving: boolean;
  exporting: boolean;
  error: string | null;
  autoFillData: Record<string, string>;
  missingData: string[];
}

export function DocumentEditor({
  templateId,
  templateTitle,
  content,
  onContentChange,
  onSave,
  onExport,
  saving,
  exporting,
  error,
  autoFillData,
  missingData,
}: DocumentEditorProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-lg font-semibold">{templateTitle}</h1>
          <p className="text-sm text-muted-foreground">
            Modello: {templateId} - Compilazione assistita
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={error ? "destructive" : "secondary"}>
            {error ? "Errore" : "Pronta"}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onExport("pdf")}
            disabled={exporting}
          >
            Esporta PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onExport("docx")}
            disabled={exporting}
          >
            Esporta DOCX
          </Button>
          <Button
            onClick={() => onSave(content)}
            disabled={saving}
            className="bg-primary hover:bg-primary/90"
          >
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Salvataggio...
              </>
            ) : (
              "Salva bozza"
            )}
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-md bg-red-50 border border-red-100 text-red-800 text-sm mb-4">
          {error}
        </div>
      )}

      {missingData.length > 0 && (
        <div className="p-3 rounded-md bg-amber-50 border border-amber-100 text-amber-800 text-sm mb-4">
          <p className="font-semibold mb-1">Dati mancanti:</p>
          <ul className="list-disc list-inside text-sm">
            {missingData.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex-1">
        <Card className="h-full">
          <CardHeader>
            <CardTitle>Contenuto documento</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Textarea
              value={content}
              onChange={(e) => onContentChange(e.target.value)}
              className="h-full w-full font-mono text-sm p-4 bg-transparent focus-visible:outline-none"
              rows={20}
            />
          </CardContent>
        </Card>
      </div>

      {autoFillData && Object.keys(autoFillData).length > 0 && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Dati disponibili per il riempimento automatico</CardTitle>
          </CardHeader>
          <CardContent className="p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.entries(autoFillData).map(([key, value]) => (
                <div key={key} className="flex items-start gap-2 text-xs">
                  <span className="font-medium text-muted-foreground">{key}:</span>
                  <span className="text-sm">{value}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
