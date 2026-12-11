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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  PrivacyConsentDialog,
} from "@/components/ai/PrivacyConsentDialog";

export const Route = createFileRoute("/ai-assistant")({
  head: () => ({
    meta: [
      { title: "Assistente AI — OpenPSC Studio" },
      { name: "description", content: "Assistente AI per la redazione guidata del PSC." },
    ],
  }),
  component: AIAssistantPage,
});

function AIAssistantPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = React.useState("brief");
  const [analyzing, setAnalyzing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [privacyDialogOpen, setPrivacyDialogOpen] = React.useState(false);
  const [contextToSend, setContextToSend] = React.useState("");
  const [privacyConsented, setPrivacyConsented] = React.useState(false);

  // Initialize services
  const config = React.useMemo(() => createAIConfig(), []);
  const credentialProvider = React.useMemo(() => new MemoryCredentialProvider(), []);
  const openRouterClient = React.useMemo(() => new OpenRouterClient(config), [config]);
  const completionService = React.useMemo(() => new CompletionService(openRouterClient), [openRouterClient]);
  const modelsService = React.useMemo(() => new ModelSelectionService(new ModelsService(openRouterClient)), [openRouterClient]);
  const connectionService = React.useMemo(() => new ConnectionService(openRouterClient, credentialProvider), [openRouterClient, credentialProvider]);
  const briefParser = React.useMemo(() => new BriefParser(completionService, modelsService), [completionService, modelsService]);
  const pipelineManager = React.useMemo(() => new PipelineManager(), []);
  const phaseSelectionManager = React.useMemo(() => new PhaseSelectionManager(), []);

  const [extractedData, setExtractedData] = React.useState<any>(null);
  const [pipelineState, setPipelineState] = React.useState<any>(pipelineManager.getState());
  const [checkpoint, setCheckpoint] = React.useState<any>(phaseSelectionManager.getCheckpoint());

  React.useEffect(() => {
    const unsub = pipelineManager.subscribe(setPipelineState);
    const unsub2 = phaseSelectionManager.subscribe(setCheckpoint);
    return () => { unsub(); unsub2(); };
  }, []);

  const handleAnalyze = async (description: string) => {
    setAnalyzing(true);
    setError(null);

    // Build context to send
    const contextToSend = JSON.stringify({
      intervention: description,
      timestamp: new Date().toISOString(),
    }, null, 2);

    setContextToSend(contextToSend);
    setPrivacyDialogOpen(true);
  };

  const handlePrivacyConfirm = async (contextToSend: string) => {
    setPrivacyConsented(true);
    setPrivacyDialogOpen(false);
    setAnalyzing(true);

    try {
      const result = await briefParser.parseBrief(contextToSend);
      setExtractedData(result.brief);
      pipelineManager.start();
      pipelineManager.startStep("brief");
      pipelineManager.completeStep("brief", result.brief);
      setActiveTab("analysis");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Errore sconosciuto");
      toast.error("Analisi fallita", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmPhases = () => {
    const cp = phaseSelectionManager.getCheckpoint();
    if (cp && cp.canProceed()) {
      phaseSelectionManager.approve();
      pipelineManager.completeStep("phase-selection", cp);
      pipelineManager.startStep("risk-generation");
      setActiveTab("risks");
      toast.success("Fasi approvate. Puoi procedere alla generazione dei rischi.");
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
                      {extractedData.missingInfo.map((item, i) => (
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
      <Dialog open={privacyDialogOpen} onOpenChange={setPrivacyDialogOpen} modal>
        <DialogOverlay />
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Consenso trasmissione dati a OpenRouter</DialogTitle>
            <DialogDescription>
              Prima di inviare dati a OpenRouter per l'operazione selezionata, verifica cosa verrà trasmesso.
            </DialogDescription>
          </DialogHeader>
          <DialogContent>
            <div className="space-y-4">
              <div className="bg-muted/50 p-3 rounded-md">
                <p className="text-xs font-semibold text-muted-foreground mb-1">Operazione richiesta</p>
                <p className="text-sm">Interpretazione dell'intervento</p>
              </div>

              <div className="bg-muted/50 p-3 rounded-md">
                <p className="text-xs font-semibold text-muted-foreground mb-1">Modello AI</p>
                <p className="text-sm">{credentialProvider.getState().hasKey ? "Modello selezionato" : "Nessun modello"}</p>
              </div>

              <div className="bg-blue-50 border border-blue-100 rounded-md p-3">
                <p className="text-xs font-semibold text-blue-800 mb-1">
                  Dati che verranno trasmessi
                </p>
                <Textarea
                  value={contextToSend}
                  onChange={(e) => setContextToSend(e.target.value)}
                  className="mt-2 w-full text-sm bg-white/50 border border-blue-200 rounded"
                  rows={6}
                />
              </div>

              <div className="bg-green-50 border border-green-100 rounded-md p-3">
                <p className="text-xs font-semibold text-green-800 mb-1">
                  Dati esclusi dalla trasmissione
                </p>
                <ul className="text-sm text-green-700 space-y-1 list-disc list-inside">
                  <li>Nominativi di committenti e responsabili</li>
                  <li>Codici fiscali e Partite IVA</li>
                  <li>Numeri di telefono e indirizzi e-mail</li>
                  <li>Indirizzi privati e indirizzi di cantiere</li>
                  <li>Firme e documenti personali</li>
                </ul>
              </div>
            </div>
          </DialogContent>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPrivacyDialogOpen(false)}>
              Annulla
            </Button>
            <Button
              variant="primary"
              onClick={handlePrivacyConfirm}
              disabled={!privacyConsented}
            >
              {privacyConsented ? "Conferma e invia" : "Ho letto e confermo l'invio"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

import { Textarea } from "@/components/ui/textarea";
