"use client";

/**
 * Pagina chiave di recupero del Vault (FASE 4D.6).
 *
 * Due flussi:
 * 1. Vault sbloccato → genera e mostra la chiave di recupero
 * 2. Vault bloccato → recupera l'accesso usando una chiave di recupero esistente
 *
 * La chiave di recupero non viene mai salvata in modo permanente né trasmessa
 * a servizi esterni.
 */

import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle,
  Copy,
  Download,
  Key,
  ShieldAlert,
  LockOpen,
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
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toaster as SonnerToast } from "@/components/ui/sonner";
import { toast } from "sonner";

import { vaultService } from "@/lib/vault/vault-service";
import { vaultInitialization } from "@/lib/vault/vault-initialization";
import { createVaultRecoveryService } from "@/lib/vault/vault-recovery";
import { VaultError, VaultErrorCode } from "@/lib/vault/errors";
import type { RecoveryKey } from "@/lib/vault/types";

export const Route = createFileRoute("/impostazioni/vault/recupera")({
  head: () => ({
    meta: [
      { title: "Chiave di recupero — Cantiere PSC" },
      { name: "description", content: "Genera o usa una chiave di recupero per il Vault cifrato." },
    ],
  }),
  component: RecoveryKeyPage,
});

export function RecoveryKeyPage() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isUnlocked, setIsUnlocked] = useState(false);

  // Stato generazione chiave di recupero
  const [recoveryKey, setRecoveryKey] = useState<RecoveryKey | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);

  // Stato recupero con chiave
  const [recoveryKeyInput, setRecoveryKeyInput] = useState("");
  const [recoveryPassword, setRecoveryPassword] = useState("");
  const [isRecovering, setIsRecovering] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        await vaultInitialization.awaitInitialized();
        setIsUnlocked(vaultService.isVaultUnlocked());
      } catch {
        setIsUnlocked(false);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  // ========================================================================
  // GENERAZIONE CHIAVE DI RECUPERO
  // ========================================================================

  const handleGenerateRecoveryKey = useCallback(async () => {
    setIsGenerating(true);
    setError(null);
    try {
      if (!recoveryPassword || recoveryPassword.length < 8) {
        setError("Inserisci una password di recupero di almeno 8 caratteri.");
        return;
      }
      const recoveryService = createVaultRecoveryService(vaultService);
      const key = await recoveryService.generateRecoveryKey(recoveryPassword);
      setRecoveryKey(key);
      toast.success("Chiave di recupero generata", {
        description: "Copia e salva la chiave in un luogo sicuro.",
      });
    } catch (err) {
      if (err instanceof VaultError) {
        setError(err.message);
        toast.error("Generazione fallita", { description: err.message });
      } else {
        const msg = err instanceof Error ? err.message : "Errore sconosciuto.";
        setError(msg);
        toast.error("Generazione fallita", { description: msg });
      }
    } finally {
      setIsGenerating(false);
    }
  }, [recoveryPassword]);

  const handleCopyRecoveryKey = useCallback(() => {
    if (!recoveryKey) return;
    const keyJson = JSON.stringify(recoveryKey, null, 2);
    navigator.clipboard.writeText(keyJson).then(() => {
      toast.success("Chiave copiata", {
        description: "La chiave di recupero è negli appunti. Salvala in un luogo sicuro.",
      });
    });
  }, [recoveryKey]);

  const handleDownloadRecoveryKey = useCallback(() => {
    if (!recoveryKey) return;
    const keyJson = JSON.stringify(recoveryKey, null, 2);
    const blob = new Blob([keyJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `psc-recovery-key-${recoveryKey.id.slice(0, 8)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Chiave scaricata", {
      description: "Il file JSON contiene la chiave di recupero cifrata.",
    });
  }, [recoveryKey]);

  const handleAcknowledgeChange = useCallback(
    (checked: boolean) => {
      setAcknowledged(checked);
    },
    []
  );

  // ========================================================================
  // RECUPERO CON CHIAVE DI RECUPERO
  // ========================================================================

  const handleRecover = useCallback(async () => {
    setIsRecovering(true);
    setError(null);
    try {
      // Parsing della chiave di recupero inserita
      let parsedKey: RecoveryKey;
      try {
        parsedKey = JSON.parse(recoveryKeyInput);
      } catch {
        throw new VaultError({
          code: VaultErrorCode.recoveryKeyInvalid,
          message: "La chiave di recupero non è un JSON valido.",
          recoverable: true,
        });
      }

      const recoveryService = createVaultRecoveryService(vaultService);
      const result = await recoveryService.restoreWithRecoveryKey(
        parsedKey,
        recoveryPassword
      );

      if (result.success) {
        toast.success("Recupero riuscito", {
          description: "Il Vault è stato sbloccato usando la chiave di recupero.",
        });
        navigate({ to: "/impostazioni/vault" });
      } else {
        setError(result.error ?? "Recupero fallito.");
        toast.error("Recupero fallito", { description: result.error ?? "" });
      }
    } catch (err) {
      if (err instanceof VaultError) {
        setError(err.message);
        toast.error("Recupero fallito", { description: err.message });
      } else {
        const msg = err instanceof Error ? err.message : "Errore sconosciuto.";
        setError(msg);
        toast.error("Recupero fallito", { description: msg });
      }
    } finally {
      setIsRecovering(false);
    }
  }, [recoveryKeyInput, recoveryPassword, navigate]);

  if (isLoading) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-12 text-center">
        <Card className="max-w-sm mx-auto">
          <CardContent className="py-12 text-center">
            <div className="flex items-center justify-center gap-2 text-primary">
              <Key className="h-5 w-5 animate-spin" />
              <span className="text-sm font-medium">Caricamento stato…</span>
            </div>
          </CardContent>
          <SonnerToast />
        </Card>
      </main>
    );
  }

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-12 text-center">
        <Card className="max-w-sm mx-auto">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="mr-2 h-5 w-5" />Errore
            </CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button
              variant="outline"
              onClick={() => navigate({ to: "/" })}
              className="w-full sm:w-auto"
            >
              Torna alla home
            </Button>
          </CardFooter>
          <SonnerToast />
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <SonnerToast />

      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link to="/impostazioni/vault" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          ← Torna alla sicurezza
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          {isUnlocked ? "Chiave di recupero" : "Recupero accesso"}
        </h1>
      </div>

      {isUnlocked ? (
        <>
          {/* Flusso: generazione chiave di recupero */}
          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Genera chiave di recupero</CardTitle>
              <CardDescription>
                La chiave di recupero è indipendente dalla password principale
                e permette di recuperare l'accesso al Vault in caso di smarrimento
                della password.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label htmlField="recovery-password">Password di recupero</Label>
                <Input
                  id="recovery-password"
                  type="password"
                  value={recoveryPassword}
                  onChange={(e) => setRecoveryPassword(e.target.value)}
                  placeholder="Almeno 8 caratteri"
                  className="w-full"
                />
                <p className="text-xs text-muted-foreground">
                  Usa una password diversa da quella principale del Vault.
                  Questa password protegge solo la chiave di recupero.
                </p>
              </div>

              <Button
                onClick={handleGenerateRecoveryKey}
                loading={isGenerating}
                disabled={isGenerating || !recoveryPassword || recoveryPassword.length < 8}
                className="w-full"
              >
                {isGenerating ? "Generazione in corso…" : "Genera chiave di recupero"}
              </Button>
            </CardContent>
          </Card>

          {recoveryKey && (
            <Card className="mb-6 border bg-amber/50">
              <CardHeader className="flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                  <CardTitle>Chiave di recupero generata</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-md border bg-muted/50 p-4">
                  <div className="text-xs text-muted-foreground uppercase tracking-wider mb-2">
                    Chiave di recupero (JSON)
                  </div>
                  <div className="font-mono text-xs break-all mb-3">
                    {JSON.stringify(recoveryKey, null, 2)}
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={handleCopyRecoveryKey} size="sm" className="flex-1">
                      <Copy className="mr-2 h-4 w-4" />Copia
                    </Button>
                    <Button onClick={handleDownloadRecoveryKey} variant="outline" size="sm" className="flex-1">
                      <Download className="mr-2 h-4 w-4" />Scarica JSON
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Checkbox
                    checked={acknowledged}
                    onCheckedChange={handleAcknowledgeChange}
                  >
                    <span className="text-sm text-muted-foreground">
                      Ho salvato la chiave di recupero in un luogo sicuro
                      (fuori dal browser) e capisco che senza di essa e senza
                      la password principale i dati non potranno essere
                      ripristinati.
                    </span>
                  </Checkbox>
                </div>

                <div className="text-xs text-muted-foreground space-y-1">
                  <p>
                    <strong>Non trasmettere questa chiave a nessuno.</strong>
                    OpenPSC Studio non può recuperarla se viene persa.
                  </p>
                  <p>
                    Copiare negli appunti non è sufficiente: salva il file o
                    annota la chiave in un gestore di password o su carta.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      ) : (
        <>
          {/* Flusso: recupero con chiave di recupero */}
          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Recupera accesso con chiave di recupero</CardTitle>
              <CardDescription>
                Usa questa opzione se hai dimenticato la password principale
                del Vault ma possiedi una chiave di recupero valida.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label htmlField="recovery-key-input">Chiave di recupero (JSON)</Label>
                <Input
                  id="recovery-key-input"
                  type="text"
                  value={recoveryKeyInput}
                  onChange={(e) => setRecoveryKeyInput(e.target.value)}
                  placeholder="Incolla qui il contenuto del file JSON della chiave di recupero"
                  className="w-full h-40 font-mono text-xs"
                />
              </div>

              <div className="space-y-2">
                <Label htmlField="recovery-password-locked">Password di recupero</Label>
                <Input
                  id="recovery-password-locked"
                  type="password"
                  value={recoveryPassword}
                  onChange={(e) => setRecoveryPassword(e.target.value)}
                  placeholder="Password usata per generare la chiave di recupero"
                  className="w-full"
                />
              </div>

              <div className="rounded-md border bg-amber/50 p-4">
                <p className="font-medium text-amber-900">
                  Dopo il recupero, ti consigliamo di cambiare la password
                  principale dal menu "Cambia password".
                </p>
              </div>
            </CardContent>

            <CardFooter>
              <Button
                onClick={handleRecover}
                loading={isRecovering}
                disabled={isRecovering || !recoveryKeyInput || !recoveryPassword}
                className="w-full"
              >
                {isRecovering ? "Recupero in corso…" : "Recupera accesso"}
              </Button>
            </CardFooter>
          </Card>

          <div className="text-sm text-muted-foreground text-center">
            <p>
              Se non hai una chiave di recupero e hai dimenticato la password
              principale, i dati nel Vault non possono essere ripristinati.
            </p>
          </div>
        </>
      )}
    </main>
  );
}
