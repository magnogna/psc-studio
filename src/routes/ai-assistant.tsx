"use client";

import * as React from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  BriefInput,
} from "@/components/ai/BriefInput";
import {
  PhaseSelectionCheckpoint,
} from "@/components/ai/PhaseSelectionCheckpoint";
import {
  ProposalReview,
} from "@/components/ai/ProposalReview";
import {
  PipelineManager,
} from "@/lib/ai/pipeline/pipeline-manager";
import {
  BriefParser,
} from "@/lib/ai/brief/brief-parser";
import {
  PhaseSelectionManager,
} from "@/lib/ai/checkpoint/phase-selection-manager";
import {
  CompletionService,
} from "@/lib/ai/services/completion-service";
import {
  ModelSelectionService,
} from "@/lib/ai/services/models-service";
import {
  ConnectionService,
} from "@/lib/ai/services/connection-service";
import {
  OpenRouterClient,
} from "@/lib/ai/openrouter/openrouter-client";
import {
  MemoryCredentialProvider,
} from "@/lib/ai/credentials/memory-credential-provider";
import {
  createAIConfig,
} from "@/lib/ai/ai-config";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { HardHat } from "lucide-react";
import { toast } from "sonner";
import {
  PrivacyConsentDialog,
} from "@/components/ai/PrivacyConsentDialog";
import {
  useDoc,
  getDoc,
  type Dsf2File,
} from "@/lib/dsf2/store";
import {
  buildProjectContext,
  type ProjectContext,
} from "@/lib/ai/context/context-builder";
import {
  filterProjectContext,
} from "@/lib/ai/context/context-filter";
import {
  archiveService,
  type ArchiveData,
} from "@/lib/archives/archive-service";

export const Route = createFileRoute("/ai-assistant")({
  head: () => ({
    meta: [
      { title: "Assistente AI — OpenPSC Studio" },
      { name: "description", content: "Assistente AI per la redazione guidata del PSC." },
    ],
  }),
  component: AIAssistantPage,
});

/**
 * Snapshot immutabile dei valori autorizzati dall'utente al momento del consenso.
 * Deve corrispondere esattamente ai valori inviati nella richiesta OpenRouter.
 */
interface ConsentSnapshot {
  payload: string;
  operation: string;
  modelId: string;
}

function AIAssistantPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = React.useState("brief");
  const [analyzing, setAnalyzing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [privacyDialogOpen, setPrivacyDialogOpen] = React.useState(false);
  const [contextToSend, setContextToSend] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  // Synchronous guard (React ref, not state) to prevent duplicate submissions
  // even when React batches state updates in React 19.
  const isSubmittingRef = React.useRef(false);
  const [contextFilterResult, setContextFilterResult] = React.useState<{
    filtered: ProjectContext | null;
    excludedFields: string[];
    oversized: boolean;
  } | null>(null);

  // DSF2 store: progetto attualmente aperto
  const doc = useDoc();
  const projectFile: Dsf2File | null = doc?.file ?? null;

  // Initialize services
  const config = React.useMemo(() => createAIConfig(), []);
  const credentialProvider = React.useMemo(() => new MemoryCredentialProvider(), []);
  const openRouterClient = React.useMemo(() => new OpenRouterClient(config), [config]);
  const completionService = React.useMemo(() => new CompletionService(openRouterClient), [openRouterClient]);
  const modelsService = React.useMemo(() => new ModelSelectionService(new ModelsService(openRouterClient)), [openRouterClient]);
  const connectionService = React.useMemo(() => new ConnectionService(openRouterClient, credentialProvider), [openRouterClient, credentialProvider]);
  const briefParser = React.useMemo(() => new BriefParser(completionService, modelsService), [completionService, modelsService]);
  const phaseSelectionManager = React.useMemo(() => new PhaseSelectionManager(), []);
  const pipelineManager = React.useMemo(() => new PipelineManager({}, (stepId) => {
    const cp = phaseSelectionManager.getCheckpoint();
    return cp && cp.status === "approved" && stepId === "phase-selection";
  }), []);

  const [extractedData, setExtractedData] = React.useState<any>(null);
  const [pipelineState, setPipelineState] = React.useState<any>(pipelineManager.getState());
  const [checkpoint, setCheckpoint] = React.useState<any>(phaseSelectionManager.getCheckpoint());
  const [archives, setArchives] = React.useState<ArchiveData[]>([]);

  React.useEffect(() => {
    const unsub = pipelineManager.subscribe(setPipelineState);
    const unsub2 = phaseSelectionManager.subscribe(setCheckpoint);
    return () => { unsub(); unsub2(); };
  }, []);

  // Carica gli archivi condivisi pubblici (indipendente dallo sblocco del Vault)
  React.useEffect(() => {
    let mounted = true;
    archiveService.getCatalogStatus().then((status) => {
      if (!mounted) return;
      const loaded: ArchiveData[] = [];
      for (const [, result] of Object.entries(status.archives)) {
        if (result.status === "available" && result.data) {
          loaded.push(result.data);
        }
      }
      setArchives(loaded);
    });
    return () => { mounted = false; };
  }, []);

  // Costruisci il contesto PSC ogni volta che cambia il progetto aperto o gli archivi
  const pscContext = React.useMemo(() => {
    if (!projectFile) return null;
    const result = buildProjectContext(projectFile, getDoc, archives);
    return result;
  }, [projectFile, archives]);

  // Applica il filtro di privacy al contesto PSC
  const filteredContext = React.useMemo(() => {
    if (!pscContext?.context) return null;
    const result = filterProjectContext(pscContext.context, {
      allowedFields: [
        "projectName", "subject", "workType", "workDescription",
        "durationDays", "startDate", "endDate", "worksAmount",
        "siteCity", "siteProvince", "siteCap",
        "catalogArchives", "dsf2Sections",
      ],
    });
    return result;
  }, [pscContext]);

  React.useEffect(() => {
    if (filteredContext) {
      setContextFilterResult({
        filtered: filteredContext.context,
        excludedFields: filteredContext.excludedFields,
        oversized: filteredContext.oversized,
      });
    } else {
      setContextFilterResult(null);
    }
  }, [filteredContext]);

  const handleAnalyze = async (description: string) => {
    setAnalyzing(true);
    setError(null);

    // Costruisci il contesto PSC dai dati del progetto aperto
    let pscPreview: ProjectContext | null = null;
    let excludedFields: string[] = [];
    let oversized = false;

    if (pscContext?.context) {
      const result = filterProjectContext(pscContext.context, {
        allowedFields: [
          "projectName", "subject", "workType", "workDescription",
          "durationDays", "startDate", "endDate", "worksAmount",
          "siteCity", "siteProvince", "siteCap",
          "catalogArchives", "dsf2Sections",
        ],
      });
      pscPreview = result.context;
      excludedFields = result.excludedFields;
      oversized = result.oversized;
    }

    // Se il contesto è oversized, non aprire il dialog di consenso:
    // il payload non può essere trasmesso.
    if (oversized) {
      setAnalyzing(false);
      setError(
        "Il contesto del progetto supera il limite massimo di dimensione. " +
        "Non è possibile procedere alla trasmissione."
      );
      return;
    }

    // Costruisci il payload da inviare usando solo i dati filtrati
    const contextPayload: Record<string, unknown> = {
      intervention: description,
      timestamp: new Date().toISOString(),
    };

    if (pscPreview) {
      contextPayload.project = {
        projectName: pscPreview.projectName,
        subject: pscPreview.subject,
        workType: pscPreview.workType,
        workDescription: pscPreview.workDescription,
        durationDays: pscPreview.durationDays,
        worksAmount: pscPreview.worksAmount,
        siteCity: pscPreview.siteCity,
        siteProvince: pscPreview.siteProvince,
        siteCap: pscPreview.siteCap,
      };
      contextPayload.archives = pscPreview.catalogArchives;
      contextPayload.dsf2Sections = pscPreview.dsf2Sections;
      contextPayload.excludedFields = excludedFields;
    }

    const contextToSend = JSON.stringify(contextPayload, null, 2);

    // Verifica finale: il payload serializzato non deve superare il limite
    const payloadSize = new TextEncoder().encode(contextToSend).byteLength;
    const maxSize = 12000; // DEFAULT_CONTEXT_FILTER_OPTIONS.maxContextSize
    if (payloadSize > maxSize) {
      setAnalyzing(false);
      setError(
        `Il payload da trasmettere supera il limite massimo (${payloadSize} byte > ${maxSize} byte). ` +
        "Non è possibile procedere alla trasmissione."
      );
      return;
    }

    setContextToSend(contextToSend);
    setContextFilterResult({
      filtered: pscPreview ?? null,
      excludedFields,
      oversized: false,
    });
    setPrivacyDialogOpen(true);
  };

  const handlePrivacyConfirm = async (snapshot: ConsentSnapshot) => {
    if (isSubmittingRef.current) {
      return;
    }
    // Verifica a livello di route: il modello autorizzato deve corrispondere
    // al modello effettivamente selezionato al momento dell'invio.
    const selectedModelId = modelsService.getSelectedModelId();
    if (!selectedModelId || selectedModelId !== snapshot.modelId) {
      setError("Il modello selezionato è cambiato dopo il consenso. Rivedi e riconferma prima di inviare.");
      setPrivacyDialogOpen(false);
      return;
    }
    if (snapshot.operation !== "Interpretazione dell'intervento") {
      setError("L'operazione autorizzata non corrisponde all'operazione richiesta.");
      setPrivacyDialogOpen(false);
      return;
    }
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setPrivacyDialogOpen(false);
    setAnalyzing(true);

    try {
      const result = await briefParser.parseBrief(snapshot.payload);
      setExtractedData(result.brief);
      pipelineManager.start();
      pipelineManager.startStep("brief");
      pipelineManager.completeStep("brief", result.brief);
      setActiveTab("analysis");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore sconosciuto");
      toast.error("Analisi fallita", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      setAnalyzing(false);
    }
  };

  const handleConfirmPhases = () => {
    const cp = phaseSelectionManager.getCheckpoint();
    if (cp && phaseSelectionManager.canApprove()) {
      phaseSelectionManager.approve();
      pipelineManager.passCheckpoint("phase-selection");
      pipelineManager.startStep("risk-generation");
      setActiveTab("risks");
      toast.success("Fasi approvate. Puoi procedere alla generazione dei rischi.");
    } else if (cp && cp.status === "open" && !phaseSelectionManager.canApprove()) {
      toast.error("Seleziona almeno una fase e una lavorazione per fase prima di approvare.");
    }
  };

  const handleRejectPhases = () => {
    const cp = phaseSelectionManager.getCheckpoint();
    if (cp) phaseSelectionManager.reject();
  };

  const handleCreateCheckpoint = () => {
    if (!extractedData) return;
    const phases: any[] = extractedData.declaredWorks?.map((w: string, i: number) => ({
      id: `phase-${i}`,
      name: w,
      description: "",
      source: "ai" as const,
      justification: "Proposta dall'AI sulla base della descrizione dell'intervento",
      workOperations: [],
      selected: false,
    })) || [];

    phaseSelectionManager.createCheckpoint(extractedData.description || "", phases);
    setActiveTab("phases");
  };

  return (
    <main className="min-h-screen bg-background">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-2 font-semibold tracking-tight">
            <HardHat className="h-5 w-5 text-primary" /> OpenPSC Studio
          </div>
          <nav className="flex items-center gap-4">
            <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
              Home
            </Link>
            <Link to="/archivio" className="text-sm text-muted-foreground hover:text-foreground">
              Archivio
            </Link>
            <Link to="/impostazioni/migrazione" className="text-sm text-muted-foreground hover:text-foreground">
              Migrazione
            </Link>
            <Link to="/impostazioni/vault" className="text-sm text-muted-foreground hover:text-foreground">
              Sicurezza
            </Link>
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">
              Assistente AI · Redazione PSC
            </p>
            <h1 className="mt-1 text-2xl font-semibold">Assistente AI per il PSC</h1>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={credentialProvider.getState().hasKey ? "secondary" : "outline"}>
              {credentialProvider.getState().hasKey ? "Chiave configurata" : "Chiave mancante"}
            </Badge>
          </div>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Errore</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Avviso se il contesto supera il limite di dimensione */}
        {contextFilterResult?.oversized && (
          <Alert variant="destructive">
            <AlertTitle>Contesto troppo grande</AlertTitle>
            <AlertDescription>
              Il contesto PSC supera il limite massimo consentito ({contextFilterResult.finalSize /
                1000}kB circa). Alcuni campi sono stati esclusi. Riduci il contenuto o contatta
                l'amministratore.
            </AlertDescription>
          </Alert>
        )}

        {/* Avviso se ci sono estrazioni non supportate */}
        {pscContext?.unsupportedExtractions.length && (
          <Alert variant="warning">
            <AlertTitle>Dati non disponibili</AlertTitle>
            <AlertDescription>
              {pscContext.unsupportedExtractions.join(". ")}
            </AlertDescription>
          </Alert>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="brief" className="text-sm">
              <HardHat className="mr-2 h-3 w-3" />Intervento
            </TabsTrigger>
            <TabsTrigger value="analysis" className="text-sm">
              Analisi
            </TabsTrigger>
            <TabsTrigger value="phases" className="text-sm">
              Fasi
            </TabsTrigger>
            <TabsTrigger value="risks" className="text-sm">
              Rischi
            </TabsTrigger>
          </TabsList>

          <TabsContent value="brief" className="mt-6">
            <BriefInput
              description={extractedData?.description || ""}
              setDescription={(v) => setExtractedData({ ...extractedData, description: v } as any)}
              onAnalyze={handleAnalyze}
              analyzing={analyzing}
              error={error}
              extractedData={extractedData}
              onDataEdit={(field, value) => {
                setExtractedData({ ...extractedData, [field]: value } as any);
              }}
            />
            {extractedData && (
              <div className="mt-6">
                <Button onClick={handleCreateCheckpoint} disabled={analyzing}>
                  Procedi alla selezione fasi
                </Button>
              </div>
            )}
          </TabsContent>

          <TabsContent value="analysis" className="mt-6">
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Riepilogo analisi</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex items-start gap-2 text-sm">
                      <span className="font-medium text-muted-foreground">Tipologia:</span>
                      <span>{extractedData?.interventionType ?? "—"}</span>
                    </div>
                    <div className="flex items-start gap-2 text-sm">
                      <span className="font-medium text-muted-foreground">Durata:</span>
                      <span>{extractedData?.durationDays ?? "—"} giorni</span>
                    </div>
                    <div className="flex items-start gap-2 text-sm">
                      <span className="font-medium text-muted-foreground">Imprese:</span>
                      <span>{extractedData?.companiesCount ?? "—"}</span>
                    </div>
                    <div className="flex items-start gap-2 text-sm">
                      <span className="font-medium text-muted-foreground">Importo:</span>
                      <span>{extractedData?.worksAmount ?? "—"} €</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Informazioni mancanti</CardTitle>
                </CardHeader>
                <CardContent>
                  {extractedData?.missingInfo?.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nessuna informazione mancante rilevata.</p>
                  ) : (
                    <ul className="text-sm space-y-2 list-disc list-inside text-muted-foreground">
                      {extractedData.missingInfo.map((item: any, i: number) => (
                        <li key={i}>
                          <strong>{item.label}:</strong> {item.description}
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
              <div className="flex justify-end">
                <Button
                  onClick={handleCreateCheckpoint}
                  disabled={!extractedData || analyzing}
                >
                  Vai alla selezione fasi
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="phases" className="mt-6">
            <PhaseSelectionCheckpoint
              phases={checkpoint?.phases || []}
              onTogglePhase={(id) => phaseSelectionManager.togglePhase(id)}
              onToggleWorkOperation={(pid, wid) => phaseSelectionManager.toggleWorkOperation(pid, wid)}
              onEditPhaseDescription={(id, desc) => phaseSelectionManager.editPhaseDescription(id, desc)}
              onEditWorkOperationDescription={(pid, wid, desc) => phaseSelectionManager.editWorkOperationDescription(pid, wid, desc)}
              onAddPhase={(phase) => phaseSelectionManager.addPhase(phase)}
              onAddWorkOperation={(pid, wo) => phaseSelectionManager.addWorkOperation(pid, wo)}
              onRemovePhase={(id) => phaseSelectionManager.removePhase(id)}
              onRemoveWorkOperation={(pid, wid) => phaseSelectionManager.removeWorkOperation(pid, wid)}
              onApprove={handleConfirmPhases}
              onReject={handleRejectPhases}
              onReopen={() => phaseSelectionManager.reopen()}
              status={checkpoint?.status || "open"}
              canApprove={phaseSelectionManager.canApprove()}
              canProceed={phaseSelectionManager.canProceed()}
              analyzing={analyzing}
            />
          </TabsContent>

          <TabsContent value="risks" className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle>Generazione rischi</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Funzionalità in sviluppo. Usa il menu per procedere alla generazione dei rischi.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Privacy Consent Dialog */}
      <PrivacyConsentDialog
        isOpen={privacyDialogOpen}
        onClose={() => setPrivacyDialogOpen(false)}
        onConfirm={handlePrivacyConfirm}
        operation="Interpretazione dell'intervento"
        modelId={modelsService.getSelectedModelId()}
        modelName={credentialProvider.getState().hasKey && modelsService.getSelectedModelId()
          ? modelsService.getSelectedModelId()!
          : "Nessun modello selezionato"}
        contextToSend={contextToSend || ""}
        excludedData={[
          "Nominativi di committenti e responsabili",
          "Codici fiscali e Partite IVA",
          "Numeri di telefono e indirizzi e-mail",
          "Indirizzi privati e indirizzi di cantiere",
          "Firme e documenti personali",
          ...(contextFilterResult?.excludedFields ?? []),
        ]}
        onContextChange={(context) => setContextToSend(context)}
        analyzing={analyzing || isSubmitting}
      />
    </main>
  );
}
