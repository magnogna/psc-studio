"use client";

import React from "react";

/**
 * Pagina di migrazione sicura verso il Vault cifrato (FASE 4D.4).
 *
 * Interfaccia utente in italiano per la migrazione dei dati esistenti
 * da IndexedDB in chiaro al Vault cifrato.
 *
 * Flusso:
 * 1. Verifica inizializzazione e sblocco Vault
 * 2. Inventario delle fonti dati
 * 3. Creazione snapshot cifrato
 * 4. Consenso esplicito utente
 * 5. Migrazione record-by-record con progresso
 * 6. Verifica integrità
 * 7. Rollback (opzionale, prima della finalizzazione)
 * 8. Finalizzazione (con consenso separato)
 *
 * I dati originali NON vengono mai eliminati automaticamente.
 */

import { useCallback, useEffect, useState, useRef } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Plus,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Save,
  Lock,
  Unlock,
  Database,
  Copy,
  CheckCircle,
  XCircle,
  Clock,
  ArrowRight,
  Trash2,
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Toaster as SonnerToast } from "@/components/ui/sonner";
import { toast } from "sonner";

import {
  vaultMigration,
  type MigrationStatus,
  type MigrationPlan,
  type InventoryRecord,
  type DataClassification,
} from "@/lib/vault/vault-migration";
import {
  vaultService,
  VaultService,
} from "@/lib/vault/vault-service";
import { vaultInitialization } from "@/lib/vault/vault-initialization";
import {
  VaultError,
  VaultErrorCode,
} from "@/lib/vault/errors";
import {
  MigrationError,
  MigrationErrorCode,
  getMigrationErrorMessage,
} from "@/lib/vault/vault-migration-errors";

export const Route = createFileRoute("/impostazioni/migrazione")({
  head: () => ({
    meta: [
      { title: "Migrazione Vault — Cantiere PSC" },
      {
        name: "description",
        content: "Migra i dati esistenti dal browser nel Vault cifrato.",
      },
    ],
  }),
  component: MigrationPage,
});

function statusBadge(status: MigrationStatus["status"]): {
  label: string;
  variant: "default" | "secondary" | "destructive" | "outline";
  icon: React.ElementType;
} {
  const icons = {
    CheckCircle,
    XCircle,
    Clock,
    AlertTriangle,
    Save,
    Database,
    RefreshCw,
  };

  switch (status) {
    case "not-started":
      return {
        label: "Non avviata",
        variant: "outline",
        icon: Clock,
      };
    case "inventory-complete":
      return {
        label: "Inventario completato",
        variant: "secondary",
        icon: Database,
      };
    case "snapshot-created":
      return {
        label: "Snapshot creato",
        variant: "secondary",
        icon: Save,
      };
    case "awaiting-confirmation":
      return {
        label: "In attesa di conferma",
        variant: "outline",
        icon: ShieldCheck,
      };
    case "migrating":
      return {
        label: "Migrazione in corso",
        variant: "default",
        icon: Clock,
      };
    case "paused":
      return {
        label: "In pausa",
        variant: "outline",
        icon: Clock,
      };
    case "verification-pending":
      return {
        label: "Verifica in corso",
        variant: "default",
        icon: RefreshCw,
      };
    case "verification-failed":
      return {
        label: "Verifica fallita",
        variant: "destructive",
        icon: XCircle,
      };
    case "verified":
      return {
        label: "Verificato",
        variant: "default",
        icon: CheckCircle,
      };
    case "awaiting-finalization":
      return {
        label: "In attesa di finalizzazione",
        variant: "secondary",
        icon: Save,
      };
    case "finalized":
      return {
        label: "Finalizzata",
        variant: "default",
        icon: CheckCircle,
      };
    case "rollback-in-progress":
      return {
        label: "Rollback in corso",
        variant: "destructive",
        icon: Trash2,
      };
    case "rolled-back":
      return {
        label: "Rollback completato",
        variant: "destructive",
        icon: XCircle,
      };
    case "failed":
      return {
        label: "Fallita",
        variant: "destructive",
        icon: XCircle,
      };
    default:
      return {
        label: "Sconosciuto",
        variant: "outline",
        icon: AlertTriangle,
      };
  }
}

