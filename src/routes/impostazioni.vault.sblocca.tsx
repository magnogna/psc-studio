"use client";

/**
 * Pagina di sblocco del Vault (FASE 4D.6).
 *
 * Mostrata quando il Vault è inizializzato ma bloccato.
 * Permette all'utente di inserire la password principale per sbloccare.
 *
 * Nessuna password viene salvata in localStorage, sessionStorage o IndexedDB.
 */

import { useCallback, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ShieldCheck, LockOpen, Eye, EyeOff } from "lucide-react";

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
import { Toaster as SonnerToast } from "@/components/ui/sonner";
import { toast } from "sonner";

import { vaultService } from "@/lib/vault/vault-service";
import { vaultInitialization } from "@/lib/vault/vault-initialization";
import { VaultError } from "@/lib/vault/errors";

export const Route = createFileRoute("/impostazioni/vault/sblocca")({
  head: () => ({
    meta: [
      { title: "Sblocca Vault — Cantiere PSC" },
      { name: "description", content: "Sblocca il Vault cifrato inserendo la password principale." },
    ],
  }),
  component: UnlockVaultPage,
});

export function UnlockVaultPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePasswordChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setPassword(e.target.value);
      setError(null);
    },
    []
  );

  const togglePasswordVisibility = useCallback(() => {
    setShowPassword((prev) => !prev);
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);

      if (!password) {
        setError("Inserisci la password principale.");
        return;
      }

      setIsUnlocking(true);
      try {
        // La barriera di inizializzazione deve essere completata prima di sbloccare
        await vaultInitialization.awaitInitialized();

        await vaultService.unlockVault({ password });

        toast.success("Vault sbloccato", {
          description: "Puoi ora accedere ai tuoi dati cifrati.",
        });
        navigate({ to: "/impostazioni/vault" });
      } catch (err) {
        if (err instanceof VaultError) {
          setError(err.message);
          toast.error("Sblocco fallito", { description: err.message });
        } else {
          const msg = err instanceof Error ? err.message : "Errore sconosciuto.";
          setError(msg);
          toast.error("Sblocco fallito", { description: msg });
        }
      } finally {
        setIsUnlocking(false);
      }
    },
    [password, navigate],
  );

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <SonnerToast />

      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link to="/impostazioni/vault" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          ← Torna alla sicurezza
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Sblocca il Vault</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Inserisci la password principale</CardTitle>
          <CardDescription>
            La password principale è necessaria per decifrare la chiave del Vault
            e accedere ai tuoi dati protetti.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {error && (
            <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-destructive text-sm">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlField="password">Password principale</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={handlePasswordChange}
                placeholder="Inserisci la password principale"
                className="w-full pr-10"
              />
              <button
                type="button"
                onClick={togglePasswordVisibility}
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-md p-1.5 text-xs text-muted-foreground hover:text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                aria-label="Mostra/nascondi password"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Dopo lo sblocco, la chiave del Vault rimane in memoria fino al blocco manuale o alla chiusura della scheda.
            </p>
          </div>
        </CardContent>

        <CardFooter>
          <div className="flex w-full gap-3">
            <Button
              type="submit"
              onClick={handleSubmit}
              loading={isUnlocking}
              disabled={isUnlocking || !password}
              className="flex-1"
            >
              {isUnlocking ? "Sblocco in corso…" : "Sblocca Vault"}
            </Button>
          </div>
          <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Hai dimenticato la password?{" "}
              <Link
                to="/impostazioni/vault/recupera"
                className="text-primary hover:underline font-medium"
              >
                Usa la chiave di recupero
              </Link>
            </span>
          </div>
        </CardFooter>
      </Card>
    </main>
  );
}
