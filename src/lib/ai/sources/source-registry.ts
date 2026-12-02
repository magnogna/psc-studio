/**
 * Registro delle fonti per i contenuti generati dall'AI.
 *
 * Permette di tracciare la provenienza di ogni informazione
 * utilizzata nelle proposte, distinguendo tra fonti verificabili
 * e conoscenze generali del modello.
 */

export interface SourceReference {
  authority: string;
  title: string;
  url?: string;
  version?: string;
  accessedAt: string;
  pageOrSection?: string;
  contentSupported: string;
  license?: string;
  verified: boolean;
}

export interface SourceRegistryEntry {
  id: string;
  source: SourceReference;
  contents: string[]; // ID dei contenuti che utilizzano questa fonte
}

/**
 * Registro delle fonti.
 */
export class SourceRegistry {
  private sources: Map<string, SourceRegistryEntry> = new Map();
  private contentToSources: Map<string, string[]> = new Map();

  /**
   * Registra una fonte.
   */
  registerSource(source: SourceReference): string {
    const id = crypto.randomUUID();
    this.sources.set(id, {
      id,
      source,
      contents: [],
    });
    return id;
  }

  /**
   * Associa una fonte a un contenuto generato.
   */
  associateSource(contentId: string, sourceId: string): void {
    if (!this.sources.has(sourceId)) {
      throw new Error(`Fonte non trovata: ${sourceId}`);
    }

    const sources = this.contentToSources.get(contentId) ?? [];
    if (!sources.includes(sourceId)) {
      sources.push(sourceId);
      this.contentToSources.set(contentId, sources);
    }

    const entry = this.sources.get(sourceId)!;
    if (!entry.contents.includes(contentId)) {
      entry.contents.push(contentId);
    }
  }

  /**
   * Restituisce le fonti associate a un contenuto.
   */
  getSourcesForContent(contentId: string): SourceReference[] {
    const sourceIds = this.contentToSources.get(contentId) ?? [];
    return sourceIds
      .map((id) => this.sources.get(id))
      .filter((e): e is SourceRegistryEntry => !!e)
      .map((e) => e.source);
  }

  /**
   * Restituisce tutte le fonti registrate.
   */
  getAllSources(): SourceReference[] {
    return Array.from(this.sources.values()).map((e) => e.source);
  }

  /**
   * Marca una fonte come verificata.
   */
  markSourceVerified(sourceId: string, verified: boolean = true): void {
    const entry = this.sources.get(sourceId);
    if (entry) {
      entry.source.verified = verified;
    }
  }
}
