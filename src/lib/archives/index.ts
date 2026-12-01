/**
 * Esportazioni pubbliche del modulo archivi JSON condivisi di PSC Studio.
 *
 * Modulo autonomo per il caricamento, validazione, cache e gestione offline
 * degli archivi JSON pubblicati su Codeberg Pages.
 *
 * Tipi
 */
export type {
  ArchiveStatus,
  ArchiveManifestEntry,
  ArchiveManifest,
  ArchiveRecordBase,
  ArchiveData,
  ArchiveCacheEntry,
  ArchiveLoadResult,
  CatalogStatus,
  ImportedItem,
  ArchiveUpdateResult,
  ArchiveServiceOptions,
} from "./types";

/**
 * Errori
 */
export {
  ArchiveError,
  ManifestError,
  IntegrityError,
  ValidationError,
  NetworkError,
  NotPublishedError,
} from "./archive-errors";

/**
 * Integrità (SHA-256)
 */
export {
  computeSHA256,
  encodeUtf8,
  verifySHA256,
  isValidSHA256,
} from "./archive-integrity";

/**
 * Validatori
 */
export {
  validateManifest,
  validateUniqueArchiveIds,
  validateArchivePaths,
  validateSchemaCoverage,
  validateFullManifest,
  validateArchiveData,
  isArchivePublished,
  isValidSHA256 as isValidSHA256Validator,
  workPhaseSchema,
  workOperationSchema,
  hazardSchema,
  preventiveMeasureSchema,
  machineSchema,
  equipmentSchema,
  ppeSchema,
  materialSchema,
  procedureSchema,
  normativeReferenceSchema,
  archiveRecordSchema,
  manifestEntrySchema,
  manifestSchema,
  archiveContainerSchema,
  ARCHIVE_SCHEMAS,
} from "./archive-validator";

/**
 * Cache IndexedDB
 */
export {
  getCachedManifest,
  setCachedManifest,
  getCachedArchive,
  setCachedArchive,
  removeCachedArchive,
  listCachedArchiveIds,
  clearArchiveCache,
  hasCachedArchive,
} from "./archive-cache";

/**
 * Caricamento manifest e archivi
 */
export {
  resolveManifestUrl,
  resolveArchiveUrl,
  loadManifest,
  loadArchive,
  loadArchiveSafe,
  loadAllArchives,
} from "./archive-loader";

/**
 * Servizio unificato
 */
export {
  ArchiveService,
  archiveService,
  DEFAULT_OPTIONS,
} from "./archive-service";
