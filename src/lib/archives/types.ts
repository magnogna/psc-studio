/**
 * Tipi per il sistema di archivi JSON condivisi di PSC Studio.
 * Separati dai dati dei progetti (IndexedDB personale) e dal motore DSF2.
 */

export type ArchiveStatus =
  | "available"
  | "not-published"
  | "not-updated"
  | "not-available"
  | "validation-error"
  | "integrity-error";

export interface ArchiveManifestEntry {
  id: string;
  name: string;
  path: string;
  version: string;
  sha256: string;
  records: number;
  schema_version: string;
}

export interface ArchiveManifest {
  schema_version: string;
  catalog_version: string;
  updated_at: string;
  archives: ArchiveManifestEntry[];
}

export interface ArchiveRecordBase {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  category: string;
  version: string;
  provenance: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface ArchiveData {
  archiveId: string;
  archiveName: string;
  version: string;
  recordCount: number;
  updatedAt: string;
  schemaVersion: string;
  records: ArchiveRecordBase[];
}

export interface ArchiveCacheEntry {
  archiveId: string;
  version: string;
  catalogVersion: string;
  sha256: string;
  downloadedAt: string;
  recordCount: number;
  content: ArchiveData;
}

export interface ArchiveLoadResult {
  status: ArchiveStatus;
  archiveId: string;
  data?: ArchiveData;
  error?: string;
}

export interface CatalogStatus {
  manifest: ArchiveManifest | null;
  archives: Record<string, ArchiveLoadResult>;
  lastUpdated: string | null;
  offline: boolean;
}

export interface ImportedItem {
  localId: string;
  sourceId: string;
  catalogVersion: string;
  importedAt: string;
  source: string;
  data: ArchiveRecordBase;
}

export interface ArchiveUpdateResult {
  archiveId: string;
  previousVersion: string | null;
  newVersion: string | null;
  status: ArchiveStatus;
  updated: boolean;
  error?: string;
}

export interface ArchiveServiceOptions {
  baseUrl: string;
  maxArchiveSizeBytes: number;
  timeoutMs: number;
}
