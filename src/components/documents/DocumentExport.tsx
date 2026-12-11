"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Download,
  FileText,
  FileTypePdf,
  FileText as FileTypeDocx,
  AlertCircle,
  CheckCircle,
  Loader2,
} from "lucide-react";
import {
  generatePDF,
  generateDOCX,
  downloadBlob,
  validateForExport,
  isExportable,
  type ExportFormat,
  type TemplateDefinition,
  type DocumentPreview,
} from "@/lib/document-draft";
import { toast } from "sonner";

interface DocumentExportProps {
  open: boolean;
  onClose: () => void;
  template: TemplateDefinition;
  preview: DocumentPreview;
  onExportComplete?: (format: ExportFormat, filename: string) => void;
}

interface FormatOption {
  value: ExportFormat;
  label: string;
  icon: React.ElementType;
  description: string;
}

const FORMAT_OPTIONS: FormatOption[] = [
  {
    value: "pdf",
    label: "PDF",
    icon: FileTypePdf,
    description: "Documento stampabile, non modificabile",
  },
  {
    value: "docx",
    label: "DOCX",
    icon: FileTypeDocx,
    description: "Documento modificabile in Microsoft Word",
  },
];

export function DocumentExport({
  open,
  onClose,
  template,
  preview,
  onExportComplete,
}: DocumentExportProps) {
  const [selectedFormat, setSelectedFormat] = React.useState<ExportFormat>("pdf");
  const [isExporting, setIsExporting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [exportedFilename, setExportedFilename] = React.useState<string | null>(null);

  const validationErrors = validateForExport(template, preview);
  const canExport = isExportable(template, preview);

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setExportedFilename(null);

    if (!canExport) {
      setError(
        "Impossibile esportare: completare i campi obbligatori e le conferme richieste prima dell'esportazione.",
      );
      return;
    }

    setIsExporting(true);

    try {
      let result: { success: boolean; blob?: Blob; filename?: string; error?: string };

      if (selectedFormat === "pdf") {
        result = await generatePDF(template, preview, {
          format: "pdf",
          includeDraftWatermark: preview.status === "draft",
          includeMetadata: true,
        });
      } else {
        result = await generateDOCX(template, preview, {
          format: "docx",
          includeDraftWatermark: preview.status === "draft",
          includeMetadata: true,
        });
      }

      if (result.success && result.blob && result.filename) {
        await downloadBlob(result.blob, result.filename);
        setExportedFilename(result.filename);
        setIsExporting(false);
        onExportComplete?.(selectedFormat, result.filename);
        toast.success(`Esportato in ${selectedFormat.toUpperCase()}`, {
          description: `File: ${result.filename}`,
        });
      } else {
        setError(result.error || "Esportazione fallita");
        setIsExporting(false);
        toast.error("Esportazione fallita");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Errore sconosciuto durante l'esportazione.",
      );
      setIsExporting(false);
      toast.error("Esportazione fallito");
    }
  };

  const missingRequiredCount = preview.validation.missingRequired.length;
  const missingConfirmationCount = preview.validation.missingConfirmation.length;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Esporta documento</DialogTitle>
          <DialogDescription>
            Seleziona il formato e esporta il documento.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Format selection */}
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground">
              Formato di esportazione
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {FORMAT_OPTIONS.map((opt) => (
                <Button
                  key={opt.value}
                  onClick={() => setSelectedFormat(opt.value)}
                  variant={selectedFormat === opt.value ? "default" : "outline"}
                  className="flex flex-row items-center justify-between w-full"
                >
                  <div className="flex items-center gap-2">
                    <opt.icon className="h-4 w-4" />
                    <span className="font-medium">{opt.label}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {opt.description}
                  </span>
                </Button>
              ))}
            </div>
          </div>

          {/* Validation status */}
          {!canExport && (
            <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-destructive" />
                <div>
                  <p className="text-sm text-destructive font-medium">
                    Documento non completo
                  </p>
                  <ul className="list-disc list-inside text-xs text-destructive mt-1 space-y-1">
                    {missingRequiredCount > 0 && (
                      <li>
                        {missingRequiredCount} campo/i obbligatorio/i mancante/i
                      </li>
                    )}
                    {missingConfirmationCount > 0 && (
                      <li>
                        {missingConfirmationCount} conferma/e richiesta/e
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {validationErrors && validationErrors.length > 0 && (
            <div className="rounded-md border border-warning/50 bg-warning/10 p-3">
              <p className="text-xs text-warning font-medium">
                Campi da completare prima dell'esportazione:
              </p>
              <ul className="list-disc list-inside text-xs text-warning mt-1 space-y-1">
                {validationErrors.slice(0, 5).map((err) => (
                  <li key={err.fieldId}>{err.label}</li>
                ))}
                {validationErrors.length > 5 && (
                  <li>
                    ...e altri {validationErrors.length - 5} campi
                  </li>
                )}
              </ul>
            </div>
          )}

          {error && (
            <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-destructive text-sm">
              {error}
            </div>
          )}

          {exportedFilename && (
            <div className="rounded-md border border-success/50 bg-success/10 p-3 text-success text-sm">
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4" />
                <span>Esportato: {exportedFilename}</span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isExporting}
          >
            Annulla
          </Button>
          <Button
            onClick={handleExport}
            disabled={isExporting || !canExport}
            loading={isExporting}
          >
            {isExporting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Esportazione...
              </>
            ) : (
              <>
                <Download className="mr-2 h-4 w-4" />
                Esporta in {selectedFormat.toUpperCase()}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
