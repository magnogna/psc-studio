/**
 * Servizio di cifratura e decifratura per il vault di OpenPSC Studio.
 *
 * Utilizza AES-GCM a 256 bit con IV casuale per ogni operazione.
 * Ogni elemento è cifrato individualmente con la vault key.
 *
 * Non espone mai la chiave in chiaro all'esterno del modulo.
 */

import {
  computeSHA256,
  encodeUtf8,
  verifySHA256,
} from "../archives/archive-integrity";
import {
  deriveKeyFromPassword,
  generateSalt,
  hashPassword,
  validatePasswordStrength,
} from "./key-derivation";
import {
  arrayBufferToBase64,
  base64ToArrayBuffer,
} from "./crypto-provider";
import { VAULT_IV_LENGTH } from "./constants";
import { VaultError, VaultErrorCode } from "./errors";
import type {
  VaultItem,
  VaultItemMetadata,
} from "./types";

/**
 * Versione del formato di cifratura degli elementi.
 */
export const ENCRYPTION_FORMAT_VERSION = 1;

/**
 * Servizio di cifratura e decifratura.
 */
export class EncryptionService {
  private encryptionKey: CryptoKey | null = null;
  private isInitialized: boolean = false;

  /**
   * Inizializza il servizio con una chiave di cifratura.
   * La chiave deve essere fornita già derivata dalla password.
   */
  async init(key: CryptoKey): Promise<void> {
    this.encryptionKey = key;
    this.isInitialized = true;
  }

  /**
   * De-inizializza il servizio, rimuovendo la chiave di cifratura dalla memoria.
   * Usato quando il vault viene bloccato.
   */
  deinit(): void {
    this.encryptionKey = null;
    this.isInitialized = false;
  }

  /**
   * Verifica se il servizio è stato inizializzato.
   */
  isInitializedReady(): boolean {
    return this.isInitialized && this.encryptionKey !== null;
  }

