"use client";

/**
 * Pagina di cambio password del Vault (FASE 4D.6).
 *
 * Mostrata quando il Vault è inizializzato e sbloccato.
 * Permette all'utente di cambiare la password principale.
 *
 * Il cambio password riprotegge solo la chiave del Vault (non ricifra
 * tutti i dati), quindi è un'operazione veloce e sicura.
 */

import { useCallback, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ShieldCheck, Key2, Eye, EyeOff } from "lucide-react";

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
import { validatePasswordStrength } from "@/lib/vault/key-derivation";

export const Route = createFileRoute("/impostazioni/vault/password")({
  head: () => ({
    meta: [
      { title: "Cambia password — Cantiere PSC" },
      { name: "description", content: "Cambia la password principale del Vault cifrato." },
    ],
  }),
  component: ChangePasswordPage,
});

export function ChangePasswordPage() {
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChanging, setIsChanging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [strength, setStrength] = useState<{ valid: boolean; errors: string[] } | null>(null);

  const handleCurrentPasswordChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setCurrentPassword(e.target.value);
      setError(null);
    },
    []
  );

  const handleNewPasswordChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setNewPassword(value);
      setError(null);
      setStrength(validatePasswordStrength(value));
    },
    []
  );

  const handleConfirmNewPasswordChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setConfirmNewPassword(e.target.value);
      setError(null);
    },
    []
  );

  const togglePasswordVisibility = useCallback((field: string) => {
    if (field === "current") {
      setShowCurrentPassword((prev) => !prev);
    } else if (field === "new") {
      setShowNewPassword((prev) => !prev);
    } else if (field === "confirm") {
      setShowConfirmPassword((prev) => !prev);
    }
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);

      if (!currentPassword) {
        setError("Inserisci la password corrente.");
        return;
      }

      if (!newPassword) {
        setError("Inserisci la nuova password.");
        return;
      }

      if (newPassword !== confirmNewPassword) {
        setError("Le nuove password non coincidono.");
        return;
      }

      const strengthResult = validatePasswordStrength(newPassword);
      if (!strengthResult.valid) {
        setError(strengthResult.errors.join(" "));
        return;
      }

      setIsChanging(true);
      try {
        // La barriera di inizializzazione deve essere completata
        await vaultInitialization.awaitInitialized();

        await vaultService.changePassword({
          currentPassword,
          newPassword,
        });

        toast.success("Password cambiata", {
          description: "La chiave del Vault è stata riprotegita con la nuova password.",
        });
        navigate({ to: "/impostazioni/vault" });
      } catch (err) {
        if (err instanceof VaultError) {
          setError(err.message);
          toast.error("Cambio fallito", { description: err.message });
        } else {
          const msg = err instanceof Error ? err.message : "Errore sconosciuto.";
          setError(msg);
          toast.error("Cambio fallito", { description: msg });
        }
      } finally {
        setIsChanging(false);
      }
    },
    [currentPassword, newPassword, confirmNewPassword, navigate],
  );

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <SonnerToast />

      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link to="/impostazioni/vault" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          ← Torna alla sicurezza
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Cambia password principale</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cambia la password principale</CardTitle>
          <CardDescription>
            La chiave del Vault viene riprotegita con la nuova password senza
            ricifrare i dati esistenti. Questa operazione è veloce e sicura.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {error && (
            <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-destructive text-sm">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlField="current-password">Password corrente</Label>
            <div className="relative">
              <Input
                id="current-password"
                type={showCurrentPassword ? "text" : "password"}
                value={currentPassword}
                onChange={handleCurrentPasswordChange}
                placeholder="Password principale attuale"
                className="w-full pr-10"
              />
              <button
                type="button"
                onClick={() => togglePasswordVisibility("current")}
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-md p-1.5 text-xs text-muted-foreground hover:text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                aria-label="Mostra/nascondi password"
              >
                {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlField="new-password">Nuova password</Label>
            <div className="relative">
              <Input
                id="new-password"
                type={showNewPassword ? "text" : "password"}
                value={newPassword}
                onChange={handleNewPasswordChange}
                placeholder="Almeno 8 caratteri, non solo numeri o solo lettere"
                className="w-full pr-10"
              />
              <button
                type="button"
                onClick={() => togglePasswordVisibility("new")}
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-md p-1.5 text-xs text-muted-foreground hover:text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                aria-label="Mostra/nascondi password"
              >
                {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
            <Label htmlField="confirm-new-password">Conferma nuova password</Label>
            <div className="relative">
              <Input
                id="confirm-new-password"
                type={showConfirmPassword ? "text" : "password"}
                value={confirmNewPassword}
                onChange={handleConfirmNewPasswordChange}
                placeholder="Ripeti la nuova password"
                className="w-full pr-10"
              />
              <button
                type="button"
                onClick={() => togglePasswordVisibility("confirm")}
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-md p-1.5 text-xs text-muted-foreground hover:text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                aria-label="Mostra/nascondi password"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {newPassword !== "" && newPassword !== confirmNewPassword && (
              <span className="text-xs font-medium text-destructive mt-1">
                Le password non coincidono
              </span>
            )}
          </div>

          <div className="rounded-md border bg-muted/50 p-4">
            <div className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Informazioni</div>
            <ul className="text-sm text-muted-foreground space-y-2 list-disc list-inside">
              <li>
                Solo la chiave del Vault viene riprotegita; i dati cifrati
                rimangono invariati.
              </li>
              <li>
                La chiave di recupero esistente rimane valida se usi la stessa
                password di recupero. Se vuoi generare una nuova chiave di
                recupero, usa l'apposita sezione.
              </li>
              <li>
                La vecchia password non funziona più dopo il cambio.
              </li>
            </ul>
          </div>
        </CardContent>

        <CardFooter>
          <Button
            type="submit"
            onClick={handleSubmit}
            loading={isChanging}
            disabled={
              isChanging ||
              !currentPassword ||
              !newPassword ||
              newPassword !== confirmNewPassword ||
              !strength?.valid
            }
            className="w-full"
          >
            {isChanging ? "Cambio in corso…" : "Cambia password"}
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
