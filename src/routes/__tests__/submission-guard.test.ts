/**
 * Test per la protezione da invii duplicati a livello di route (FASE 4F.2.3).
 *
 * Testa il guard sincrono basato su useRef senza richiedere rendering di componenti.
 * Riproduce esattamente il pattern usato in handlePrivacyConfirm di ai-assistant.tsx.
 *
 * Non utilizza chiamate di rete reali.
 */

import { describe, it, expect, vi } from "vitest";

/**
 * Crea un guard di invio sincrono che replica il pattern di handlePrivacyConfirm.
 * Il guard è basato su un flag mutabile (useRef), non su stato React.
 */
function createSubmissionGuard() {
  let isSubmittingRef = false;
  let attempts = 0;
  let lastError: string | null = null;
  let isSubmitting = false;

  return {
    /** Tentativo di invio: restituisce true se accettato, false se rifiutato */
    attempt: async (action: () => Promise<void>): Promise<{ accepted: boolean }> => {
      if (isSubmittingRef) {
        return { accepted: false };
      }
      isSubmittingRef = true;
      isSubmitting = true;
      attempts += 1;
      lastError = null;

      try {
        await action();
        return { accepted: true };
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
        return { accepted: false };
      } finally {
        isSubmittingRef = false;
        isSubmitting = false;
      }
    },

    get state() {
      return { isSubmittingRef, attempts, lastError, isSubmitting };
    },
  };
}

describe("Submission guard - synchronous duplicate prevention", () => {
  it("prima sottomissione accettata", async () => {
    const guard = createSubmissionGuard();
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    const result = await guard.attempt(onSubmit);

    expect(result.accepted).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(guard.state.attempts).toBe(1);
  });

  it("seconda sottomissione sincronica rifiutata", async () => {
    const guard = createSubmissionGuard();
    let resolveFirst: (() => void) | null = null;
    const firstPromise = new Promise<void>((resolve) => {
      resolveFirst = resolve;
    });
    const onSubmit = vi.fn().mockReturnValue(firstPromise);

    // Primo tentativo (accettato, ma non ancora risolto)
    const promise1 = guard.attempt(onSubmit);
    // Secondo tentativo concorrente mentre il primo è in corso
    const result2 = await guard.attempt(onSubmit);

    expect(result2.accepted).toBe(false);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(guard.state.attempts).toBe(1);

    resolveFirst!();
    await promise1;
  });

  it("guard rilasciato dopo successo", async () => {
    const guard = createSubmissionGuard();
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    await guard.attempt(onSubmit);

    expect(guard.state.isSubmittingRef).toBe(false);
    expect(guard.state.isSubmitting).toBe(false);

    // Nuova sottomissione dovrebbe essere accettata
    const result2 = await guard.attempt(onSubmit);
    expect(result2.accepted).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("guard rilasciato dopo fallimento", async () => {
    const guard = createSubmissionGuard();
    const onSubmit = vi.fn().mockRejectedValue(new Error("Rete caduta"));

    const result = await guard.attempt(onSubmit);

    expect(result.accepted).toBe(false);
    expect(guard.state.lastError).toBe("Rete caduta");
    expect(guard.state.isSubmittingRef).toBe(false);
    expect(guard.state.isSubmitting).toBe(false);

    // Dopo il fallimento, una nuova sottomissione dovrebbe essere accettata
    const onSubmit2 = vi.fn().mockResolvedValue(undefined);
    const result2 = await guard.attempt(onSubmit2);
    expect(result2.accepted).toBe(true);
    expect(onSubmit2).toHaveBeenCalledTimes(1);
  });

  it("nessuna lock permanente dopo eccezione sincrona", async () => {
    const guard = createSubmissionGuard();
    const onSubmit = vi.fn().mockImplementation(() => {
      throw new Error("Eccezione sincrona");
    });

    const result = await guard.attempt(onSubmit);

    expect(result.accepted).toBe(false);
    expect(guard.state.lastError).toBe("Eccezione sincrona");
    expect(guard.state.isSubmittingRef).toBe(false);

    // Il guard è rilasciato, una nuova sottomissione è possibile
    const onSubmit2 = vi.fn().mockResolvedValue(undefined);
    const result2 = await guard.attempt(onSubmit2);
    expect(result2.accepted).toBe(true);
  });

  it("nuova sottomissione indipendente dopo completamento", async () => {
    const guard = createSubmissionGuard();
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    await guard.attempt(onSubmit);
    await guard.attempt(onSubmit);
    await guard.attempt(onSubmit);

    expect(onSubmit).toHaveBeenCalledTimes(3);
    expect(guard.state.attempts).toBe(3);
  });
});
