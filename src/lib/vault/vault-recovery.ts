/**
 * Servizio di recupero chiave di emergenza per PSC Studio.
 *
 * La chiave di recupero permette di accedere ai dati cifrati anche se la
 * password principale è stata dimenticata. Viene generata localmente e
 * non viene mai trasmessa a server esterni.
 */

import { VaultService } from "./vault-service";
import { VaultError, VaultErrorCode } from "./errors";
import {
  arrayBufferToBase64,
  base64ToArrayBuffer,
} from "./crypto-provider";
import {
  deriveKeyFromPassword,
  generateSalt,
} from "./key-derivation";
import { VAULT_IV_LENGTH, VAULT_PBKDF2_ITERATIONS } from "./constants";
import type { RecoveryKey } from "./types";

/**
 * Servizio di recupero chiave per il vault.
 */
export class VaultRecoveryService {
  private vaultService: VaultService;

  constructor(vaultService: VaultService) {
    this.vaultService = vaultService;
  }

  /**
   * Genera una chiave di recupero per il vault corrente.
   *
   * La chiave di recupero è una copia della chiave del vault cifrata con
   * una chiave derivata da una password di recupero separata dalla
   * password principale.
   *
   * @param recoveryPassword - Password per la chiave di recupero.
   * @returns La chiave di recupero cifrata, pronta per essere salvata dall'utente.
   * @throws VaultError se il vault non è sbloccato o la password è debole.
   */
  async generateRecoveryKey(recoveryPassword: string): Promise<RecoveryKey> {
    if (!this.vaultService.isVaultUnlocked()) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Il vault deve essere sbloccato per generare una chiave di recupero.",
        recoverable: true,
      });
    }

    // Valida la password di recupero
    const strength = this.validateRecoveryPassword(recoveryPassword);
    if (!strength.valid) {
      throw new VaultError({
        code: VaultErrorCode.passwordTooWeak,
        message: `La chiave di recupero è troppo debole: ${strength.errors.join(", ")}`,
        recoverable: true,
      });
    }

    // Genera sale e deriva chiave di protezione
    const salt = generateSalt();
    const protectionKey = await deriveKeyFromPassword(recoveryPassword, salt);

    // Ottieni la chiave del vault
    const vaultKey = this.vaultService.getVaultKey();
    if (!vaultKey) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Chiave del vault non disponibile.",
        recoverable: true,
      });
    }

    // Genera IV casuale per il wrapping e persistilo
    const wrapIv = crypto.getRandomValues(new Uint8Array(VAULT_IV_LENGTH));
    const wrappedKey = await crypto.subtle.wrapKey(
      "raw",
      vaultKey,
      protectionKey,
      {
        name: "AES-GCM",
        iv: wrapIv,
      }
    );

    return {
      id: crypto.randomUUID(),
      wrappedVaultKey: arrayBufferToBase64(wrappedKey),
      salt: arrayBufferToBase64(salt),
      wrapIv: arrayBufferToBase64(wrapIv),
      createdAt: new Date().toISOString(),
      formatVersion: 1,
    };
  }

  /**
   * Verifica se una chiave di recupero è valida per il vault corrente.
   *
   * @param recoveryKey - La chiave di recupero da verificare.
   * @param recoveryPassword - La password di recupero.
   * @returns true se la chiave è valida e può essere usata per il ripristino.
   */
  async verifyRecoveryKey(
    recoveryKey: RecoveryKey,
    recoveryPassword: string
  ): Promise<boolean> {
    if (!this.vaultService.isVaultUnlocked()) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Il vault deve essere sbloccato per verificare la chiave di recupero.",
        recoverable: true,
      });
    }

    try {
      // Valida la struttura della chiave di recupero
      if (!recoveryKey.wrappedVaultKey || !recoveryKey.wrapIv || !recoveryKey.salt) {
        return false;
      }

      // Deriva la chiave di protezione usando il sale memorizzato
      const salt = base64ToArrayBuffer(recoveryKey.salt);
      const protectionKey = await deriveKeyFromPassword(recoveryPassword, salt);

      // Tenta di decifrare la chiave del vault usando l'IV persistito
      const wrappedKeyBuffer = base64ToArrayBuffer(recoveryKey.wrappedVaultKey);
      const wrapIv = base64ToArrayBuffer(recoveryKey.wrapIv);
      await crypto.subtle.unwrapKey(
        "raw",
        wrappedKeyBuffer,
        protectionKey,
        {
          name: "AES-GCM",
          iv: wrapIv,
        },
        { name: "AES-GCM", length: 256 },
        true,
        ["encrypt", "decrypt"]
      );

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Ripristina la chiave del vault usando una chiave di recupero.
   *
   * @param recoveryKey - La chiave di recupero cifrata.
   * @param recoveryPassword - La password di recupero.
   * @returns Risultato del ripristino.
   */
  async restoreWithRecoveryKey(
    recoveryKey: RecoveryKey,
    recoveryPassword: string
  ): Promise<{ success: boolean; error?: string }> {
    if (this.vaultService.isVaultUnlocked()) {
      return {
        success: false,
        error: "Il vault deve essere bloccato prima di ripristinare con una chiave di recupero.",
      };
    }

    try {
      // Esegui recupero da interruzioni precedenti prima del ripristino
      await this.vaultService.initialize();

      // Valida la struttura della chiave di recupero
      if (!recoveryKey.wrappedVaultKey || !recoveryKey.wrapIv || !recoveryKey.salt) {
        return {
          success: false,
          error: "La chiave di recupero è mancante di campi obbligatori.",
        };
      }

      // Deriva la chiave di protezione usando il sale memorizzato
      const salt = base64ToArrayBuffer(recoveryKey.salt);
      const protectionKey = await deriveKeyFromPassword(recoveryPassword, salt);

      // Decifra la chiave del vault usando l'IV persistito
      const wrappedKeyBuffer = base64ToArrayBuffer(recoveryKey.wrappedVaultKey);
      const wrapIv = base64ToArrayBuffer(recoveryKey.wrapIv);
      const vaultKey = await crypto.subtle.unwrapKey(
        "raw",
        wrappedKeyBuffer,
        protectionKey,
        {
          name: "AES-GCM",
          iv: wrapIv,
        },
        { name: "AES-GCM", length: 256 },
        true,
        ["encrypt", "decrypt"]
      );

      // Inizializza il servizio vault con la chiave recuperata tramite API pubblica
      const recoveryPasswordHash = await this.hashRecoveryPassword(recoveryPassword);
      await this.vaultService.initializeWithKey(vaultKey, recoveryKey.id, recoveryPasswordHash);

      return {
        success: true,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Impossibile ripristinare con la chiave di recupero.",
      };
    }
  }

  /**
   * Verifica la complessità della password di recupero.
   */
  private validateRecoveryPassword(password: string): {
    valid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];

    if (!password || password.length < 8) {
      errors.push("La chiave di recupero deve contenere almeno 8 caratteri.");
    }

    if (password.length > 128) {
      errors.push("La chiave di recupero non deve superare 128 caratteri.");
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Calcola l'hash SHA-256 della password di recupero per memorizzazione.
   */
  private async hashRecoveryPassword(password: string): Promise<string> {
    const { hashPassword } = await import("./key-derivation");
    return hashPassword(password);
  }
}

/**
 * Istanza factory del servizio di recupero.
 * Deve essere inizializzata con un'istanza di VaultService.
 */
export function createVaultRecoveryService(vaultService: VaultService): VaultRecoveryService {
  return new VaultRecoveryService(vaultService);
}
