/**
 * Servizio di backup e ripristino cifrato per PSC Studio.
 *
 * Crea backup cifrati di tutti i dati del vault e permette il ripristino
 * su un altro dispositivo o dopo una reinstallazione.
 *
 * Il backup contiene:
 * - Tutti gli elementi cifrati del vault
 * - La chiave del vault protetta con una chiave derivata dalla password di backup
 * - Metadati di versione e integrità, inclusi IV di wrapping e parametri PBKDF2
 * - Tag di autenticazione HMAC-SHA-256 per i metadati (formato autenticato)
 *
 * Il backup NON contiene:
 * - La password principale in chiaro
 * - La chiave del vault in chiaro
 * - Credenziali WebDAV
 * - Cataloghi JSON pubblici (non personali)
 */

import { VaultService } from "./vault-service";
import { VaultError, VaultErrorCode } from "./errors";
import {
  arrayBufferToBase64,
  base64ToArrayBuffer,
  deriveHmacKeyFromVaultKey,
  computeHmac,
  verifyHmac,
} from "./crypto-provider";
import {
  deriveKeyFromPassword,
} from "./key-derivation";
import { VAULT_IV_LENGTH, VAULT_PBKDF2_ITERATIONS } from "./constants";
import type {
  EncryptedBackup,
  BackupResult,
  RestoreResult,
  VaultItem,
} from "./types";

/**
 * Servizio di backup e ripristino del vault.
 */
export class ArchiveBackupService {
  private vaultService: VaultService;

  constructor(vaultService: VaultService) {
    this.vaultService = vaultService;
  }