function classificationLabel(c: DataClassification): string {
  const labels: Record<DataClassification, string> = {
    "private-project-data": "Dati progetto privati",
    "personal-professional-info": "Informazioni personali e professionali",
    "document-revision": "Revisione documento",
    "attachment-binary": "Allegato binario",
    "user-custom-archive": "Archivio personale utente",
    "imported-catalog-copy": "Copia catalogo importato",
    "openrouter-credentials": "Credenziali OpenRouter",
    "public-archive-cache": "Cache archivi pubblici",
    "temporary-cache": "Cache temporanea",
    unknown: "Sconosciuto",
  };
  return labels[c] ?? c;
}

function classificationReason(r: InventoryRecord): string {
  return r.reason;
}

function MigrationPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<MigrationStatus | null>(null);
  const [plan, setPlan] = useState<MigrationPlan | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConsentDialog, setShowConsentDialog] = useState(false);
  const [showRollbackDialog, setShowRollbackDialog] = useState(false);
  const [showFinalizeDialog, setShowFinalizeDialog] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);

  // Ricarica lo stato dalla barra di inizializzazione e dal servizio di migrazione
  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const s = vaultMigration.getStatus();
      setStatus(s);

      // Se c'è un piano, ricaricalo; altrimenti prova a fare inventario se il vault è pronto
      const p = vaultMigration.getPlan();
      if (p) {
        setPlan(p);
      } else if (vaultInitialization.isInitialized() && vaultService.isVaultUnlocked()) {
        // Solo se il vault è già sbloccato, prova l'inventario
        try {
          const newPlan = await vaultMigration.inventory();
          setPlan(newPlan);
        } catch {
          // Ignora: l'utente dovrà avviare l'inventario manualmente
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Errore durante il caricamento dello stato.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // ========================================================================
  // VERIFICA BARRIERE
  // ========================================================================

  const vaultInitialized = vaultInitialization.isInitialized();
  const vaultUnlocked = vaultService.isVaultUnlocked();

  const canAccessMigration =
    vaultInitialized && vaultUnlocked;

  if (!vaultInitialized) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-12 text-center">
        <Card>
          <CardHeader>
            <CardTitle>
              <Lock className="mr-2 h-5 w-5" />Vault non inizializzato
            </CardTitle>
            <CardDescription>
              Il Vault non è ancora stato inizializzato all'avvio dell'applicazione.
              La migrazione non può iniziare finché l'inizializzazione non è completata.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Ricarica l'applicazione o completa il recupero all'avvio prima di accedere alla migrazione.
            </p>
          </CardContent>
          <CardFooter>
            <Button variant="outline" onClick={() => navigate({ to: "/" })}>
              Torna alla home
            </Button>
          </CardFooter>
        </Card>
        <SonnerToast />
      </main>
    );
  }

  if (!vaultUnlocked) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-12 text-center">
        <Card>
          <CardHeader>
            <CardTitle>
              <Lock className="mr-2 h-5 w-5" />Vault bloccato
            </CardTitle>
            <CardDescription>
              Il Vault deve essere sbloccato prima di accedere alla migrazione.
              I dati personali non sono accessibili senza la password principale.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Sblocca il Vault dalla schermata di accesso per continuare con la migrazione.
            </p>
          </CardContent>
          <CardFooter>
            <Button variant="outline" onClick={() => navigate({ to: "/" })}>
              Torna alla home
            </Button>
          </CardFooter>
        </Card>
        <SonnerToast />
      </main>
    );
  }

  // ========================================================================
  // AZIONI DI MIGRAZIONE
  // ========================================================================

  const handleInventory = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const p = await vaultMigration.inventory();
      setPlan(p);
      setStatus(vaultMigration.getStatus());
      toast.success("Inventario completato", {
        description: `${p.summary.migratableRecords} fonti pronte per la migrazione.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Errore durante l'inventario.";
      setError(msg);
      toast.error("Inventario fallito", { description: msg });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleCreateSnapshot = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const metadata = await vaultMigration.createSnapshot();
      setStatus(vaultMigration.getStatus());
      toast.success("Snapshot creato", {
        description: `Snapshot di ${metadata.totalKeys} fonti cifrato e verificato.`,
      });
    } catch (err) {
      const msg = getMigrationErrorMsg(err);
      setError(msg);
      toast.error("Snapshot fallito", { description: msg });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleConfirmConsent = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await vaultMigration.confirmUserConsent();
      setStatus(vaultMigration.getStatus());
      setShowConsentDialog(false);
      toast.success("Consenso registrato", {
        description: "La migrazione può ora iniziare.",
      });
    } catch (err) {
      const msg = getMigrationErrorMsg(err);
      setError(msg);
      toast.error("Consenso non registrato", { description: msg });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleMigrate = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await vaultMigration.migrate();
      setStatus(vaultMigration.getStatus());
      if (result.success) {
        toast.success("Migrazione completata", {
          description: `${result.migratedItems} record migrati.`,
        });
      } else {
        toast.error("Migrazione parziale", {
          description: `${result.failedItems} record non migrati.`,
        });
      }
    } catch (err) {
      const msg = getMigrationErrorMsg(err);
      setError(msg);
      toast.error("Migrazione fallita", { description: msg });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handlePause = useCallback(async () => {
    setIsLoading(true);
    try {
      await vaultMigration.pause();
      setStatus(vaultMigration.getStatus());
      toast.info("Migrazione in pausa", {
        description: "Puoi riprendere in qualsiasi momento.",
      });
    } catch (err) {
      const msg = getMigrationErrorMsg(err);
      setError(msg);
      toast.error("Impossibile mettere in pausa", { description: msg });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleResume = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await vaultMigration.resume();
      setStatus(vaultMigration.getStatus());
      toast.success("Migrazione ripresa", {
        description: "Continua dai record già completati.",
      });
    } catch (err) {
      const msg = getMigrationErrorMsg(err);
      setError(msg);
      toast.error("Impossibile riprendere", { description: msg });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleVerify = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await vaultMigration.verify();
      setStatus(vaultMigration.getStatus());
      if (result.allVerified) {
        toast.success("Verifica completata", {
          description: `${result.verifiedItems} record verificati con successo.`,
        });
      } else {
        toast.error("Verifica fallita", {
          description: `${result.failedItems} record non verificati.`,
        });
      }
    } catch (err) {
      const msg = getMigrationErrorMsg(err);
      setError(msg);
      toast.error("Verifica fallita", { description: msg });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleRollback = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await vaultMigration.rollback();
      setStatus(vaultMigration.getStatus());
      setPlan(null);
      setShowRollbackDialog(false);
      if (result.success) {
        toast.success("Rollback completato", {
          description: `${result.removedItems} record rimossi dal Vault.`,
        });
      } else {
        toast.warning("Rollback parziale", {
          description: `${result.failedItems} record non rimossi.`,
        });
      }
    } catch (err) {
      const msg = getMigrationErrorMsg(err);
      setError(msg);
      toast.error("Rollback fallito", { description: msg });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleFinalize = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await vaultMigration.finalize(true);
      setStatus(vaultMigration.getStatus());
      setShowFinalizeDialog(false);
      toast.success("Migrazione finalizzata", {
        description: result.message,
      });
    } catch (err) {
      const msg = getMigrationErrorMsg(err);
      setError(msg);
      toast.error("Finalizzazione fallita", { description: msg });
    } finally {
      setIsLoading(false);
    }
  }, []);

  // ========================================================================
  // RENDER
  // ========================================================================

  const statusInfo = status ? statusBadge(status.status) : null;

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <SonnerToast />

      {/* Barra di stato superiore */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" />Torna alla home
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          Migrazione verso il Vault cifrato
        </h1>
      </div>

      {/* Errore globale */}
      {error && (
        <div className="mb-6 rounded-md border border-destructive/50 bg-destructive/10 p-4 text-destructive">
          <div className="flex gap-2">
            <XCircle className="h-5 w-5 shrink-0" />
            <span className="text-sm font-medium">{error}</span>
          </div>
        </div>
      )}

      {/* Sezione 1: Stato del Vault */}
      <Card className="mb-6">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Stato del Vault</CardTitle>
          <Badge variant={vaultUnlocked ? "default" : "secondary"}>
            {vaultUnlocked ? "Sbloccato" : "Bloccato"}
          </Badge>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-md border bg-muted/50 p-3">
            <div className="text-xs text-muted-foreground uppercase tracking-wider">Inizializzazione</div>
            <div className="font-medium">
              {vaultInitialized ? "Completata" : "Non completata"}
            </div>
          </div>
          <div className="rounded-md border bg-muted/50 p-3">
            <div className="text-xs text-muted-foreground uppercase tracking-wider">Accesso ai dati</div>
            <div className="font-medium">
              {vaultUnlocked ? "Sbloccato" : "Bloccato"}
            </div>
          </div>
          <div className="rounded-md border bg-muted/50 p-3">
            <div className="text-xs text-muted-foreground uppercase tracking-wider">Servizio migrazione</div>
            <div className="font-medium">Disponibile</div>
          </div>
          <div className="rounded-md border bg-muted/50 p-3">
            <div className="text-xs text-muted-foreground uppercase tracking-wider">Barriera inizializzazione</div>
            <div className="font-medium">
              {vaultInitialized ? "Attiva" : "Non attiva"}
            </div>
          </div>
        </CardContent>
        {!canAccessMigration && (
          <CardFooter className="pt-4">
            <p className="text-sm text-muted-foreground">
              La migrazione richiede che il Vault sia inizializzato e sbloccato.
            </p>
          </CardFooter>
        )}
      </Card>

      {canAccessMigration && (
        <>
          {/* Sezione 2: Inventario */}
          <Card className="mb-6">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Inventario delle fonti dati</CardTitle>
                <CardDescription>
                  Scansione di IndexedDB per identificare i dati da migrare.
                Gli archivi pubblici restano fuori dal Vault.
                </CardDescription>
              </div>
              <Button
                onClick={handleInventory}
                disabled={isLoading}
                className="flex items-center gap-2"
              >
                <RefreshCw className="h-4 w-4" />
                {isLoading ? "Aggiorna..." : "Esegui inventario"}
              </Button>
            </CardHeader>
            {plan ? (
              <>
                <CardContent>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-md border bg-muted/50 p-3">
                      <div className="text-xs text-muted-foreground uppercase tracking-wider">
                        Totale chiavi
                      </div>
                      <div className="font-mono text-lg font-medium">
                        {plan.totalKeys}
                      </div>
                    </div>
                    <div className="rounded-md border bg-muted/50 p-3">
                      <div className="text-xs text-muted-foreground uppercase tracking-wider">
                        Da migrare
                      </div>
                      <div className="font-mono text-lg font-medium">
                        {plan.summary.migratableRecords}
                      </div>
                    </div>
                    <div className="rounded-md border bg-muted/50 p-3">
                      <div className="text-xs text-muted-foreground uppercase tracking-wider">
                        Escluse
                      </div>
                      <div className="font-mono text-lg font-medium">
                        {plan.summary.excludedRecords}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 space-y-2">
                    <h3 className="text-sm font-medium uppercase tracking-wider">
                      Elenco fonti
                    </h3>
                    {plan.records.map((r) => (
                      <div
                        key={r.key}
                        className="flex items-center justify-between px-3 py-2 rounded-md border border-border bg-background"
                      >
                        <div className="flex items-center gap-3">
                          <div className="text-sm">{r.key}</div>
                          <Badge
                            variant={
                              r.shouldMigrate ? "secondary" : "outline"
                            }
                            className="text-xs"
                          >
                            {classificationLabel(r.classification)}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span>{r.itemCount} record</span>
                          <span>•</span>
                          <span>{r.sizeBytes} byte</span>
                        </div>
                        {!r.shouldMigrate && (
                          <span className="text-xs text-muted-foreground italic">
                            {classificationReason(r)}
                          </span>
                        )}
                      </div>
                    ))}
                    {!plan.records.length && (
                      <p className="text-sm text-muted-foreground">Nessuna fonte trovata.</p>
                    )}
                  </div>

                  <div className="mt-6 text-xs text-muted-foreground">
                    {plan.summary.classifications
                      .filter((c) => c.count > 0)
                      .map((c) => (
                        <span key={c.classification} className="mr-3">
                          {c.classification}: {c.count}
                          {c.shouldMigrate ? " (da migrare)" : " (escluso)"}
                        </span>
                      ))}
                  </div>
                </CardContent>
                <CardFooter className="pt-4">
                  {plan.summary.migratableRecords > 0 && !status ? (
                    <Button onClick={handleCreateSnapshot} disabled={isLoading}>
                      <Save className="mr-2 h-4 w-4" />Crea snapshot cifrato
                    </Button>
                  ) : null}
                </CardFooter>
              </>
            ) : (
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Nessun inventario eseguito. Clicca «Esegui inventario» per
                  scoprire i dati disponibili per la migrazione.
                </p>
              </CardContent>
            )}
          </Card>

          {status && (
            <>
              {/* Sezione 3: Stato della migrazione */}
              <Card className="mb-6">
                <CardHeader>
                  <CardTitle>Stato della migrazione</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center gap-3">
                    {statusInfo && (
                      <div className="flex items-center gap-2">
                        <span className="h-5 w-5">
                          {React.createElement(statusInfo.icon, {
                            className: "h-5 w-5",
                          })}
                        </span>
                        <Badge variant={statusInfo.variant}>
                          {statusInfo.label}
                        </Badge>
                      </div>
                    )}
                    <span className="ml-auto text-xs text-muted-foreground">
                      {status.lastUpdate
                        ? `Aggiornato: ${new Date(status.lastUpdate).toLocaleString("it-IT")}`
                        : "—"}
                    </span>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-4">
                    <div className="rounded-md border bg-muted/50 p-3">
                      <div className="text-xs text-muted-foreground uppercase tracking-wider">
                        Totale sorgente
                      </div>
                      <div className="font-mono text-lg font-medium">
                        {status.totalSourceItems}
                      </div>
                    </div>
                    <div className="rounded-md border bg-muted/50 p-3">
                      <div className="text-xs text-muted-foreground uppercase tracking-wider">
                        Migrati
                      </div>
                      <div className="font-mono text-lg font-medium">
                        {status.migratedItems}
                      </div>
                    </div>
                    <div className="rounded-md border bg-muted/50 p-3">
                      <div className="text-xs text-muted-foreground uppercase tracking-wider">
                        Falliti
                      </div>
                      <div className="font-mono text-lg font-medium">
                        {status.failedItems}
                      </div>
                    </div>
                    <div className="rounded-md border bg-muted/50 p-3">
                      <div className="text-xs text-muted-foreground uppercase tracking-wider">
                        Saltati
                      </div>
                      <div className="font-mono text-lg font-medium">
                        {status.skippedItems}
                      </div>
                    </div>
                  </div>

                  {status.currentSourceKey && (
                    <div className="rounded-md border bg-muted/50 p-3">
                      <div className="text-xs text-muted-foreground uppercase tracking-wider">
                        Record corrente
                      </div>
                      <div className="font-mono text-sm break-all">
                        {status.currentSourceKey}
                      </div>
                    </div>
                  )}

                  {status.currentPhase && (
                    <div className="rounded-md border bg-muted/50 p-3">
                      <div className="text-xs text-muted-foreground uppercase tracking-wider">
                        Fase
                      </div>
                      <div className="font-mono text-sm capitalize">
                        {status.currentPhase}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Sezione 4: Progresso */}
              {(status.status === "migrating" || status.status === "verification-pending") && (
                <Card className="mb-6">
                  <CardHeader>
                    <CardTitle>
                      {status.status === "migrating"
                        ? "Progresso della migrazione"
                        : "Progresso della verifica"}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm">
                          {status.migratedItems} / {status.totalSourceItems}
                        </span>
                        <span className="text-sm font-mono">
                          {status.totalSourceItems > 0
                            ? Math.round(
                                (status.migratedItems / status.totalSourceItems) *
                                  100,
                              ) + "%"
                            : "0%"}
                        </span>
                      </div>
                      <Progress
                        value={
                          status.totalSourceItems > 0
                            ? (status.migratedItems / status.totalSourceItems) *
                              100
                            : 0
                        }
                      />
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Sezione 5: Azioni */}
              <Card className="mb-6">
                <CardHeader>
                  <CardTitle>Azioni disponibili</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {/* Esegui inventario */}
                  {status.status === "not-started" && (
                    <Button
                      onClick={handleInventory}
                      disabled={isLoading}
                      className="flex flex-col items-center gap-2 py-4"
                    >
                      <Database className="h-5 w-5" />
                      <span className="text-sm font-medium">Esegui inventario</span>
                    </Button>
                  )}

                  {/* Crea snapshot */}
                  {(status.status === "inventory-complete" ||
                    status.status === "snapshot-created") && (
                    <Button
                      onClick={handleCreateSnapshot}
                      disabled={isLoading}
                      className="flex flex-col items-center gap-2 py-4"
                    >
                      <Save className="h-5 w-5" />
                      <span className="text-sm font-medium">Crea snapshot</span>
                    </Button>
                  )}

                  {/* Conferma consenso */}
                  {status.status === "snapshot-created" && (
                    <Button
                      onClick={() => setShowConsentDialog(true)}
                      disabled={isLoading}
                      className="flex flex-col items-center gap-2 py-4"
                    >
                      <ShieldCheck className="h-5 w-5" />
                      <span className="text-sm font-medium">Conferma migrazione</span>
                    </Button>
                  )}

                  {/* Avvia migrazione */}
                  {status.status === "awaiting-confirmation" && (
                    <Button
                      onClick={handleMigrate}
                      disabled={isLoading}
                      className="flex flex-col items-center gap-2 py-4"
                    >
                      <ArrowRight className="h-5 w-5" />
                      <span className="text-sm font-medium">Avvia migrazione</span>
                    </Button>
                  )}

                  {/* Pausa */}
                  {status.status === "migrating" && (
                    <Button
                      onClick={handlePause}
                      disabled={isLoading}
                      variant="outline"
                      className="flex flex-col items-center gap-2 py-4"
                    >
                      <Clock className="h-5 w-5" />
                      <span className="text-sm font-medium">Metti in pausa</span>
                    </Button>
                  )}

                  {/* Riprendi */}
                  {status.status === "paused" && (
                    <Button
                      onClick={handleResume}
                      disabled={isLoading}
                      className="flex flex-col items-center gap-2 py-4"
                    >
                      <ArrowRight className="h-5 w-5" />
                      <span className="text-sm font-medium">Riprendi</span>
                    </Button>
                  )}

                  {/* Verifica */}
                  {status.status === "verification-pending" && (
                    <Button
                      onClick={handleVerify}
                      disabled={isLoading}
                      className="flex flex-col items-center gap-2 py-4"
                    >
                      <RefreshCw className="h-5 w-5" />
                      <span className="text-sm font-medium">Esegui verifica</span>
                    </Button>
                  )}

                  {/* Rollback */}
                  {(status.status === "migrating" ||
                    status.status === "verification-failed" ||
                    status.status === "verification-pending" ||
                    status.status === "awaiting-finalization" ||
                    status.status === "paused") && (
                    <Button
                      onClick={() => setShowRollbackDialog(true)}
                      disabled={isLoading}
                      variant="destructive"
                      className="flex flex-col items-center gap-2 py-4"
                    >
                      <Trash2 className="h-5 w-5" />
                      <span className="text-sm font-medium">Rollback</span>
                    </Button>
                  )}

                  {/* Finalizza */}
                  {status.status === "awaiting-finalization" && (
                    <Button
                      onClick={() => setShowFinalizeDialog(true)}
                      disabled={isLoading}
                      className="flex flex-col items-center gap-2 py-4"
                    >
                      <CheckCircle className="h-5 w-5" />
                      <span className="text-sm font-medium">Finalizza</span>
                    </Button>
                  )}

                  {/* Riavvia */}
                  {(status.status === "failed" ||
                    status.status === "rolled-back") && (
                    <Button
                      onClick={handleInventory}
                      disabled={isLoading}
                      variant="outline"
                      className="flex flex-col items-center gap-2 py-4"
                    >
                      <RefreshCw className="h-5 w-5" />
                      <span className="text-sm font-medium">Riavvia</span>
                    </Button>
                  )}
                </CardContent>
              </Card>

              {/* Sezione 6: Risultati verifica */}
              {status.status === "verified" ||
              status.status === "verification-failed" ||
              status.status === "awaiting-finalization" ? (
                <Card className="mb-6">
                  <CardHeader>
                    <CardTitle>Risultati della verifica</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span>Record verificati</span>
                      <span className="font-mono">{status.migratedItems}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span>Record falliti</span>
                      <span className="font-mono text-destructive">
                        {status.failedItems}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span>Snapshot</span>
                      <span className="font-mono">
                        {status.snapshotId ? status.snapshotId.slice(0, 8) + "…" : "—"}
                      </span>
                    </div>
                    {status.error && (
                      <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-destructive text-sm">
                        {status.error.message}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ) : null}

              {/* Sezione 7: Finalizzazione completata */}
              {status.status === "finalized" && (
                <Card className="mb-6 border bg-green/10 text-green-foreground">
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle className="h-5 w-5" />
                      <CardTitle>Migrazione finalizzata</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm">
                      La migrazione è stata finalizzata. I dati originali
                      rimangono preservati in IndexedDB. Le copie cifrate nel
                      Vault sono state verificate.
                    </p>
                    <div className="mt-4 space-y-2 text-xs text-muted-foreground">
                      <div className="flex justify-between">
                        <span>Record migrati:</span>
                        <span className="font-mono">{status.migratedItems}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Snapshot conservato:</span>
                        <span className="font-mono">
                          {status.snapshotId ? "Sì" : "No"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Dati originali:</span>
                        <span className="font-mono">Preservati</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          )}

          {/* Dialog: Consenso */}
          <AlertDialog open={showConsentDialog} onOpenChange={setShowConsentDialog}>
            <AlertDialogTrigger asChild>
              <Button variant="outline">Modifica consenso</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Conferma avvio migrazione</AlertDialogTitle>
                <AlertDialogDescription>
                  Stai per avviare la migrazione dei dati dal browser al Vault
                  cifrato. Conferma di aver compreso quanto segue:
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogContent>
                <ul className="text-sm text-muted-foreground space-y-3 mb-4">
                  <li>
                    I dati delle fonti classificate (archivio utente, allegati,
                    bozze documento) saranno copiati cifrati nel Vault.
                  </li>
                  <li>
                    Gli archivi JSON pubblici (cache) rimangono fuori dal Vault
                    e restano accessibili senza password.
                  </li>
                  <li>
                    Le chiavi sconosciute sono preservate e non migrate.
                  </li>
                  <li>
                    I dati originali in IndexedDB NON vengono eliminati.
                  </li>
                  <li>
                    La migrazione può essere interrotta e ripresa in seguito.
                  </li>
                  <li>
                    Il rollback è disponibile prima della finalizzazione.
                  </li>
                  <li>
                    Nessun dato viene trasmesso a servizi esterni.
                  </li>
                </ul>
                <div className="rounded-md border bg-muted/50 p-3 text-sm">
                  <strong>Fonti incluse:</strong>
                  {plan?.migrateKeys.map((k) => (
                    <span key={k} className="ml-2 font-mono text-xs">{k}</span>
                  ))}
                </div>
              </AlertDialogContent>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setShowConsentDialog(false)}>
                  Annulla
                </AlertDialogCancel>
                <AlertDialogAction onClick={handleConfirmConsent}>
                  Conferma e avvia
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* Dialog: Rollback */}
          <AlertDialog open={showRollbackDialog} onOpenChange={setShowRollbackDialog}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Conferma rollback</AlertDialogTitle>
                <AlertDialogDescription>
                  Il rollback rimuoverà le copie migrate dal Vault. I dati
                  originali in IndexedDB rimarranno intatti.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogContent>
                <ul className="text-sm text-muted-foreground space-y-3 mb-4">
                  <li>
                    Le copie cifrate nel Vault saranno rimosse.
                  </li>
                  <li>
                    I dati originali NON saranno toccati.
                  </li>
                  <li>
                    I record del Vault non legati alla migrazione saranno preservati.
                  </li>
                  <li>
                    Lo snapshot e il diario di migrazione saranno rimossi.
                  </li>
                </ul>
                <div className="rounded-md border bg-destructive/10 p-3 text-sm text-destructive">
                  Questa operazione non può essere annullata.
                </div>
              </AlertDialogContent>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setShowRollbackDialog(false)}>
                  Annulla
                </AlertDialogCancel>
                <AlertDialogAction onClick={handleRollback}>
                  Conferma rollback
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* Dialog: Finalize */}
          <AlertDialog open={showFinalizeDialog} onOpenChange={setShowFinalizeDialog}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Conferma finalizzazione</AlertDialogTitle>
                <AlertDialogDescription>
                  La finalizzazione segna la migrazione come completata. I
                  dati originali rimangono preservati.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogContent>
                <ul className="text-sm text-muted-foreground space-y-3 mb-4">
                  <li>
                    La migrazione sarà segnata come finalizzata.
                  </li>
                  <li>
                    I dati originali in IndexedDB rimangono preservati.
                  </li>
                  <li>
                    Le copie cifrate nel Vault restano disponibili.
                  </li>
                  <li>
                    Non è prevista alcuna eliminazione automatica dei dati originali.
                  </li>
                </ul>
              </AlertDialogContent>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setShowFinalizeDialog(false)}>
                  Annulla
                </AlertDialogCancel>
                <AlertDialogAction onClick={handleFinalize}>
                  Conferma finalizzazione
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </main>
  );
}

function getMigrationErrorMsg(err: unknown): string {
  if (err instanceof MigrationError) {
    return getMigrationErrorMessage(err.code);
  }
  if (err instanceof VaultError) {
    return err.message;
  }
  return err instanceof Error ? err.message : "Errore sconosciuto.";
}
