"use client";

/**
 * Pagina di creazione del Vault (FASE 4D.6).
 *
 * Mostrata quando il Vault non è ancora inizializzato.
 * Permette all'utente di impostare la password principale e creare il Vault.
 *
 * Nessuna password viene salvata in localStorage, sessionStorage o IndexedDB.
 * Il materiale della password rimane in memoria solo per il tempo necessario.
 */

import { useCallback, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ShieldCheck, HardHat, Eye, EyeOff } from "lucide-react";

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
import { VaultError, VaultErrorCode } from "@/lib/vault/errors";
import { validatePasswordStrength } from "@/lib/vault/key-derivation";

export const Route = createFileRoute("/impostazioni/vault/crea")({
  head: () => ({
    meta: [
      { title: "Crea Vault — Cantiere PSC" },
      { name: "description", content: "Crea il Vault cifrato impostando una password principale." },
    ],
  }),
  component: CreateVaultPage,
});

export function CreateVaultPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [strength, setStrength] = useState<{ valid: boolean; errors: string[] } | null>(null);

  const handlePasswordChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setPassword(value);
      setError(null);
      setStrength(validatePasswordStrength(value));
    },
    []
  );

  const handleConfirmChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setConfirmPassword(e.target.value);
      setError(null);
    },
    []
  );

  const togglePasswordVisibility = useCallback(() => {
    setShowPassword((prev) => !prev);
  }, []);

  const toggleConfirmPasswordVisibility = useCallback(() => {
    setShowConfirmPassword((prev) => !prev);
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);

      if (!password) {
        setError("Inserisci una password principale.");
        return;
      }

      if (password !== confirmPassword) {
        setError("Le password non coincidono.");
        return;
      }

      const strengthResult = validatePasswordStrength(password);
      if (!strengthResult.valid) {
        setError(strengthResult.errors.join(" "));
        return;
      }

      setIsCreating(true);
      try {
        // La barriera di inizializzazione deve essere completata prima di creare il Vault
        await vaultInitialization.awaitInitialized();

        await vaultService.createVault({ password });

        toast.success("Vault creato", {
          description: "Il Vault è stato inizializzato e sbloccato.",
        });
        navigate({ to: "/impostazioni/vault/recupera" });
      } catch (err) {
        if (err instanceof VaultError) {
          setError(err.message);
          toast.error("Creazione fallita", { description: err.message });
        } else {
          const msg = err instanceof Error ? err.message : "Errore sconosciuto.";
          setError(msg);
          toast.error("Creazione fallita", { description: msg });
        }
      } finally {
        setIsCreating(false);
      }
    },
    [password, confirmPassword, navigate],
  );

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <SonnerToast />

      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link to="/impostazioni/vault" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          ← Torna alla sicurezza
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Crea il Vault</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Configura la password principale</CardTitle>
          <CardDescription>
            La password principale protegge tutti i tuoi dati nel Vault cifrato.
            Non viene mai salvata in chiaro né trasmessa a servizi esterni.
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
                placeholder="Almeno 8 caratteri, non solo numeri o solo lettere"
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
            {strength && (
              <div className="flex items-center gap-2 mt-1">
                <span
                  className={`text-xs font-medium ${strength.valid ? "text-success" : "text-destructive"}`}
                >
                  {strength.valid ? "Password valida" : strength.errors.join(", ")}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlField="confirm-password">Conferma password</Label>
            <div className="relative">
              <Input
                id="confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={handleConfirmChange}
                placeholder="Ripeti la password"
                className="w-full pr-10"
              />
              <button
                type="button"
                onClick={toggleConfirmPasswordVisibility}
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-md p-1.5 text-xs text-muted-foreground hover:text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                aria-label="Mostra/nascondi password"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {password !== "" && password !== confirmPassword && (
              <span className="text-xs font-medium text-destructive mt-1">
                Le password non coincidono
              </span>
            )}
          </div>

          <div className="rounded-md border bg-muted/50 p-4">
            <div className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Informazioni importanti</div>
            <ul className="text-sm text-muted-foreground space-y-2 list-disc list-inside">
              <li>
                La password principale non viene mai salvata in chiaro. Viene
                usata solo per derivare la chiave di protezione del Vault.
              </li>
              <li>
                Se perdi la password principale e non hai una chiave di
                recupero, i dati non potranno essere ripristinati.
              </li>
              <li>
                La creazione del Vault non migra automaticamente i dati
                esistenti. La migrazione è un'operazione separata e opzionale.
              </li>
              <li>
                Gli archivi JSON pubblici rimangono accessibili senza
                sbloccare il Vault.
              </li>
            </ul>
          </div>
        </CardContent>

        <CardFooter>
          <Button
            type="submit"
            onClick={handleSubmit}
            loading={isCreating}
            disabled={isCreating || !password || password !== confirmPassword || !strength?.valid}
            className="w-full"
          >
            {isCreating ? "Creazione in corso…" : "Crea Vault e sblocca"}
          </Button>
        </CardFooter>
      </Card>

      <div className="mt-6 text-sm text-muted-foreground">
        <p>
          Hai già un Vault?{" "}
          <Link
            to="/impostazioni/vault/sblocca"
            className="text-primary hover:underline font-medium"
          >
            Sblocca il Vault esistente
          </Link>
        </p>
      </div>
    </main>
  );
}
