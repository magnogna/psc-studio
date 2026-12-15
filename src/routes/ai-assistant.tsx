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
  ProposalManager,
} from "@/lib/ai/proposals/proposal-manager";
import {
  PscTransferService,
} from "@/lib/ai/transfer/psc-transfer";
import {
  DSF2_TYPE_CODES,
} from "@/lib/ai/transfer/transfer-types";
import {
  PhaseGenerator,
} from "@/lib/ai/generators/phase-generator";
import {
  RiskGenerator,
} from "@/lib/ai/generators/risk-generator";
import {
  MeasureGenerator,
} from "@/lib/ai/generators/measure-generator";
import type { Proposal } from "@/lib/ai/proposals/proposal-types";
import type { TransferResult, TransferStatus, TransferableProposal } from "@/lib/ai/transfer/transfer-types";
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

  // Gestore proposte AI: ciclo di vita pending → approved/rejected/modified/superseded
  const proposalManager = React.useMemo(() => new ProposalManager(), []);
  // Servizio trasferimento proposte approvate nel PSC
  const pscTransferService = React.useMemo(() => new PscTransferService(), []);
  // Generatori di contenuti AI (eseguiti dopo approvazione checkpoint)
  const phaseGenerator = React.useMemo(() => new PhaseGenerator(completionService, modelsService), [completionService, modelsService]);
  const riskGenerator = React.useMemo(() => new RiskGenerator(completionService, modelsService), [completionService, modelsService]);
  const measureGenerator = React.useMemo(() => new MeasureGenerator(completionService, modelsService), [completionService, modelsService]);

  const [extractedData, setExtractedData] = React.useState<any>(null);
  const [pipelineState, setPipelineState] = React.useState<any>(pipelineManager.getState());
  const [checkpoint, setCheckpoint] = React.useState<any>(phaseSelectionManager.getCheckpoint());
  const [archives, setArchives] = React.useState<ArchiveData[]>([]);
  // Proposte AI generate e gestite da ProposalManager
  const [proposals, setProposals] = React.useState<Proposal[]>([]);
  // Risultati di trasferimento nel PSC
  const [transferResults, setTransferResults] = React.useState<TransferResult[]>([]);
  // Stato di generazione in corso
  const [generating, setGenerating] = React.useState<{ step: string; active: boolean } | null>(null);

  React.useEffect(() => {
    const unsub = pipelineManager.subscribe(setPipelineState);
    const unsub2 = phaseSelectionManager.subscribe(setCheckpoint);
    const unsub3 = proposalManager.subscribe(setProposals);
    const unsub4 = pscTransferService.subscribe((results) => setTransferResults(Array.from(results.values())));
    return () => { unsub(); unsub2(); unsub3(); unsub4(); };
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

  // --- Generazione proposte AI dopo approvazione checkpoint ---

  const handleGeneratePhases = async () => {
    const modelId = modelsService.getSelectedModelId();
    if (!modelId) {
      setError("Nessun modello AI selezionato. Seleziona un modello prima di generare le fasi.");
      return;
    }
    setGenerating({ step: "phase-generation", active: true });
    setError(null);
    try {
      const result = await phaseGenerator.generate({
        stepId: "phase-generation",
        context: {
          brief: extractedData,
          archives: archives.map((a) => ({
            archiveName: a.name,
            recordCount: a.recordCount ?? 0,
          })),
        },
        modelId,
        checkpointApproved: phaseSelectionManager.canProceed(),
      });
      // Crea proposte nella ProposalManager per ogni fase generata
      // Cerca una cartella (IsCartella) in CollectionLavorazioni da usare come genitore
      let phaseParentId: string | undefined;
      let phaseParentTp: string | undefined;
      const lavSection = sectionByTag("CollectionLavorazioni");
      if (lavSection) {
        const lavRoot = getDoc(lavSection.id);
        if (lavRoot) {
          const folder = Array.from(lavRoot.querySelectorAll('ItemLavorazione[IsCartella="true"]'))[0];
          if (folder) {
            phaseParentId = folder.getAttribute("IdND");
            phaseParentTp = folder.getAttribute("Tp");
          } else {
            const root = Array.from(lavRoot.querySelectorAll('ItemLavorazione[IsRoot="true"]'))[0];
            if (root) {
              phaseParentId = root.getAttribute("IdND");
              phaseParentTp = root.getAttribute("Tp");
            }
          }
        }
      }
      for (const phase of result.content as any[]) {
        proposalManager.createProposal("phase", phase, {
          source: phase.source === "catalog" ? "catalog" : "ai",
          catalogId: phase.catalogId,
          justification: phase.justification,
          sources: phase.sources,
          // Dati di relazione DSF2 per il trasferimento strutturale
          parentId: phaseParentId,
          parentTp: phaseParentTp,
        } as any);
      }
      toast.success(`Fasi generate: ${(result.content as any[]).length}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore nella generazione delle fasi");
      toast.error("Generazione fasi fallita", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setGenerating(null);
    }
  };

  const handleGenerateRisks = async () => {
    const modelId = modelsService.getSelectedModelId();
    if (!modelId) {
      setError("Nessun modello AI selezionato.");
      return;
    }
    const cp = phaseSelectionManager.getCheckpoint();
    if (!cp || cp.status !== "approved") {
      setError("Il checkpoint di selezione fasi deve essere approvato prima di generare i rischi.");
      return;
    }
    setGenerating({ step: "risk-generation", active: true });
    setError(null);
    try {
      const phases = (checkpoint?.phases || []).filter((p: any) => p.selected);
      const result = await riskGenerator.generate({
        stepId: "risk-generation",
        context: {
          brief: extractedData,
          phases,
        },
        modelId,
        checkpointApproved: true,
      });
      for (const risk of result.content as any[]) {
        // Collega il rischio a una fase selezionata come genitore DSF2
        const selectedPhases = (checkpoint?.phases || []).filter((p: any) => p.selected);
        const riskParentId = selectedPhases[0]?.id;
        const riskParentTp = selectedPhases[0]?.id ? DSF2_TYPE_CODES.phase : undefined;
        proposalManager.createProposal("risk", risk, {
          source: risk.catalogMatch ? "catalog" : "ai",
          catalogId: risk.catalogId,
          justification: risk.justification,
          sources: risk.sources,
          // Dati di relazione DSF2 per il trasferimento strutturale
          parentId: riskParentId,
          parentTp: riskParentTp,
        } as any);
      }
      pipelineManager.startStep("risk-generation");
      pipelineManager.completeStep("risk-generation", result.content);
      setActiveTab("risks");
      toast.success(`Rischi generati: ${(result.content as any[]).length}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore nella generazione dei rischi");
      toast.error("Generazione rischi fallita", { description: e instanceof Error ? e.message : String(e) });
      pipelineManager.failStep("risk-generation", e instanceof Error ? e.message : String(e));
    } finally {
      setGenerating(null);
    }
  };

  const handleGenerateMeasures = async () => {
    const modelId = modelsService.getSelectedModelId();
    if (!modelId) {
      setError("Nessun modello AI selezionato.");
      return;
    }
    const riskProposals = proposalManager.getProposals({ type: "risk", status: "approved" });
    if (riskProposals.length === 0) {
      setError("Nessun rischio approvato disponibile per generare misure preventive.");
      return;
    }
    setGenerating({ step: "measure-generation", active: true });
    setError(null);
    try {
      const result = await measureGenerator.generate({
        stepId: "measure-generation",
        context: {
          risks: riskProposals.map((p) => p.data),
        },
        modelId,
        checkpointApproved: true,
      });
      for (const measure of result.content as any[]) {
        proposalManager.createProposal("measure", measure, {
          source: measure.catalogMatch ? "catalog" : "ai",
          catalogId: measure.catalogId,
          justification: measure.justification,
          sources: measure.sources,
        });
      }
      pipelineManager.startStep("measure-generation");
      pipelineManager.completeStep("measure-generation", result.content);
      toast.success(`Misure generate: ${(result.content as any[]).length}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore nella generazione delle misure");
      toast.error("Generazione misure fallita", { description: e instanceof Error ? e.message : String(e) });
      pipelineManager.failStep("measure-generation", e instanceof Error ? e.message : String(e));
    } finally {
      setGenerating(null);
    }
  };

  // --- Gestione proposte (approva, rifiuta, modifica, trasferisci) ---

  const handleApproveProposal = (id: string) => {
    try {
      proposalManager.approveProposal(id);
      toast.success("Proposta approvata.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore nell'approvazione della proposta");
      toast.error("Approvazione fallita", { description: e instanceof Error ? e.message : String(e) });
    }
  };

  const handleRejectProposal = (id: string, notes?: string) => {
    try {
      proposalManager.rejectProposal(id, undefined, notes);
      toast.success("Proposta rifiutata.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore nel rifiuto della proposta");
      toast.error("Rifiuto fallito", { description: e instanceof Error ? e.message : String(e) });
    }
  };

  const handleModifyProposal = (id: string, modifiedData: unknown) => {
    try {
      proposalManager.modifyProposal(id, modifiedData);
      toast.success("Proposta modificata. Nuova approvazione richiesta.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore nella modifica della proposta");
      toast.error("Modifica fallita", { description: e instanceof Error ? e.message : String(e) });
    }
  };

  const handleApproveModifiedProposal = (id: string) => {
    try {
      proposalManager.approveModifiedProposal(id);
      toast.success("Proposta modificata approvata.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore nell'approvazione della modifica");
      toast.error("Approvazione modifica fallita", { description: e instanceof Error ? e.message : String(e) });
    }
  };

  const handleTransferProposal = (id: string) => {
    const proposal = proposalManager.getProposal(id);
    if (!proposal) {
      setError("Proposta non trovata.");
      return;
    }
    if (proposal.status !== "approved") {
      setError("Solo le proposte approvate possono essere trasferite nel PSC.");
      return;
    }
    // Costruisce una TransferableProposal con i dati di relazione DSF2
    // memorizzati in proposal.data durante la creazione della proposta
    const data = proposal.data as Record<string, unknown>;
    const transferable: TransferableProposal = {
      id: proposal.id,
      type: proposal.type as TransferableProposalType,
      status: "approved",
      data,
      parentId: (data.parentId as string) | undefined,
      parentTp: (data.parentTp as string) | undefined,
      sources: proposal.sources,
    };
    const result = pscTransferService.transferProposal(transferable as unknown as Proposal);
    if (result.status === "transferred") {
      toast.success(`Proposta trasferita nel PSC (${result.targetSection}).`);
    } else if (result.status === "conflict") {
      setError(`Trasferimento bloccato: ${result.error}`);
      toast.warning("Conflitto rilevato", { description: result.error });
    } else if (result.status === "failed") {
      setError(result.error ?? "Errore nel trasferimento della proposta");
      toast.error("Trasferimento fallito", { description: result.error ?? "Errore sconosciuto" });
    } else {
      setError(result.error ?? "Trasferimento non autorizzato.");
      toast.error("Trasferimento non riuscito", { description: result.error ?? "Errore sconosciuto" });
    }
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
            <div className="space-y-4">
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
                analyzing={analyzing || generating?.step === "phase-generation"}
              />
              {checkpoint && checkpoint.status === "open" && (
                <Card>
                  <CardHeader>
                    <CardTitle>Generazione fasi con AI</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4">
                    <p className="text-sm text-muted-foreground mb-3">
                      Genera proposte di fase lavorativa utilizzando l'AI e gli archivi condivisi.
                      Le proposte create devono essere esaminate e approvate prima del trasferimento nel PSC.
                    </p>
                    <Button
                      onClick={handleGeneratePhases}
                      disabled={generating?.step === "phase-generation" || !extractedData}
                    >
                      {generating?.step === "phase-generation" ? "Generazione in corso..." : "Genera fasi con AI"}
                    </Button>
                  </CardContent>
                </Card>
              )}
              {/* Proposte di fase in attesa di revisione */}
              <ProposalReview
                proposals={proposals.filter((p) => p.type === "phase")}
                onApprove={handleApproveProposal}
                onReject={(id) => handleRejectProposal(id)}
                onModify={(id, data) => handleModifyProposal(id, data)}
                onApproveModified={handleApproveModifiedProposal}
                onRequestRevision={() => {}}
                analyzing={analyzing || generating?.step === "phase-generation"}
              />
            </div>
          </TabsContent>

          <TabsContent value="risks" className="mt-6">
            <div className="space-y-4">
              {checkpoint && checkpoint.status === "approved" ? (
                <>
                  <Card>
                    <CardHeader>
                      <CardTitle>Generazione rischi</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4">
                      <p className="text-sm text-muted-foreground mb-3">
                        Genera proposte di rischio basate sulle fasi e lavorazioni approvate.
                        Richiede il checkpoint di selezione fasi superato.
                      </p>
                      <Button
                        onClick={handleGenerateRisks}
                        disabled={generating?.step === "risk-generation"}
                      >
                        {generating?.step === "risk-generation" ? "Generazione in corso..." : "Genera rischi con AI"}
                      </Button>
                    </CardContent>
                  </Card>
                  <Button
                    onClick={handleGenerateMeasures}
                    disabled={generating?.step === "measure-generation"}
                    className="mt-2"
                  >
                    {generating?.step === "measure-generation" ? "Generazione in corso..." : "Genera misure preventive con AI"}
                  </Button>
                  {/* Proposte di rischio e misure in attesa di revisione */}
                  <ProposalReview
                    proposals={proposals.filter((p) => p.type === "risk" || p.type === "measure")}
                    onApprove={handleApproveProposal}
                    onReject={(id) => handleRejectProposal(id)}
                    onModify={(id, data) => handleModifyProposal(id, data)}
                    onApproveModified={handleApproveModifiedProposal}
                    onRequestRevision={() => {}}
                    analyzing={analyzing || generating?.step?.includes("generation")}
                  />
                </>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle>Generazione rischi</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4">
                    <p className="text-sm text-muted-foreground">
                      Il checkpoint di selezione fasi e lavorazioni deve essere approvato prima di generare i rischi.
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Trasferimento proposte approvate nel PSC */}
      <div className="mx-auto max-w-5xl px-5 py-8">
        <h2 className="text-lg font-semibold mb-4">Trasferimento proposte nel PSC</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Solo le proposte esplicitamente approvate possono essere trasferite nella struttura dati del PSC.
          I dati esistenti del progetto sono preservati; i duplicati sono rilevati e bloccati.
        </p>
        {transferResults.length === 0 && proposals.some((p) => p.status === "approved") ? (
          <div className="space-y-3">
            {proposals
              .filter((p) => p.status === "approved")
              .map((p) => {
                const alreadyTransferred = transferResults.some(
                  (t) => t.proposalId === p.id && t.status === "transferred"
                );
                return (
                  <Card key={p.id} className="border-[1px] p-4">
                    <CardHeader className="flex items-center justify-between p-3">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{p.type}</span>
                        <Badge variant="secondary" size="xs">Approvato</Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="p-3">
                      <div className="text-sm mb-2">
                        {typeof p.data === "string" ? (
                          <p className="whitespace-pre-wrap">{p.data}</p>
                        ) : (
                          <pre className="text-xs overflow-x-auto whitespace-pre-wrap bg-muted/50 p-2 rounded">
                            {JSON.stringify(p.data, null, 2)}
                          </pre>
                        )}
                      </div>
                      <Button
                        onClick={() => handleTransferProposal(p.id)}
                        disabled={alreadyTransferred}
                      >
                        {alreadyTransferred ? "Già trasferito" : "Trasferisci nel PSC"}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
          </div>
        ) : transferResults.length > 0 ? (
          <div className="space-y-2">
            {transferResults
              .filter((t) => t.status === "transferred")
              .map((t) => (
                <div key={t.transferId} className="flex items-center gap-2 text-sm p-2 bg-green-50 rounded border border-green-100">
                  <span>✓</span>
                  <span>{t.proposalType} trasferito in {t.targetSection}</span>
                </div>
              ))}
            {transferResults
              .filter((t) => t.status === "conflict")
              .map((t) => (
                <div key={t.transferId} className="flex items-center gap-2 text-sm p-2 bg-orange-50 rounded border border-orange-100">
                  <span>⚠</span>
                  <span>{t.proposalType}: {t.error}</span>
                </div>
              ))}
            {transferResults
              .filter((t) => t.status === "failed")
              .map((t) => (
                <div key={t.transferId} className="flex items-center gap-2 text-sm p-2 bg-red-50 rounded border border-red-100">
                  <span>✗</span>
                  <span>{t.proposalType}: {t.error}</span>
                </div>
              ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nessuna proposta approvata disponibile per il trasferimento.
          </p>
        )}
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
