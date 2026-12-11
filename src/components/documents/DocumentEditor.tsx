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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import {
  AlertCircle,
  CheckCircle,
  Download,
  ShieldAlert,
  FileText,
  Save,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  TemplateDefinition,
  TemplateField,
  DocumentDraft,
  draftToFieldConfirmations,
  mappingResultsToFieldValues,
  generateDocumentPreview,
  getFieldId,
  type DocumentPreview,
} from "@/lib/document-draft";
import { documentDraftService } from "@/lib/document-draft";
import { DocumentExport } from "@/components/documents/DocumentExport";

interface DocumentEditorProps {
  template: TemplateDefinition;
  projectId: string;
  projectName: string;
  mappingResult: any;
  onSave: (draft: any) => Promise<void>;
  saving?: boolean;
  error?: string | null;
}

export function DocumentEditor({
  template,
  projectId,
  projectName,
  mappingResult,
  onSave,
  saving = false,
  error,
}: DocumentEditorProps) {
  const [fieldValues, setFieldValues] = React.useState<Record<string, string>>(
    mappingResultsToFieldValues(mappingResult.fields)
  );
  const [fieldConfirmations, setFieldConfirmations] = React.useState<
    Record<string, boolean>
  >(
    draftToFieldConfirmations({
      id: "",
      provenance: {
        projectId,
        projectName,
        documentType: template.id,
        mappingSchemaVersion: "1.0.0",
        sourceSections: [],
        createdAt: "",
        updatedAt: "",
      },
      status: "draft",
      fields: mappingResult.fields,
      missingRequired: [],
      vaultStored: false,
    })
  );
  const [isSaving, setIsSaving] = React.useState(saving);
  const [saveError, setSaveError] = React.useState<string | null>(error);
  const [exportOpen, setExportOpen] = React.useState(false);
  const [exportError, setExportError] = React.useState<string | null>(null);

  const handleFieldChange = (fieldId: string, value: string) => {
    setFieldValues((prev) => ({ ...prev, [fieldId]: value }));
  };

  const handleToggleConfirm = (fieldId: string) => {
    setFieldConfirmations((prev) => ({
      ...prev,
      [fieldId]: !prev[fieldId],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setIsSaving(true);

    try {
      const result = await documentDraftService.saveDraft({
        id: `draft-${Date.now()}`,
        provenance: {
          projectId,
          projectName,
          documentType: template.id,
          mappingSchemaVersion: "1.0.0",
          sourceSections: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        status: "draft",
        fields: template.fields.map((f) => ({
          field,
          value: fieldValues[f.id] || null,
          status: fieldValues[f.id] ? "mapped" : "missing",
          userModified: fieldValues[f.id] ? true : false,
          userValue: fieldValues[f.id] || undefined,
        })),
        missingRequired: [],
        vaultStored: false,
      });

      if (result.success) {
        await onSave(result);
      } else {
        setSaveError(result.error || "Impossibile salvare la bozza.");
      }
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Errore sconosciuto durante il salvataggio."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleExport = async () => {
    setExportError(null);

    // Generate a preview from current field values for export
    const preview = generateDocumentPreview({
      templateId: template.id,
      projectId,
      projectName,
      project: undefined,
      draft: null,
      fieldValues,
      fieldConfirmations,
    });

    const exportable = preview.validation.valid && preview.validation.missingRequired.length === 0;
    if (!exportable) {
      setExportError(
        "Impossibile esportare: completare i campi obbligatori e le conferme richieste prima dell'esportazione.",
      );
      return;
    }

    setExportOpen(true);
  };

  const handleExportComplete = (format: string, filename: string) => {
    setExportOpen(false);
    toast.success(`Esportato in ${format.toUpperCase()}`, {
      description: filename,
    });
  };

  const requiredFields = template.fields.filter((f) => f.category === "required");
  const optionalFields = template.fields.filter((f) => f.category === "optional");
  const conditionalFields = template.fields.filter(
    (f) => f.category === "conditional"
  );

  const missingRequired = template.fields.filter(
    (f) =>
      f.category === "required" &&
      (!fieldValues[f.id] || fieldValues[f.id] === "")
  );
  const missingConfirmations = template.fields.filter(
    (f) => f.manualConfirmation && !fieldConfirmations[f.id]
  );
  const canSave = missingRequired.length === 0 && missingConfirmations.length === 0;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-lg font-semibold">{template.title}</h1>
          <p className="text-sm text-muted-foreground">
            Modello: {template.id} - Versione {template.version}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant={
              canSave ? "secondary" : "destructive"
            }
          >
            {canSave ? "Pronto per il salvataggio" : "Campi mancanti"}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={isSaving}
          >
            <Download className="mr-2 h-4 w-4" />
            Esporta
          </Button>
          <Button
            onClick={handleSave}
            disabled={isSaving || !canSave}
            loading={isSaving}
            className="bg-primary hover:bg-primary/90"
          >
            {isSaving ? (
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

      {saveError && (
        <Alert variant="destructive">
          <AlertTitle>Errore di salvataggio</AlertTitle>
          <AlertDescription>{saveError}</AlertDescription>
        </Alert>
      )}

      {exportError && (
        <Alert variant="destructive">
          <AlertTitle>Errore di esportazione</AlertTitle>
          <AlertDescription>{exportError}</AlertDescription>
        </Alert>
      )}

      {missingRequired.length > 0 && (
        <Alert variant="destructive">
          <AlertTitle>Campi obbligatori mancanti</AlertTitle>
          <AlertDescription>
            Completa i seguenti campi obbligatori prima di salvare:
            <ul className="list-disc list-inside mt-1 text-sm">
              {missingRequired.map((f) => (
                <li key={f}>
                  {template.fields.find((tf) => f === getFieldId(f))?.label ||
                    f}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {missingConfirmations.length > 0 && (
        <Alert variant="warning">
          <AlertTitle>Conferma campi richiesti</AlertTitle>
          <AlertDescription>
            Conferma i seguenti campi prima di salvare:
            <ul className="list-disc list-inside mt-1 text-sm">
              {missingConfirmations.map((f) => (
                <li key={f}>
                  {template.fields.find((tf) => f === tf.id)?.label || f}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex-1 overflow-y-auto">
        <Card className="h-full">
          <CardHeader>
            <CardTitle>Campi del documento</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {requiredFields.length > 0 && (
              <fieldset className="border border-border rounded-lg p-4">
                <legend className="text-xs font-medium text-muted-foreground">
                  Campi obbligatori
                </legend>
                <div className="space-y-4">
                  {requiredFields.map((field) => renderField(field))}
                </div>
              </fieldset>
            )}
            {optionalFields.length > 0 && (
              <fieldset className="border border-border rounded-lg p-4">
                <legend className="text-xs font-medium text-muted-foreground">
                  Campi opzionali
                </legend>
                <div className="space-y-4">
                  {optionalFields.map((field) => renderField(field))}
                </div>
              </fieldset>
            )}
            {conditionalFields.length > 0 && (
              <fieldset className="border border-border rounded-lg p-4">
                <legend className="text-xs font-medium text-muted-foreground">
                  Campi condizionali
                </legend>
                <div className="space-y-4">
                  {conditionalFields.map((field) => renderField(field))}
                </div>
              </fieldset>
            )}
          </CardContent>
        </Card>
      </div>

      <DocumentExport
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        template={template}
        preview={generateDocumentPreview({
          templateId: template.id,
          projectId,
          projectName,
          project: undefined,
          draft: null,
          fieldValues,
          fieldConfirmations,
        })}
        onExportComplete={handleExportComplete}
      />
    </div>
  );

  function renderField(field: TemplateField) {
    const value = fieldValues[field.id] || "";
    const confirmed = fieldConfirmations[field.id] ?? false;

    return (
      <div key={field.id} className="space-y-2">
        <div className="flex items-start gap-2">
          <Label htmlField={field.id} className="text-sm font-medium">
            {field.label}
          </Label>
          {field.category === "required" && (
            <Badge variant="destructive" size="xs">
              Obbligatorio
            </Badge>
          )}
          {field.category === "optional" && (
            <Badge variant="secondary" size="xs">
              Opzionale
            </Badge>
          )}
          {field.manualConfirmation && (
            <Badge variant="outline" size="xs">
              Conferma richiesta
            </Badge>
          )}
        </div>
        <Input
          id={field.id}
          type={field.type === "password" ? "password" : "text"}
          value={value}
          onChange={(e) => handleFieldChange(field.id, e.target.value)}
          placeholder={field.helpText || ""}
          className="w-full"
        />
        {field.helpText && (
          <p className="text-xs text-muted-foreground mt-1">
            {field.helpText}
          </p>
        )}
        {field.manualConfirmation && (
          <div className="flex items-center gap-2 mt-2">
            <Checkbox
              id={`confirm-${field.id}`}
              checked={confirmed}
              onCheckedChange={(checked) =>
                handleToggleConfirm(field.id)
              }
            />
            <Label htmlField={`confirm-${field.id}`} className="text-sm">
              Confermo di aver verificato questo dato
            </Label>
          </div>
        )}
        {!field.valid && field.validationResult?.error && (
          <p className="text-xs text-destructive mt-1">
            {field.validationResult.error}
          </p>
        )}
      </div>
    );
  }
}
