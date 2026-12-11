"use client";

import * as React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Alert,
  AlertTitle,
  AlertDescription,
} from "@/components/ui/alert";
import {
  FileText,
  CheckCircle,
  ShieldAlert,
  Key,
  Clock,
  Copy,
  Download,
  Loader2,
} from "lucide-react";
import {
  DocumentPreview,
  TemplateDefinition,
  FieldValueWithProvenance,
  countFieldsByProvenance,
  countFieldsByCategory,
  getPreviewSummary,
  isDocumentReadyForReview,
} from "@/lib/document-draft";
import { DocumentExport } from "@/components/documents/DocumentExport";
import { cn } from "@/lib/utils";

interface DocumentPreviewProps {
  template: TemplateDefinition;
  preview: DocumentPreview;
  onSave: () => void;
  saving?: boolean;
  onExportComplete?: (format: string, filename: string) => void;
}

export function DocumentPreview({
  template,
  preview,
  onSave,
  saving = false,
  onExportComplete,
}: DocumentPreviewProps) {
  const summary = getPreviewSummary(preview);
  const isReady = isDocumentReadyForReview(preview);
  const [exportOpen, setExportOpen] = React.useState(false);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold">{template.title}</h1>
          <p className="text-sm text-muted-foreground">
            Versione {template.version} • {template.category}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant={
              preview.validation.valid ? "secondary" : "destructive"
            }
          >
            {preview.validation.valid ? "Pronto" : "Non completo"}
          </Badge>
          <Badge variant="secondary" size="sm">
            {summary.completionPercentage}% completo
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setExportOpen(true)}
            disabled={!isReady}
          >
            <Download className="mr-2 h-4 w-4" />
            Esporta
          </Button>
        </div>
      </div>

      {preview.validation.missingRequired.length > 0 && (
        <Alert variant="destructive" className="mb-4">
          <AlertTitle>Campi obbligatori mancanti</AlertTitle>
          <AlertDescription>
            Completa i seguenti campi obbligatori prima di salvare:
            <ul className="list-disc list-inside mt-1 text-sm">
              {preview.validation.missingRequired.map((fid) => (
                <li key={fid}>
                  {template.fields.find((f) => f.id === fid)?.label || fid}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {preview.validation.missingConfirmation.length > 0 && (
        <Alert variant="warning" className="mb-4">
          <AlertTitle>Conferma campi richiesti</AlertTitle>
          <AlertDescription>
            Conferma i seguenti campi prima di salvare:
            <ul className="list-disc list-inside mt-1 text-sm">
              {preview.validation.missingConfirmation.map((fid) => (
                <li key={fid}>
                  {template.fields.find((f) => f.id === fid)?.label || fid}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex-1 overflow-y-auto">
        <Card className="h-full">
          <CardHeader>
            <CardTitle>Anteprima documento</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {preview.blocks.map((block) => (
              <div key={block.blockId} className="space-y-3">
                {block.title && (
                  <div className="border-b border-border pb-2">
                    <CardTitle className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                      {block.title}
                    </CardTitle>
                  </div>
                )}
                <div className="prose prose-sm max-w-none text-sm">
                  {block.content.replace(
                    /\{([^}]+)\}/g,
                    (match, fieldId) => {
                      const field = block.fields.find((f) => f.fieldId === fieldId);
                      if (field && field.value) {
                        return (
                          <span
                            key={fieldId}
                            className="font-semibold text-primary underline"
                          >
                            {field.value}
                          </span>
                        );
                      }
                      return `<span class="text-muted-foreground">[${fieldId}]</span>`;
                    }
                  )}
                </div>
                {block.fields.length > 0 && (
                  <div className="mt-4 border-t border-border pt-3">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Campi inseriti
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2 mt-2">
                      {block.fields.map((f) => (
                        <div key={f.fieldId} className="flex items-start gap-2 text-xs">
                          <span className="font-medium text-muted-foreground">
                            {f.label}:
                          </span>
                          <span className={cn(
                            "text-sm font-medium",
                            f.provenance === "project"
                              ? "text-primary"
                              : f.provenance === "user"
                              ? "text-success"
                              : f.provenance === "modified"
                              ? "text-warning"
                              : "text-muted-foreground"
                          )}>
                            {f.value || "—"}
                          </span>
                          {f.confirmed && (
                            <CheckCircle className="h-3.5 w-3.5 text-success ml-1" />
                          )}
                          {f.provenance === "missing" && (
                            <span className="text-destructive">
                              (non disponibile)
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 border-t border-border pt-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-success" />
              <span className="text-sm font-medium">Sommario documento</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-3 text-sm">
              <div className="rounded-md border bg-muted/50 p-3 text-center">
                <div className="text-xs text-muted-foreground uppercase tracking-wider">
                  Totale campi
                </div>
                <div className="font-semibold">{summary.totalFields}</div>
              </div>
              <div className="rounded-md border bg-success/10 p-3 text-center">
                <div className="text-xs text-success uppercase tracking-wider">
                  Completati
                </div>
                <div className="font-semibold text-success">{summary.completedFields}</div>
              </div>
              <div className="rounded-md border bg-destructive/10 p-3 text-center">
                <div className="text-xs text-destructive uppercase tracking-wider">
                  Mancanti
                </div>
                <div className="font-semibold text-destructive">{summary.missingRequired}</div>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={isReady ? "secondary" : "outline"} size="sm">
              {summary.completionPercentage}% completo
            </Badge>
            <Button
              onClick={onSave}
              disabled={!isReady || saving}
              loading={saving}
              className="w-full sm:w-auto"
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
      </div>

      <DocumentExport
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        template={template}
        preview={preview}
        onExportComplete={onExportComplete}
      />
    </div>
  );
}
