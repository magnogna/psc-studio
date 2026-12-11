"use client";

import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  DocumentCatalog,
} from "@/components/documents/DocumentCatalog";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { HardHat } from "lucide-react";
import { toast } from "sonner";
import {
  getAllCatalogEntries,
} from "@/lib/document-draft";

export const Route = createFileRoute("/documenti")({
  head: () => ({
    meta: [
      { title: "Gestione documentale — OpenPSC Studio" },
      { name: "description", content: "Gestione documentale per la sicurezza nei cantieri." },
    ],
  }),
  component: DocumentiPage,
});

function DocumentiPage() {
  const [activeTemplate, setActiveTemplate] = React.useState<any>(null);
  const [documentContent, setDocumentContent] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const templates = getAllCatalogEntries();

  const handleSelectTemplate = (template: any) => {
    setActiveTemplate(template);
    setDocumentContent(`Documento: ${template.title}\nCodice: ${template.code}\nVersione: ${template.version}\n\nContenuto da compilare...\n`);
  };

  const handleSave = async (content: string) => {
    setSaving(true);
    setError(null);
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));
      toast.success("Documento salvato");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore nel salvataggio");
      toast.error("Salvataggio fallito");
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async (format: "pdf" | "docx") => {
    setExporting(true);
    setError(null);
    try {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      toast.success(`Esportato in ${format.toUpperCase()}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore nell'esportazione");
      toast.error("Esportazione fallito");
    } finally {
      setExporting(false);
    }
  };

  return (
    <main className="min-h-screen bg-background">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-2 font-semibold tracking-tight">
            <HardHat className="h-5 w-5 text-primary" /> Documenti
          </div>
          <nav className="flex items-center gap-4">
            <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
              Home
            </Link>
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-8">
        <h1 className="text-2xl font-semibold mb-6">Gestione documentale</h1>

        {activeTemplate ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <DocumentEditor
                template={activeTemplate}
                projectId="demo-project"
                projectName="Progetto di esempio"
                mappingResult={{
                  fields: [],
                  missingRequired: [],
                  canGenerate: false,
                  mappedAt: new Date().toISOString(),
                }}
                onSave={handleSave}
                saving={saving}
                error={error}
              />
            </div>
            <div className="lg:col-span-1">
              <Card>
                <CardHeader>
                  <CardTitle>Modello selezionato</CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                  <div className="space-y-3">
                    <div className="flex items-start gap-2 text-sm">
                      <span className="font-medium text-muted-foreground">Titolo:</span>
                      <span>{activeTemplate.title}</span>
                    </div>
                    <div className="flex items-start gap-2 text-sm">
                      <span className="font-medium text-muted-foreground">Codice:</span>
                      <span className="font-mono">{activeTemplate.code}</span>
                    </div>
                    <div className="flex items-start gap-2 text-sm">
                      <span className="font-medium text-muted-foreground">Ruolo:</span>
                      <span>{activeTemplate.authorRole}</span>
                    </div>
                    <div className="flex items-start gap-2 text-sm">
                      <span className="font-medium text-muted-foreground">Categoria:</span>
                      <span>{activeTemplate.category}</span>
                    </div>
                    <div className="flex items-start gap-2 text-sm">
                      <span className="font-medium text-muted-foreground">Versione:</span>
                      <span>{activeTemplate.version}</span>
                    </div>
                    <div className="flex items-start gap-2 text-sm">
                      <span className="font-medium text-muted-foreground">Stato:</span>
                      <Badge variant="outline" size="xs">
                        {activeTemplate.status === "published" ? "Pubblicato" : "Bozza"}
                      </Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <DocumentCatalog
                onSelectTemplate={handleSelectTemplate}
                loading={false}
              />
            </div>
            <div className="lg:col-span-1">
              <Card>
                <CardHeader>
                  <CardTitle>Informazioni</CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                  <p className="text-sm text-muted-foreground">
                    Seleziona un modello dal catalogo per iniziare la compilazione.
                  </p>
                  <p className="text-sm text-muted-foreground mt-2">
                    I dati del progetto verranno recuperati automaticamente.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
