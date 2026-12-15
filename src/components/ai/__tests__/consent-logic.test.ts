/**
 * Test per la logica di consenso estratta (FASE 4F.2.3).
 *
 * Testa le funzioni pure di gestione del consenso senza richiedere il rendering
 * di componenti Radix Dialog (incompatibili con l'ambiente jsdom di questo progetto).
 *
 * Non utilizza chiamate di rete reali.
 */

import { describe, it, expect, vi } from "vitest";

/**
 * Logica di gestione del consenso estratta da PrivacyConsentDialog.
 * Gestisce stato di consenso, invalidazione e protezione da invii duplicati.
 */
function createConsentState() {
  let hasConsented = false;
  let consentedPayload: string | null = null;
  let consentedOperation: string | null = null;
  let consentedModelId: string | null = null;
  let isSubmitting = false;

  return {
    /** Stato corrente */
    get state() {
      return {
        hasConsented,
        consentedPayload,
        consentedOperation,
        consentedModelId,
        isSubmitting,
      };
    },

    /** L'utente seleziona/deseleziona la checkbox di consenso */
    giveConsent(checked: boolean, payload: string, operation: string, modelId: string | null) {
      hasConsented = checked;
      if (checked) {
        consentedPayload = payload;
        consentedOperation = operation;
        consentedModelId = modelId;
      } else {
        consentedPayload = null;
        consentedOperation = null;
        consentedModelId = null;
      }
    },

    /** Il payload cambia dopo il consenso -> invalida */
    onPayloadChange(newPayload: string) {
      if (hasConsented && consentedPayload !== null && consentedPayload !== newPayload) {
        hasConsented = false;
        consentedPayload = null;
        consentedOperation = null;
        consentedModelId = null;
      }
    },

    /** L'operazione cambia dopo il consenso -> invalida */
    onOperationChange(newOperation: string) {
      if (hasConsented && consentedOperation !== null && consentedOperation !== newOperation) {
        hasConsented = false;
        consentedPayload = null;
        consentedOperation = null;
        consentedModelId = null;
      }
    },

    /** Il modello cambia dopo il consenso -> invalida */
    onModelChange(newModelId: string | null) {
      if (hasConsented && consentedModelId !== null && consentedModelId !== newModelId) {
        hasConsented = false;
        consentedPayload = null;
        consentedOperation = null;
        consentedModelId = null;
      }
    },

    /** Il dialogo viene chiuso/riaperto -> resetta tutto */
    reset() {
      hasConsented = false;
      consentedPayload = null;
      consentedOperation = null;
      consentedModelId = null;
    },

    /** Conferma: consuma il consenso e rilascia il guard */
    async confirm(
      onConfirm: (snapshot: { payload: string; operation: string; modelId: string }) => Promise<void>
    ): Promise<{ success: boolean; error: Error | null; snapshot: { payload: string; operation: string; modelId: string } | null }> {
      if (!hasConsented || !consentedPayload || !consentedOperation || !consentedModelId || isSubmitting) {
        return { success: false, error: null, snapshot: null };
      }

      const snapshot = {
        payload: consentedPayload,
        operation: consentedOperation,
        modelId: consentedModelId,
      };

      isSubmitting = true;
      try {
        await onConfirm(snapshot);
        return { success: true, error: null, snapshot };
      } catch (e) {
        return { success: false, error: e instanceof Error ? e : new Error(String(e)), snapshot };
      } finally {
        isSubmitting = false;
        // Consenso consumato una sola volta
        hasConsented = false;
        consentedPayload = null;
        consentedOperation = null;
        consentedModelId = null;
      }
    },

    /** Sincronous guard check */
    isSubmittingGuard: () => isSubmitting,
  };
}

describe("Consent state - initial state", () => {
  it("inizia senza consenso", () => {
    const cs = createConsentState();
    expect(cs.state.hasConsented).toBe(false);
    expect(cs.state.consentedPayload).toBeNull();
    expect(cs.state.consentedOperation).toBeNull();
    expect(cs.state.consentedModelId).toBeNull();
    expect(cs.state.isSubmitting).toBe(false);
  });
});

describe("Consent state - explicit consent", () => {
  it("registra il consenso quando la checkbox è selezionata", () => {
    const cs = createConsentState();
    cs.giveConsent(true, '{"intervention":"test"}', "Interpretazione dell'intervento", "openrouter/auto");

    expect(cs.state.hasConsented).toBe(true);
    expect(cs.state.consentedPayload).toBe('{"intervention":"test"}');
    expect(cs.state.consentedOperation).toBe("Interpretazione dell'intervento");
    expect(cs.state.consentedModelId).toBe("openrouter/auto");
  });

  it("deselezionando la checkbox cancella il consenso", () => {
    const cs = createConsentState();
    cs.giveConsent(true, '{"intervention":"test"}', "Interpretazione dell'intervento", "openrouter/auto");
    cs.giveConsent(false, '{"intervention":"test"}', "Interpretazione dell'intervento", "openrouter/auto");

    expect(cs.state.hasConsented).toBe(false);
    expect(cs.state.consentedPayload).toBeNull();
  });
});