  /**
   * Crea un backup cifrato di tutti i dati del vault.
   * Genera una nuova chiave di protezione dalla password di backup e avvolge
   * la chiave del vault con essa. Il backup include un tag HMAC-SHA-256
   * per l'autenticazione crittografica dei metadati.
   *
   * @param password - Password principale per proteggere la chiave del vault nel backup.
   * @returns Il backup cifrato pronto per l'esportazione.
   */
  async createBackup(password: string): Promise<BackupResult> {
    if (!this.vaultService.isVaultUnlocked()) {
      return {
        success: false,
        backup: null,
        error: "Il vault deve essere sbloccato per creare un backup.",
      };
    }

    try {
      // Ottieni la chiave del vault
      const vaultKey = this.vaultService.getVaultKey();
      if (!vaultKey) {
        return {
          success: false,
          backup: null,
          error: "Chiave del vault non disponibile.",
        };
      }

      // Raccoglie tutti gli elementi cifrati dal vault (dati grezzi, non decifrati)
      const items: VaultItem[] = [];
      const itemIds = await this.vaultService.listAllItemIds();
      for (const { id, type } of itemIds) {
        const rawItem = await this.vaultService.getRawItem(id, type);
        if (rawItem) {
          items.push(rawItem);
        }
      }

      // Genera sale e deriva chiave di protezione dalla password di backup
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const protectionKey = await deriveKeyFromPassword(password, salt);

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

      // Deriva chiave HMAC dalla vault key per autenticare i metadati
      const hmacKey = await deriveHmacKeyFromVaultKey(vaultKey);

      // Costruisce payload canonico per l'autenticazione
      // Gli elementi sono ordinati per id per garantire che il payload
      // sia identico tra creazione e verifica.
      // recordIds, recordIvs e recordPayloadDigests devono essere
      // nell'ordine stesso (ordinati per id) altrimenti l'HMAC non coincide.
      const sortedBackupItems = [...items].sort((a, b) => a.id.localeCompare(b.id));

      const metadata: Record<string, unknown> = {
        itemCount: items.length,
        exportedAt: new Date().toISOString(),
        format: "psc-vault-backup-v2",
      };

      const authenticatedPayload = {
        formatVersion: 2,
        vaultFormatVersion: 1,
        createdAt: metadata.exportedAt,
        metadata: metadata,
        salt: arrayBufferToBase64(salt),
        iterations: VAULT_PBKDF2_ITERATIONS,
        wrappedVaultKey: arrayBufferToBase64(wrappedKey),
        wrapIv: arrayBufferToBase64(wrapIv),
        itemCount: items.length,
        recordIds: sortedBackupItems.map((item) => item.id),
        recordIvs: sortedBackupItems.map((item) => item.iv),
        recordPayloadDigests: await Promise.all(
          sortedBackupItems.map(async (item) => {
            const digestBuffer = await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(item.ciphertext)
            );
            return arrayBufferToBase64(digestBuffer);
          })
        ),
      };

      const payloadString = JSON.stringify(authenticatedPayload);
      const payloadBuffer = new TextEncoder().encode(payloadString);
      const metadataAuthTag = await computeHmac(hmacKey, payloadBuffer);

      const backup: EncryptedBackup = {
        id: crypto.randomUUID(),
        formatVersion: 2,
        vaultFormatVersion: 1,
        createdAt: metadata.exportedAt,
        wrappedVaultKey: arrayBufferToBase64(wrappedKey),
        wrapIv: arrayBufferToBase64(wrapIv),
        salt: arrayBufferToBase64(salt),
        iterations: VAULT_PBKDF2_ITERATIONS,
        items,
        metadataAuthTag,
        metadata,
      };

      return {
        success: true,
        backup,
      };
    } catch (error) {
      if (error instanceof VaultError) {
        return {
          success: false,
          backup: null,
          error: error.message,
        };
      }
      return {
        success: false,
        backup: null,
        error: `Impossibile creare il backup: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  /**
   * Ripristina un backup cifrato nel vault.
   *
   * @param backup - Il backup cifrato da ripristinare.
   * @param password - Password principale per decifrare la chiave del vault nel backup.
   * @returns Risultato del ripristino.
   */
  async restoreBackup(backup: EncryptedBackup, password: string): Promise<RestoreResult> {
    if (this.vaultService.isVaultUnlocked()) {
      return {
        success: false,
        error: "Il vault deve essere bloccato prima di ripristinare un backup.",
      };
    }

    // Delega al VaultService che gestisce il ripristino crash-safe
    // con staging area, versioned namespaces e restore journal.
    return this.vaultService.restoreBackup(backup, password);
  }

  /**
   * Verifica l'integrità di un backup cifrato senza ripristinarlo.
   *
   * Per i backup in formato autenticato (formatVersion: 2), verifica
   * il tag HMAC-SHA-256 dei metadati e dei record.
   * Per i backup legacy (formatVersion: 1), verifica l'hash SHA-256
   * se presente (non fornisce autenticazione crittografica).
   *
   * @param backup - Il backup da verificare.
   * @param password - Password principale per verificare la chiave del vault.
   * @returns Risultato della verifica.
   */
  async verifyBackup(
    backup: EncryptedBackup,
    password: string
  ): Promise<{
    valid: boolean;
    itemCount: number;
    error?: string;
  }> {
    try {
      // Valida la struttura
      if (!backup || !backup.wrappedVaultKey || !backup.wrapIv || !backup.salt) {
        return {
          valid: false,
          itemCount: 0,
          error: "Il backup è mancante di campi obbligatori.",
        };
      }

      // Valida la versione del formato
      if (backup.formatVersion !== 1 && backup.formatVersion !== 2) {
        return {
          valid: false,
          itemCount: 0,
          error: `Versione del formato di backup non supportata: ${backup.formatVersion}.`,
        };
      }

      if (backup.formatVersion === 2) {
        // Formato autenticato: verifica HMAC-SHA-256
        if (!backup.metadataAuthTag) {
          return {
            valid: false,
            itemCount: 0,
            error: "Il backup autenticato manca del tag di autenticazione.",
          };
        }

        // Deriva la chiave di protezione per ottenere la vault key
        const salt = base64ToArrayBuffer(backup.salt);
        const protectionKey = await deriveKeyFromPassword(
          password,
          salt,
          backup.iterations || VAULT_PBKDF2_ITERATIONS
        );

        // Decifra la chiave del vault per derivare la chiave HMAC
        const wrappedKeyBuffer = base64ToArrayBuffer(backup.wrappedVaultKey);
        const wrapIv = base64ToArrayBuffer(backup.wrapIv);
        const vaultKey = await crypto.subtle.unwrapKey(
          "raw",
          wrappedKeyBuffer,
          protectionKey,
          { name: "AES-GCM", iv: wrapIv },
          { name: "AES-GCM", length: 256 },
          true,
          ["encrypt", "decrypt"]
        );

        // Deriva chiave HMAC e verifica il tag
        const hmacKey = await deriveHmacKeyFromVaultKey(vaultKey);

        // Costruisci payload di autenticazione (deve corrispondere esattamente a createBackup)
        // Gli elementi sono ordinati per id. recordIds, recordIvs e
        // recordPayloadDigests devono condividere lo stesso ordine,
        // altrimenti l'HMAC non coincide con quello calcolato durante createBackup.
        const sortedBackupItems = [...backup.items].sort((a, b) =>
          a.id.localeCompare(b.id)
        );
        const authenticatedPayload = {
          formatVersion: backup.formatVersion,
          vaultFormatVersion: backup.vaultFormatVersion,
          createdAt: backup.createdAt,
          metadata: backup.metadata,
          salt: backup.salt,
          iterations: backup.iterations,
          wrappedVaultKey: backup.wrappedVaultKey,
          wrapIv: backup.wrapIv,
          itemCount: backup.items.length,
          recordIds: sortedBackupItems.map((item) => item.id),
          recordIvs: sortedBackupItems.map((item) => item.iv),
          recordPayloadDigests: await Promise.all(
            sortedBackupItems.map(async (item) => {
              const digestBuffer = await crypto.subtle.digest(
                "SHA-256",
                new TextEncoder().encode(item.ciphertext)
              );
              return arrayBufferToBase64(digestBuffer);
            })
          ),
        };
        const payloadString = JSON.stringify(authenticatedPayload);
        const payloadBuffer = new TextEncoder().encode(payloadString);
        const hmacValid = await verifyHmac(hmacKey, payloadBuffer, backup.metadataAuthTag);
        if (!hmacValid) {
          return {
            valid: false,
            itemCount: 0,
            error: "Il tag di autenticazione dei metadati non è valido.",
          };
        }

        // Tenta di decifrare ogni elemento con la chiave recuperata
        let verifiedItems = 0;
        for (const item of backup.items) {
          try {
            const ivBuffer = base64ToArrayBuffer(item.iv);
            const ciphertextBuffer = base64ToArrayBuffer(item.ciphertext);
            await crypto.subtle.decrypt(
              { name: "AES-GCM", iv: ivBuffer },
              vaultKey,
              ciphertextBuffer
            );
            verifiedItems++;
          } catch {
            // Item non decifrabile
          }
        }

        return {
          valid: verifiedItems === backup.items.length,
          itemCount: verifiedItems,
        };
      } else {
        // Formato legacy: verifica hash SHA-256 se presente
        if (backup.metadataIntegrityHash) {
          const metadataBuffer = new TextEncoder().encode(JSON.stringify(backup.metadata));
          const metadataHashBuffer = await crypto.subtle.digest("SHA-256", metadataBuffer);
          const expectedHash = arrayBufferToBase64(metadataHashBuffer);
          if (expectedHash !== backup.metadataIntegrityHash) {
            return {
              valid: false,
              itemCount: 0,
              error: "L'integrità dei metadati del backup legacy è compromessa.",
            };
          }
        }

        // Deriva chiave di protezione e tenta unwrap della vault key
        const salt = base64ToArrayBuffer(backup.salt);
        const protectionKey = await deriveKeyFromPassword(
          password,
          salt,
          backup.iterations || VAULT_PBKDF2_ITERATIONS
        );

        const wrappedKeyBuffer = base64ToArrayBuffer(backup.wrappedVaultKey);
        const wrapIv = base64ToArrayBuffer(backup.wrapIv);
        const vaultKey = await crypto.subtle.unwrapKey(
          "raw",
          wrappedKeyBuffer,
          protectionKey,
          { name: "AES-GCM", iv: wrapIv },
          { name: "AES-GCM", length: 256 },
          true,
          ["encrypt", "decrypt"]
        );

        // Tenta di decifrare ogni elemento
        let verifiedItems = 0;
        for (const item of backup.items) {
          try {
            const ivBuffer = base64ToArrayBuffer(item.iv);
            const ciphertextBuffer = base64ToArrayBuffer(item.ciphertext);
            await crypto.subtle.decrypt(
              { name: "AES-GCM", iv: ivBuffer },
              vaultKey,
              ciphertextBuffer
            );
            verifiedItems++;
          } catch {
            // Item non decifrabile
          }
        }

        return {
          valid: verifiedItems === backup.items.length,
          itemCount: verifiedItems,
        };
      }
    } catch (error) {
      return {
        valid: false,
        itemCount: 0,
        error: error instanceof Error ? error.message : "Verifica fallita.",
      };
    }
  }
}

/**
 * Istanza factory del servizio di backup.
 * Deve essere inizializzata con un'istanza di VaultService.
 */
export function createArchiveBackupService(vaultService: VaultService): ArchiveBackupService {
  return new ArchiveBackupService(vaultService);
}