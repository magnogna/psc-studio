/**
 * Servizio di inizializzazione del vault all'avvio dell'applicazione.
 *
 * Fornisce una barriera di inizializzazione centralizzata e asincrona:
 * tutte le chiamate condividono la stessa operazione di recupero e
 * nessun dato del vault è accessibile prima che il recupero sia completato.
 *
 * Questa classe incapsula l'istanza singleton di VaultService e espone
 * un'API dedicata per il ciclo di inizializzazione all'avvio.
 */
import { VaultService, vaultService } from "./vault-service";
import { VaultError, VaultErrorCode } from "./errors";

/**
 * Servizio di inizializzazione del vault.
 * Gestisce il recupero da interruzioni di ripristino all'avvio e
 * espone una barriera che blocca l'accesso ai dati del vault fino a
 * che l'inizializzazione non è completata.
 */
export class VaultInitializationService {
  private vaultService: VaultService;

  constructor(vaultService: VaultService) {
    this.vaultService = vaultService;
  }

  /**
   * Inizializza il vault all'avvio dell'applicazione.
   * Esegue il recupero da eventuali interruzioni di ripristino precedenti
   * e segna il sistema come pronto per le operazioni sui dati.
   *
   * Il metodo è idempotente: chiamate multiple condividono la stessa
   * operazione di inizializzazione.
   *
   * @returns Promise che si risolve con il risultato del recupero all'avvio.
   * @throws VaultError se il recupero fallisce.
   */
  async initialize(): Promise<{ recovered: boolean; action?: string }> {
    return this.vaultService.initialize();
  }

  /**
   * Restituisce true se l'inizializzazione all'avvio è stata completata.
   */
  isInitialized(): boolean {
    return this.vaultService.isInitializationDone();
  }

  /**
   * Attende il completamento dell'inizializzazione all'avvio.
   * Se l'inizializzazione non è ancora iniziata, la avvia.
   */
  async awaitInitialized(): Promise<void> {
    await this.vaultService.awaitInitialized();
  }

  /**
   * Lancia un errore se l'inizializzazione non è stata completata.
   * Da chiamare all'inizio di ogni metodo che accede ai dati del vault.
   */
  requireInitialized(): void {
    this.vaultService.requireInitialized();
  }
}

/**
 * Istanza singleton del servizio di inizializzazione del vault.
 * Deve essere utilizzata dal codice applicativo per accedere al vault
 * solo dopo che l'inizializzazione all'avvio è stata completata.
 */
export const vaultInitialization = new VaultInitializationService(vaultService);