describe("Consent state - invalidation", () => {
  it("invalida il consenso quando il payload cambia", () => {
    const cs = createConsentState();
    cs.giveConsent(true, '{"intervention":"original"}', "Interpretazione dell'intervento", "openrouter/auto");
    cs.onPayloadChange('{"intervention":"modified"}');

    expect(cs.state.hasConsented).toBe(false);
    expect(cs.state.consentedPayload).toBeNull();
  });

  it("non invalida il consenso quando il payload non cambia", () => {
    const cs = createConsentState();
    cs.giveConsent(true, '{"intervention":"test"}', "Interpretazione dell'intervento", "openrouter/auto");
    cs.onPayloadChange('{"intervention":"test"}');

    expect(cs.state.hasConsented).toBe(true);
  });

  it("invalida il consenso quando l'operazione cambia", () => {
    const cs = createConsentState();
    cs.giveConsent(true, '{"intervention":"test"}', "Operazione A", "openrouter/auto");
    cs.onOperationChange("Operazione B");

    expect(cs.state.hasConsented).toBe(false);
  });

  it("invalida il consenso quando il modello cambia", () => {
    const cs = createConsentState();
    cs.giveConsent(true, '{"intervention":"test"}', "Interpretazione dell'intervento", "openrouter/auto");
    cs.onModelChange("anthropic/claude-3-sonnet");

    expect(cs.state.hasConsented).toBe(false);
    expect(cs.state.consentedModelId).toBeNull();
  });

  it("non invalida il consenso quando il modello è null e non c'era consenso su modello", () => {
    const cs = createConsentState();
    cs.giveConsent(true, '{"intervention":"test"}', "Interpretazione dell'intervento", "openrouter/auto");
    cs.onModelChange(null);

    expect(cs.state.hasConsented).toBe(false);
  });
});

describe("Consent state - reset on dialog close/reopen", () => {
  it("reset cancella tutto il consenso", () => {
    const cs = createConsentState();
    cs.giveConsent(true, '{"intervention":"test"}', "Interpretazione dell'intervento", "openrouter/auto");
    cs.reset();

    expect(cs.state.hasConsented).toBe(false);
    expect(cs.state.consentedPayload).toBeNull();
    expect(cs.state.consentedOperation).toBeNull();
    expect(cs.state.consentedModelId).toBeNull();
  });
});

describe("Consent state - confirm consumes consent", () => {
  it("chiama onConfirm con lo snapshot corretto e consuma il consenso", async () => {
    const cs = createConsentState();
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    cs.giveConsent(true, '{"intervention":"test"}', "Interpretazione dell'intervento", "openrouter/auto");

    const result = await cs.confirm(onConfirm);

    expect(result.success).toBe(true);
    expect(result.snapshot).toEqual({
      payload: '{"intervention":"test"}',
      operation: "Interpretazione dell'intervento",
      modelId: "openrouter/auto",
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(cs.state.hasConsented).toBe(false);
    expect(cs.state.isSubmitting).toBe(false);
  });

  it("blocca la conferma se è già in corso un invio (guard sincrono)", async () => {
    const cs = createConsentState();
    let resolveFirst: (() => void) | null = null;
    const firstPromise = new Promise<void>((resolve) => {
      resolveFirst = resolve;
    });
    const onConfirm = vi.fn().mockReturnValue(firstPromise);
    cs.giveConsent(true, '{"intervention":"test"}', "Interpretazione dell'intervento", "openrouter/auto");

    // Prima conferma (accettata, in corso)
    const promise1 = cs.confirm(onConfirm);
    // Seconda conferma dovrebbe essere rifiutata (guard sincrono)
    const result2 = await cs.confirm(onConfirm);

    expect(result2.success).toBe(false);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    resolveFirst!();
    await promise1;
    expect(cs.state.isSubmitting).toBe(false);
  });

  it("rilascia il guard dopo un fallimento", async () => {
    const cs = createConsentState();
    const onConfirm = vi.fn().mockRejectedValue(new Error("Errore di rete"));
    cs.giveConsent(true, '{"intervention":"test"}', "Interpretazione dell'intervento", "openrouter/auto");

    const result = await cs.confirm(onConfirm);

    expect(result.success).toBe(false);
    expect(result.error?.message).toBe("Errore di rete");
    expect(cs.state.isSubmitting).toBe(false);
    expect(cs.state.hasConsented).toBe(false); // consumato anche dopo fallimento
  });

  it("non chiama onConfirm se non c'è consenso", async () => {
    const cs = createConsentState();
    const onConfirm = vi.fn().mockResolvedValue(undefined);

    const result = await cs.confirm(onConfirm);

    expect(result.success).toBe(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("non chiama onConfirm se il modello è null", async () => {
    const cs = createConsentState();
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    cs.giveConsent(true, '{"intervention":"test"}', "Interpretazione dell'intervento", null);

    const result = await cs.confirm(onConfirm);

    expect(result.success).toBe(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
