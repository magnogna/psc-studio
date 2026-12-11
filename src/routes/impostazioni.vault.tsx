"use client";

/**
 * Pagina principale di gestione del Vault (FASE 4D.6).
 *
 * Dispatcher basato sullo stato attuale del Vault:
 * - Non inizializzato → mostra azione Crea Vault
 * - Inizializzato ma bloccato → reindirizza allo sblocco
 * - Inizializzato e sbloccato → mostra stato e azioni disponibili
 *
 * Tutte le operazioni crittografiche sono delegate ai servizi esistenti
 * (VaultService, VaultRecoveryService). Nessuna logica crittografica
 * è implementata direttamente nei componenti React.
 */

import { useCallback, useEffect, useState } from "react";
import {
  createFileRoute,
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import {
  AlertTriangle,
  ShieldCheck,
  Lock,
  Key,
  RefreshCw,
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
import { Badge } from "@/components/ui/badge";
import { Toaster as SonnerToast } from "@/components/ui/sonner";
import { toast } from "sonner";

import { vaultService } from "@/lib/vault/vault-service";
import { vaultInitialization } from "@/lib/vault/vault-initialization";
import type { VaultStatus } from "@/lib/vault/types";

export const Route = createFileRoute("/impostazioni/vault")({
  head: () => ({
    meta: [
      { title: "Sicurezza Vault — Cantiere PSC" },
      { name: "description", content: "Gestisci il Vault cifrato: crea, sblocca, blocca e configura la chiave di recupero." },
    ],
  }),
  component: VaultPage,
});

export function VaultPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [status, setStatus] = useState<VaultStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Quando una rotta figlia è attiva (es. /crea, /sblocca, /recupera, /password),
  // delega il rendering al componente figlio tramite <Outlet />.
  const isChildRoute = location.pathname !== "/impostazioni/vault";

  const refreshStatus = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Aspetta che la barriera di inizializzazione sia completata
      await vaultInitialization.awaitInitialized();

      // Ottieni lo stato completo del vault (metadati persistenti + stato in memoria)
      const s = await vaultService.getStatus();
      setStatus(s);

      switch (s.state) {
        case "locked":
          // Vault inizializzato ma bloccato: reindirizza allo sblocco
          navigate({ to: "/impostazioni/vault/sblocca" });
          break;
        case "unlocked":
          // Vault sbloccato: mostra la dashboard
          break;
        case "invalid":
          // Metadati corrotti o versione non supportata: errore, non reindirizzare
          setError(
            s.error || "I metadati del vault sono corrotti o in un formato non supportato.",
          );
          break;
        case "storage-error":
          // Errore di accesso a IndexedDB: errore, non reindirizzare
          setError(
            s.error || "Impossibile accedere allo storage IndexedDB per leggere lo stato del vault.",
          );
          break;
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Errore durante il caricamento dello stato del Vault.";
      setError(msg);
      toast.error("Impossibile caricare lo stato del Vault", { description: msg });
    } finally {
      setIsLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    // Riesegue refreshStatus quando si torna alla rotta genitore
    // (es. dopo sblocco, cambio password, recupero) per leggere lo stato
    // aggiornato del vault. Non riesegue quando si naviga tra rotte figlie
    // (/crea, /sblocca, /recupera, /password) per evitare loop di reindirizzamento.
    if (location.pathname === "/impostazioni/vault") {
      refreshStatus();
    }
  }, [refreshStatus, location]);

  async function handleLock() {
    try {
      await vaultService.lockVault();
      toast.success("Vault bloccato", {
        description: "La chiave del Vault è stata rimossa dalla memoria.",
      });
      // Dopo il blocco, reindirizza alla pagina di sblocco così l'UI riflette
      // immediatamente lo stato bloccato.
      navigate({ to: "/impostazioni/vault/sblocca" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Impossibile bloccare il Vault.";
      toast.error("Impossibile bloccare il Vault", { description: msg });
    }
  }

  // Se una rotta figlia è attiva, renderizza il componente figlio tramite Outlet.
  // Questo ha priorità sullo stato di caricamento: le rotte figlie devono
  // sempre poter montare il proprio contenuto.
  if (isChildRoute) {
    return <Outlet />;
  }

  if (isLoading) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-12 text-center">
        <Card className="max-w-sm mx-auto">
          <CardContent className="py-12 text-center">
            <div className="flex items-center justify-center gap-2 text-primary">
              <RefreshCw className="h-5 w-5 animate-spin" />
              <span className="text-sm font-medium">Caricamento stato del Vault…</span>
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
              <AlertTriangle className="h-5 w-5" />Errore
            </CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <p className="text-sm text-muted-foreground">
              Ricarica la pagina o contatta l'assistenza se il problema persiste.
            </p>
          </CardContent>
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

  // Il vault è inizializzato e sbloccato, oppure non creato, invalido o in errore storage.
  // Le azioni disponibili vengono mostrate in base allo stato.
  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <SonnerToast />

      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          Torna alla home
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Sicurezza del Vault</h1>
      </div>

      {/* Stato del Vault */}
      <Card className="mb-6">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Stato attuale</CardTitle>
          <Badge
            variant={
              status?.state === "unlocked"
                ? "default"
                : status?.state === "locked"
                ? "secondary"
                : "destructive"
            }
          >
            {status?.state === "unlocked"
              ? "Sbloccato"
              : status?.state === "locked"
              ? "Bloccato"
              : status?.state === "not-created"
              ? "Non creato"
              : status?.state === "invalid"
              ? "Non valido"
              : "Errore storage"}
          </Badge>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-4">
          <div className="rounded-md border bg-muted/50 p-4 text-center">
            <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">
              Stato
            </div>
            <div className="font-medium capitalize sm:text-sm">
              {status?.state === "not-created"
                ? "Non creato"
                : status?.state === "locked"
                ? "Bloccato"
                : status?.state === "unlocked"
                ? "Sbloccato"
                : status?.state === "invalid"
                ? "Non valido"
                : "Errore storage"}
            </div>
          </div>
          <div className="rounded-md border bg-muted/50 p-4 text-center">
            <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">
              Versione formato
            </div>
            <div className="font-mono text-sm sm:text-base">
              {status?.formatVersion ?? "—"}
            </div>
          </div>
          <div className="rounded-md border bg-muted/50 p-4 text-center">
            <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">
              Elementi protetti
            </div>
            <div className="font-mono text-lg sm:text-xl font-medium">
              {status?.itemCount ?? "—"}
            </div>
          </div>
          <div className="rounded-md border bg-muted/50 p-4 text-center">
            <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">
              Creato il
            </div>
            <div className="font-mono text-sm sm:text-base">
              {status?.createdAt ?? "—"}
            </div>
          </div>
          {status?.error && (
            <div
              className="rounded-md border border-destructive/50 bg-destructive/10 p-4 text-destructive text-sm sm:text-base col-span-4"
            >
              {status.error}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Azioni disponibili */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Azioni disponibili</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {status?.state === "not-created" && (
            <Button
              onClick={() => navigate({ to: "/impostazioni/vault/crea" })}
              className="flex flex-col items-center gap-2 py-6"
            >
              <Key className="h-5 w-5" />
              <span className="text-sm font-medium">Crea Vault</span>
            </Button>
          )}
          {status?.state === "unlocked" && (
            <Button
              onClick={() => navigate({ to: "/impostazioni/vault/recupera" })}
              className="flex flex-col items-center gap-2 py-6"
            >
              <Key className="h-5 w-5" />
              <span className="text-sm font-medium">Chiave di recupero</span>
            </Button>
          )}
          {status?.state === "unlocked" && (
            <Button
              onClick={() => navigate({ to: "/impostazioni/vault/password" })}
              className="flex flex-col items-center gap-2 py-6"
            >
              <ShieldCheck className="h-5 w-5" />
              <span className="text-sm font-medium">Cambia password</span>
            </Button>
          )}
          {status?.state === "unlocked" && (
            <Button
              onClick={handleLock}
              disabled={isLoading}
              variant="destructive"
              className="flex flex-col items-center gap-2 py-6"
            >
              <Lock className="h-5 w-5" />
              <span className="text-sm font-medium">Blocca Vault</span>
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Informazioni di sicurezza */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Informazioni di sicurezza</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-4 w-5 shrink-0 text-primary" />
            <div className="text-sm">
              <div className="font-medium text-foreground">Cifratura locale</div>
              <div className="text-muted-foreground">
                Tutti i dati sono cifrati con AES-GCM 256 bit prima di essere
                memorizzati nel browser. La chiave del Vault non è mai salvata
                in chiaro.
              </div>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Key className="mt-0.5 h-4 w-5 shrink-0 text-primary" />
            <div className="text-sm">
              <div className="font-medium text-foreground">Chiave di recupero</div>
              <div className="text-muted-foreground">
                Genera una chiave di recupero indipendente dalla password
                principale per recuperare l'accesso in caso di smarrimento.
              </div>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-5 shrink-0 text-destructive" />
            <div className="text-sm">
              <div className="font-medium text-destructive">Nessun recupero automatico</div>
              <div className="text-muted-foreground">
                Se perdi sia la password principale che la chiave di
                recupero, i dati non potranno essere ripristinati. OpenPSC
                Studio non memorizza le tue credenziali.
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
