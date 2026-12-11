"use client";

import { useCallback, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Plus,
  AlertCircle,
  CheckCircle,
  ShieldAlert,
  Save,
  Edit3,
  FileText,
  HardHat,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Toaster as SonnerToast } from "@/components/ui/sonner";
import { toast } from "sonner";

import {
  extractProjectFromDsf2,
  usePscProject,
  getDocumentTypeMapping,
  getAllDocumentTypes,
  mapProjectToDocument,
  documentDraftService,
  type DocumentType,
} from "@/lib/document-draft";
import { vaultService } from "@/lib/vault/vault-service";
import { DocumentEditor } from "@/components/documents/DocumentEditor";

export const Route = createFileRoute("/documenti/nuova")({
  head: () => ({
    meta: [
      { title: "Nuova bozza documento — Cantiere PSC" },
      {
        name: "description",
        content: "Genera una bozza documento a partire dai dati del progetto PSC aperto.",
      },
    ],
  }),
  component: NewDraftPage,
});

function NewDraftPage() {
  const navigate = useNavigate();
  const project = usePscProject();

  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [mappingResult, setMappingResult] = useState<any>(null);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [draftSaved, setDraftSaved] = useState<{ id: string; title: string } | null>(null);

  const handleTypeChange = (value: string) => {
    const type = value as DocumentType;
    setSelectedType(type);
    setSaveError(null);
    setDraftSaved(null);

    if (project) {
      const result = mapProjectToDocument(project, type);
      setMappingResult(result);

      const initialValues: Record<string, string> = {};
      for (const field of result.fields) {
        if (field.value) {
          initialValues[field.field.documentField] = field.value;
        }
      }
      setFieldValues(initialValues);
    }
  };

  const handleFieldChange = (fieldName: string, value: string) => {
    setFieldValues((prev) => ({ ...prev, [fieldName]: value }));
  };

  const handleSave = async () => {
    if (!selectedType || !mappingResult || !project) {
      setSaveError("Seleziona un tipo di documento e un progetto valido.");
      return;
    }

    setIsSaving(true);
    setSaveError(null);

    try {
      const vaultReady = await documentDraftService.isVaultReady();
      if (!vaultReady.ready) {
        setSaveError(
          vaultReady.error ||
            "Il Vault non è disponibile. Sbloccalo prima di salvare la bozza.",
        );
        return;
      }

      const mapping = getDocumentTypeMapping(selectedType);

      const draft = documentDraftService.createDraft(
        project.id,
        project.name,
        selectedType,
        mappingResult,
        project.sections,
      );

      for (const field of draft.fields) {
        const userValue = fieldValues[field.field.documentField];
        if (userValue !== undefined) {
          field.userValue = userValue;
          field.userModified = userValue !== (field.value || "");
        }
      }

      const result = await documentDraftService.saveDraft(draft);

      if (result.success) {
        setDraftSaved({ id: draft.id, title: mapping.title });
        toast.success("Bozza salvata", {
          description: `La bozza "${mapping.title}" è stata salvata nel Vault.`,
        });
      } else {
        setSaveError(result.error || "Impossibile salvare la bozza.");
      }
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Errore sconosciuto durante il salvataggio.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleNewDraft = () => {
    setSelectedType(null);
    setMappingResult(null);
    setFieldValues({});
    setSaveError(null);
    setDraftSaved(null);
  };

  if (!project) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-12 text-center">
        <Card>
          <CardContent className="py-12 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-destructive mb-4" />
            <CardTitle>Nessun progetto PSC aperto</CardTitle>
            <CardDescription>
              Apri un file .dsf2 per generare bozze documenti a partire
              dai dati del progetto.
            </CardDescription>
            <CardFooter>
              <Button onClick={() => navigate({ to: "/" })}>
                Torna alla home
              </Button>
            </CardFooter>
            <SonnerToast />
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <SonnerToast />

      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link to="/documenti" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          ← Torna ai documenti
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Nuova bozza documento</h1>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HardHat className="h-4 w-4" /> Configurazione bozza
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label htmlField="document-type">Tipo di documento</Label>
              <select
                value={selectedType || ""}
                onChange={(e) => handleTypeChange(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
              >
                <option value="" disabled>
                  Scegli un modello
                </option>
                {getAllDocumentTypes().map((mapping) => (
                  <option key={mapping.type} value={mapping.type}>
                    {mapping.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlField="project">Progetto PSC</Label>
              <select disabled className="flex h-9 w-full rounded-md border border-input bg-muted px-3 py-1 text-base shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 md:text-sm">
                <option value={project.id}>
                  {project.name} ({project.committente.ragioneSociale || "—"})
                </option>
              </select>
              <p className="text-xs text-muted-foreground">
                I dati vengono letti dal file .dsf2 attualmente aperto.
              </p>
            </div>

            {project && selectedType && (
              <div className="pt-4 border-t border-border">
                <CardHeader>
                  <CardTitle>Dati progetto disponibili</CardTitle>
                </CardHeader>
                <div className="grid gap-3 sm:grid-cols-3">
                  {getDocumentSummary(project).map((line, i) => {
                    const parts = line.split(": ");
                    return (
                      <div
                        key={i}
                        className="rounded-md border bg-muted/50 p-3 text-center"
                      >
                        <div className="text-xs text-muted-foreground uppercase tracking-wider">
                          {parts[0]}
                        </div>
                        <div className="font-medium text-sm">
                          {parts.slice(1).join(": ")}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {selectedType && mappingResult && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Campi del documento: {getDocumentTypeMapping(selectedType).title}
            </CardTitle>
            {mappingResult.missingRequired.length > 0 ? (
              <Badge variant="destructive">
                {mappingResult.missingRequired.length} campo/i obbligatorio/i mancante/i
              </Badge>
            ) : (
              <Badge variant="secondary">Tutti i campi obbligatori presenti</Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            {mappingResult.fields.map((field) => (
              <div
                key={field.field.documentField}
                className="flex items-start gap-3 p-3 rounded-md border bg-card"
              >
                <div className="shrink-0">
                  {field.status === "missing" ? (
                    <AlertCircle className="h-4 w-4 text-destructive" />
                  ) : field.status === "mapped" ? (
                    <CheckCircle className="h-4 w-4 text-success" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>
                <div className="flex-1">
                  <Label htmlField={field.field.documentField} className="text-sm font-medium">
                    {field.field.label}
                  </Label>
                  <div className="flex items-center gap-2 mt-1">
                    <Input
                      id={field.field.documentField}
                      value={fieldValues[field.field.documentField] || field.value || ""}
                      onChange={(e) =>
                        handleFieldChange(field.field.documentField, e.target.value)
                      }
                      placeholder={
                        field.status === "missing" ? "Obbligatorio" : undefined
                      }
                      className="flex-1"
                    />
                    {field.field.manualConfirmation && (
                      <Checkbox
                        id={`confirm-${field.field.documentField}`}
                        checked={!!field.userValue || !!field.value}
                        onCheckedChange={() =>
                          handleToggleField(field.field.documentField)
                        }
                      />
                    )}
                  </div>
                  {field.status === "missing" && field.field.required && (
                    <p className="text-xs text-destructive mt-1">
                      Campo obbligatorio mancante nel progetto.
                    </p>
                  )}
                  {field.sourceSection && (
                    <p className="text-xs text-muted-foreground mt-1">
                      Fonte: {field.sourceSection}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="mb-6">
        <CardFooter>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            {draftSaved ? (
              <div className="flex items-center gap-2 text-success">
                <CheckCircle className="h-4 w-4" />
                <div>
                  <div className="font-medium">Bozza salvata</div>
                  <div className="text-sm text-muted-foreground">
                    {draftSaved.title}
                  </div>
                </div>
              </div>
            ) : (
              <Button
                onClick={handleSave}
                disabled={
                  isSaving ||
                  !selectedType ||
                  !mappingResult.canGenerate ||
                  !project
                }
                loading={isSaving}
                className="w-full sm:w-auto"
              >
                Salva bozza nel Vault
              </Button>
            )}
            <Button
              variant="outline"
              onClick={handleNewDraft}
              disabled={isSaving || !selectedType}
              className="w-full sm:w-auto"
            >
              Nuova bozza
            </Button>
          </div>
        </CardFooter>
      </Card>

      {saveError && (
        <div className="rounded-md border border-destructive/50 bg-destructive/10 p-4 text-destructive text-sm">
          {saveError}
        </div>
      )}
    </main>
  );
}

function getDocumentSummary(project: any): string[] {
  const lines: string[] = [];
  if (project.committente.ragioneSociale) {
    lines.push(`Committente: ${project.committente.ragioneSociale}`);
  }
  if (project.lavoro.oggetto) {
    lines.push(`Oggetto: ${project.lavoro.oggetto}`);
  }
  if (project.lavoro.importo) {
    lines.push(`Importo: €${project.lavoro.importo}`);
  }
  if (project.lavoro.citta) {
    lines.push(`Località: ${project.lavoro.citta}`);
  }
  return lines;
}

function handleToggleField(fieldName: string) {
  // Placeholder - not used with native inputs
}
