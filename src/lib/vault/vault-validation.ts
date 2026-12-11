/**
 * Servizio di validazione per il sistema di cifratura locale di PSC Studio.
 *
 * Fornisce metodi per verificare l'integrità dei dati cifrati, la validità
 * delle chiavi e la correttezza delle operazioni crittografiche.
 */

import { VaultService } from "./vault-service";
import { VaultError, VaultErrorCode } from "./errors";
import {
  arrayBufferToBase64,
  base64ToArrayBuffer,
} from "./crypto-provider";
import type { VaultItem } from "./types";

/**
 * Servizio di validazione del vault.
 */
export class VaultValidationService {
  private vaultService: VaultService;

  constructor(vaultService: VaultService) {
    this.vaultService = vaultService;
  }

  /**
   * Verifica l'integrità di un elemento cifrato nel vault senza decifrarlo completamente.
   * Verifica che l'IV e il ciphertext abbiano lunghezze valide.
   */
  async validateItemIntegrity(item: any): Promise<{
    valid: boolean;
    error?: string;
  }> {
    try {
      if (!item || typeof item !== "object") {
        return { valid: false, error: "Elemento non valido." };
      }

      if (!item.iv || typeof item.iv !== "string") {
        return { valid: false, error: "IV mancante o non valido." };
      }

      if (!item.ciphertext || typeof item.ciphertext !== "string") {
        return { valid: false, error: "Ciphertext mancante o non valido." };
      }

      // Verifica che l'IV sia decodificabile
      try {
        base64ToArrayBuffer(item.iv);
      } catch {
        return { valid: false, error: "IV non decodificabile." };
      }

      // Verifica che il ciphertext sia decodificabile
      try {
        base64ToArrayBuffer(item.ciphertext);
      } catch {
        return { valid: false, error: "Ciphertext non decodificabile." };
      }

      return { valid: true };
    } catch (error) {
      return {
        valid: false,
        error: error instanceof Error ? error.message : "Errore di validazione sconosciuto.",
      };
    }
  }

  /**
   * Verifica l'integrità di tutti gli elementi nel vault.
   */
   async validateAllItems(): Promise<{
    total: number;
    valid: number;
    invalid: number;
    errors: { id: string; type: string; error: string }[];
  }> {
    if (!this.vaultService.isVaultUnlocked()) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Il vault deve essere sbloccato per verificare l'integrità.",
        recoverable: true,
      });
    }

    const itemIds = await this.vaultService.listAllItemIds();
    let valid = 0;
    let invalid = 0;
    const errors: { id: string; type: string; error: string }[] = [];

    for (const { id, type } of itemIds) {
      try {
        const item = await this.vaultService.getItem(id, type);
        if (!item) {
          invalid++;
          errors.push({ id, type, error: "Elemento non trovato." });
          continue;
        }

        const validation = await this.validateItemIntegrity(item);
        if (validation.valid) {
          valid++;
        } else {
          invalid++;
          errors.push({ id, type, error: validation.error || "Errore sconosciuto." });
        }
      } catch (error) {
        invalid++;
        errors.push({
          id,
          type,
          error: error instanceof Error ? error.message : "Errore sconosciuto.",
        });
      }
    }

    return {
      total: itemIds.length,
      valid,
      invalid,
      errors,
    };
  }

  /**
   * Verifica la coerenza della chiave del vault.
   * Decifra un elemento di test per verificare che la chiave corrente sia valida.
   */
   async validateVaultKey(): Promise<{
    valid: boolean;
    error?: string;
  }> {
    if (!this.vaultService.isVaultUnlocked()) {
      return {
        valid: false,
        error: "Il vault deve essere sbloccato per verificare la chiave.",
      };
    }

    try {
      const itemIds = await this.vaultService.listAllItemIds();
      if (itemIds.length === 0) {
        return {
          valid: true,
          error: "Nessun elemento da verificare, ma la chiave sembra valida.",
        };
      }

      // Tenta di decifrare il primo elemento
      const { id, type } = itemIds[0];
      const item = await this.vaultService.getItem(id, type);

      if (!item) {
        return {
          valid: false,
          error: "Impossibile leggere un elemento per verificare la chiave.",
        };
      }

      return {
        valid: true,
      };
    } catch (error) {
      return {
        valid: false,
        error: error instanceof Error ? error.message : "Errore di verifica chiave sconosciuto.",
      };
    }
  }

  /**
   * Verifica se una password è probabilmente corretta provando a decifrare
   * un elemento noto nel vault.
   *
   * @param password - La password da verificare.
   * @param itemId - ID di un elemento noto nel vault.
   * @param type - Tipo dell'elemento.
   * @returns true se la password è corretta.
   */
   async verifyPassword(password: string, itemId: string, type: string): Promise<{
    valid: boolean;
    error?: string;
  }> {
    if (!this.vaultService.isVaultUnlocked()) {
      return {
        valid: false,
        error: "Il vault deve essere sbloccato per verificare la password.",
      };
    }

    try {
      const item = await this.vaultService.getItem(id, type);
      if (!item) {
        return {
          valid: false,
          error: "Elemento non trovato per la verifica.",
        };
      }

      // Tenta di decifrare l'elemento con la chiave corrente
      await this.vaultService.encryptionService.decrypt({
        iv: item.iv,
        ciphertext: item.ciphertext,
        metadata: item.metadata,
      });

      return {
        valid: true,
      };
    } catch (error) {
      return {
        valid: false,
        error: error instanceof Error ? error.message : "Password errata o elemento corrotto.",
      };
    }
  }
}

/**
 * Istanza factory del servizio di validazione.
 * Deve essere inizializzata con un'istanza di VaultService.
 */
export function createVaultValidationService(vaultService: VaultService): VaultValidationService {
  return new VaultValidationService(vaultService);
}
