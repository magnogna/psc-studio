"use client";

import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  DocumentCatalog,
} from "@/components/documents/DocumentCatalog";
import {
  DocumentEditor,
} from "@/components/documents/DocumentEditor";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, HardHat } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

// Schema di validazione per i modelli documentali
const documentTemplateSchema = z.object({
  id: z.string().min(1, "ID obbligatorio"),
  code: z.string().min(1, "Codice obbligatorio"),
  title: z.string().min(1, "Titolo obbligatorio"),
  role: z.string().min(1, "Ruolo obbligatorio"),
  category: z.string().min(1, "Categoria obbligatoria"),
  description: z.string().min(10, "Descrizione troppo breve (minimo 10 caratteri)"),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, "Versione deve seguire il formato X.Y.Z"),
  status: z.enum(["draft", "published", "archived"]),
});

type DocumentTemplate = z.infer<typeof documentTemplateSchema>;

const MOCK_TEMPLATES: DocumentTemplate[] = [
  {
    id: "RLV-001",
    code: "RLV-001",
    title: "Incarico RLV (Responsabile dei Lavori)",
    role: "Committente",
    category: "Nomine e incarichi",
    description: "Nomina formale del Responsabile dei Lavori per cantiere edile, con indicazione di poteri, doveri e responsabilità.",
    version: "1.0.0",
    status: "published",
  },
  {
    id: "CSP-001",
    code: "CSP-001",
    title: "Designazione CSP",
    role: "Committente",
    category: "Nomine e incarichi",
    description: "Designazione del Coordinatore della Sicurezza per la Progettazione (CSP) ai sensi del D.Lgs. 81/08.",
    version: "1.0.0",
    status: "published",
  },
  {
    id: "CSE-001",
    code: "CSE-001",
    title: "Designazione CSE",
    role: "Committente",
    category: "Nomine e incarichi",
    description: "Designazione del Coordinatore della Sicurezza per l'Esecuzione (CSE) ai sensi del D.Lgs. 81/08.",
    version: "1.0.0",
    status: "published",
  },
  {
    id: "PSC-001",
    code: "PSC-001",
    title: "Trasmissione PSC all'impresa esecutrice",
    role: "Committente",
    category: "Piani della sicurezza",
    description: "Comunicazione formale del Piano di Sicurezza e Coordinamento all'impresa esecutrice ai sensi dell'art. 91 D.Lgs. 81/08.",
    version: "1.0.0",
    status: "published",
  },
  {
    id: "VERB-CSE-001",
    code: "VERB-CSE-001",
    title: "Verbale di visita [CONFORME]",
    role: "Coordinatore Esecuzione",
    category: "Vigilanza",
    description: "Verbale di sopralluogo di cantiere con verifica di conformità alle misure di sicurezza previste dal PSC.",
    version: "1.0.0",
    status: "published",
  },
];

// Valida tutti i template al caricamento
MOCK_TEMPLATES.forEach((tpl) => {
  documentTemplateSchema.parse(tpl);
});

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
  const [activeTemplate, setActiveTemplate] = React.useState<DocumentTemplate | null>(null);
  const [documentContent, setDocumentContent] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSelectTemplate = (template: DocumentTemplate) => {
    setActiveTemplate(template);
    setDocumentContent(`Documento: ${template.title}\nCodice: ${template.code}\nVersione: ${template.version}\n\nContenuto da compilare...\n`);
  };

  const handleSave = async (content: string) => {
    setSaving(true);
    setError(null);
    try {
      // Simulate save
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
      toast.error("Esportazione fallita");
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
                templateId={activeTemplate.id}
                templateTitle={activeTemplate.title}
                content={documentContent}
                onContentChange={setDocumentContent}
                onSave={handleSave}
                onExport={handleExport}
                saving={saving}
                exporting={exporting}
                error={error}
                autoFillData={{
                  Committente: "Mario Rossi",
                  "Responsabile lavori": "Luca Bianchi",
                  Cantiere: "Via Roma, Milano",
                  Oggetto: "Manutenzione straordinaria copertura",
                }}
                missingData={["Data inizio lavori", "Numero lavoratori"]}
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
                      <span>{activeTemplate.role}</span>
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
                        {activeTemplate.status}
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
                templates={MOCK_TEMPLATES}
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