  /**
   * Cifra un oggetto JSON e restituisce i dati cifrati pronti per la memorizzazione.
   *
   * @param data - Dati da cifrare (oggetto JSON serializzabile).
   * @param metadata - Metadati non sensibili da associare all'elemento.
   * @returns Oggetto cifrato pronto per la memorizzazione nel vault.
   * @throws VaultError se il servizio non è inizializzato o la cifratura fallisce.
   */
  async encrypt<T = unknown>(
    data: T,
    metadata: VaultItemMetadata = {}
  ): Promise<Omit<VaultItem, "id">> {
    if (!this.isInitializedReady()) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Il servizio di cifratura non è inizializzato. Sblocca il vault prima di cifrare i dati.",
        recoverable: true,
      });
    }

    try {
      // Serializza i dati in JSON
      const plaintext = JSON.stringify(data);
      const plaintextBuffer = encodeUtf8(plaintext);

      // Genera IV casuale
      const iv = crypto.getRandomValues(new Uint8Array(VAULT_IV_LENGTH));

      // Cifra con AES-GCM
      const ciphertextBuffer = await crypto.subtle.encrypt(
        {
          name: "AES-GCM",
          iv,
        },
        this.encryptionKey!,
        plaintextBuffer
      );

      // Calcola hash di integrità del plaintext (per verifica separata se necessario)
      const integrityHash = await computeSHA256(plaintextBuffer);

      return {
        iv: arrayBufferToBase64(iv),
        ciphertext: arrayBufferToBase64(ciphertextBuffer),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        metadata: {
          originalSize: plaintextBuffer.byteLength,
          mimeType: "application/json",
          ...metadata,
        },
        integrityHash: arrayBufferToBase64(integrityHash),
      };
    } catch (error) {
      if (error instanceof VaultError) {
        throw error;
      }
      throw new VaultError({
        code: VaultErrorCode.decryptionFailed,
        message: "Impossibile cifrare i dati.",
        recoverable: false,
        cause: error,
      });
    }
  }

  /**
   * Decifra dati cifrati e restituisce l'oggetto JSON originale.
   *
   * @param encryptedData - Dati cifrati da decifrare.
   * @returns Oggetto JSON decifrato.
   * @throws VaultError se la decifratura fallisce o l'integrità è compromessa.
   */
  async decrypt<T = unknown>(
    encryptedData: {
      iv: string;
      ciphertext: string;
      integrityHash?: string;
      metadata?: VaultItemMetadata;
    }
  ): Promise<T> {
    if (!this.isInitializedReady()) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Il servizio di cifratura non è inizializzato. Sblocca il vault prima di decifrare i dati.",
        recoverable: true,
      });
    }

    try {
      const ivBuffer = base64ToArrayBuffer(encryptedData.iv);
      const ciphertextBuffer = base64ToArrayBuffer(encryptedData.ciphertext);

      const plaintextBuffer = await crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: ivBuffer,
        },
        this.encryptionKey!,
        ciphertextBuffer
      );

      const plaintext = new TextDecoder().decode(plaintextBuffer);
      const parsed = JSON.parse(plaintext) as T;

      // Verifica integrità se l'hash è presente
      if (encryptedData.integrityHash) {
        const computedHash = await computeSHA256(plaintextBuffer);
        const computedHashB64 = arrayBufferToBase64(computedHash);
        if (computedHashB64 !== encryptedData.integrityHash) {
          throw new VaultError({
            code: VaultErrorCode.integrityCheckFailed,
            message: "L'integrità dei dati cifrati è compromessa. I dati potrebbero essere stati alterati.",
            recoverable: false,
          });
        }
      }

      return parsed;
    } catch (error) {
      if (error instanceof VaultError) {
        throw error;
      }
      throw new VaultError({
        code: VaultErrorCode.decryptionFailed,
        message: "Impossibile decifrare i dati. La chiave potrebbe non essere corretta o i dati potrebbero essere corrotti.",
        recoverable: true,
        cause: error,
      });
    }
  }

  /**
   * Cambia la chiave di cifratura senza ricifrare i dati esistenti.
   * Usato per il cambio password: la vault key viene riprotegita con la nuova
   * chiave derivata, i dati rimangono cifrati con la stessa vault key.
   *
   * @param newKey - Nuova chiave di cifratura.
   */
  async rotateKey(newKey: CryptoKey): Promise<void> {
    if (!this.isInitializedReady()) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Impossibile cambiare la chiave: il servizio non è inizializzato.",
        recoverable: false,
      });
    }

    this.encryptionKey = newKey;
  }

  /**
   * Verifica se una stringa base64 è valida.
   */
  static isValidBase64(input: string): boolean {
    try {
      return base64ToArrayBuffer(input).byteLength > 0;
    } catch {
      return false;
    }
  }

  /**
   * Crea una chiave cifrata (wrapped) per il trasporto sicuro della vault key.
   * La chiave derivata dalla password cifrata la vault key.
   */
  static async wrapKey(
    wrappingKey: CryptoKey,
    keyToWrap: CryptoKey
  ): Promise<ArrayBuffer> {
    return crypto.subtle.wrapKey(
      "raw",
      keyToWrap,
      wrappingKey,
      {
        name: "AES-GCM",
        iv: crypto.getRandomValues(new Uint8Array(VAULT_IV_LENGTH)),
      }
    );
  }

  /**
   * Decifra (unwraps) una chiave cifrata.
   */
  static async unwrapKey(
    wrappingKey: CryptoKey,
    wrappedKey: ArrayBuffer
  ): Promise<CryptoKey> {
    return crypto.subtle.unwrapKey(
      "raw",
      wrappedKey,
      wrappingKey,
      {
        name: "AES-GCM",
        iv: crypto.getRandomValues(new Uint8Array(VAULT_IV_LENGTH)),
      },
      { name: "AES-GCM", length: VAULT_KEY_LENGTH },
      true,
      ["encrypt", "decrypt"]
    );
  }
}
