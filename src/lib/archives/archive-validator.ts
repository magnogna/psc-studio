/**
 * Validatore per manifest e archivi JSON condivisi di PSC Studio.
 *
 * Utilizza Zod (già presente come dipendenza del progetto) per la validazione
 * runtime. Gli schemi Zod mirrorano gli JSON Schema in data/schemas/.
 *
 * Gli archivi scaricati sono trattati come dati non attendibili: ogni campo
 * viene validato prima di essere accettato.
 */

import * as z from "zod";
import type { ZodTypeAny } from "zod";
import {
  ArchiveManifest,
  ArchiveManifestEntry,
  ArchiveData,
  ArchiveRecordBase,
} from "./types";
import { ManifestError, ValidationError } from "./archive-errors";

// ---------------------------------------------------------------------------
// Schemi Zod per il modello canonico (specchi di data/schemas/common.schema.json)
// ---------------------------------------------------------------------------

const commonSchema = z.object({
  id: z.string().uuid("id deve essere un UUID valido"),
  code: z.string().min(1, "code non può essere vuoto"),
  name: z.string().min(1, "name non può essere vuoto"),
  description: z.string().nullable().optional(),
  category: z.string().min(1, "category non può essere vuoto"),
  version: z
    .string()
    .regex(
      /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/,
      "version deve seguire il versionamento semantico (SemVer)"
    ),
  provenance: z.string().min(1, "provenance non può essere vuoto"),
  updatedAt: z.string().datetime({ offset: true }),
});

// Schema per un record generico di archivio (con campi aggiuntivi consentiti)
export const archiveRecordSchema: ZodTypeAny = commonSchema
  .passthrough()
  .refine(
    (data) => data.id && data.code && data.name && data.category && data.version && data.provenance && data.updatedAt,
    "Record archivio mancante di campi obbligatori"
  );

// ---------------------------------------------------------------------------
// Schemi per i tipi specifici di entità
// ---------------------------------------------------------------------------

export const workPhaseSchema = commonSchema.extend({
  phaseType: z.string().min(1),
  subPhases: z.array(z.string().uuid()).optional(),
  workOperations: z.array(z.string().uuid()).optional(),
  hazards: z.array(z.string().uuid()).optional(),
  preventiveMeasures: z.array(z.string().uuid()).optional(),
  protectiveMeasures: z.array(z.string().uuid()).optional(),
  machines: z.array(z.string().uuid()).optional(),
  equipments: z.array(z.string().uuid()).optional(),
  materials: z.array(z.string().uuid()).optional(),
  ppe: z.array(z.string().uuid()).optional(),
  professionals: z.array(z.string().uuid()).optional(),
  procedures: z.array(z.string().uuid()).optional(),
  normativeReferences: z.array(z.string().uuid()).optional(),
  durationDays: z.number().int().nonnegative().nullable().optional(),
  startDate: z.string().date().nullable().optional(),
});

export const workOperationSchema = commonSchema.extend({
  phaseId: z.string().uuid().nullable().optional(),
  workers: z.array(z.string().uuid()).optional(),
  durationDays: z.number().int().nonnegative().nullable().optional(),
  sequence: z.number().int().nonnegative().nullable().optional(),
});

export const hazardSchema = commonSchema.extend({
  probability: z.number().int().min(1).max(4).nullable().optional(),
  severity: z.number().int().min(1).max(4).nullable().optional(),
  riskLevel: z.number().int().min(1).max(16).nullable().optional(),
  relatedTo: z.array(z.string().uuid()).optional(),
});

export const preventiveMeasureSchema = commonSchema.extend({
  measureType: z.enum([
    "organizzativa",
    "esecutiva",
    "protettiva",
    "segnaletica",
    "formativa",
  ]),
  targetHazards: z.array(z.string().uuid()).optional(),
  referenceStandard: z.string().nullable().optional(),
});

export const machineSchema = commonSchema.extend({
  machineType: z.string().min(1),
  powerKw: z.number().nonnegative().nullable().optional(),
  noiseLevelDb: z.number().nonnegative().nullable().optional(),
  relatedHazards: z.array(z.string().uuid()).optional(),
});

export const equipmentSchema = commonSchema.extend({
  equipmentType: z.string().min(1),
  relatedHazards: z.array(z.string().uuid()).optional(),
});

export const ppeSchema = commonSchema.extend({
  ppeType: z.string().min(1),
  standard: z.string().nullable().optional(),
  protectedBodyPart: z.string().nullable().optional(),
});

export const materialSchema = commonSchema.extend({
  materialType: z.string().min(1),
  unit: z.string().nullable().optional(),
  relatedHazards: z.array(z.string().uuid()).optional(),
});

export const procedureSchema = commonSchema.extend({
  procedureType: z.string().min(1),
  steps: z.array(z.string()).optional(),
  referenceStandard: z.string().nullable().optional(),
});

export const normativeReferenceSchema = commonSchema.extend({
  norm: z.string().min(1),
  article: z.string().nullable().optional(),
  link: z.string().url().nullable().optional(),
});

// Mappa tipo archivio -> schema Zod di validazione
export const ARCHIVE_SCHEMAS: Record<string, ZodTypeAny> = {
  "fasi-lavorative": workPhaseSchema,
  "lavorazioni": workOperationSchema,
  "rischi": hazardSchema,
  "misure-preventive": preventiveMeasureSchema,
  "macchinari": machineSchema,
  "attrezzature": equipmentSchema,
  "dpi": ppeSchema,
  "materiali": materialSchema,
  "procedure": procedureSchema,
  "normativa": normativeReferenceSchema,
};

// ---------------------------------------------------------------------------
// Schema per il manifest centrale
// ---------------------------------------------------------------------------

export const manifestEntrySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  path: z.string().min(1),
  version: z.string().min(1),
  sha256: z.string(),
  records: z.number().int().nonnegative(),
  schema_version: z.string().min(1),
});

export const manifestSchema = z.object({
  schema_version: z.string().min(1),
  catalog_version: z.string().min(1),
  updated_at: z.string().datetime({ offset: true }),
  archives: z.array(manifestEntrySchema),
});

// Schema per il contenitore di archivio (data/schemas/archive.schema.json)
export const archiveContainerSchema = z.object({
  archiveId: z.string().min(1),
  archiveName: z.string().min(1),
  version: z.string().min(1),
  recordCount: z.number().int().nonnegative(),
  updatedAt: z.string().datetime({ offset: true }),
  schemaVersion: z.string().min(1),
  records: z.array(archiveRecordSchema),
});

// ---------------------------------------------------------------------------
// Funzioni di validazione
// ---------------------------------------------------------------------------

/**
 * Valida un oggetto manifest. Lancia ManifestError se non valido.
 */
export function validateManifest(raw: unknown): ArchiveManifest {
  const result = manifestSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new ManifestError(
      `Manifest non valido: ${issues}`,
      "manifest-invalid"
    );
  }
  return result.data as ArchiveManifest;
}

/**
 * Verifica che gli ID degli archivi nel manifest siano univoci.
 * Lancia ManifestError se ci sono duplicati.
 */
export function validateUniqueArchiveIds(manifest: ArchiveManifest): void {
  const ids = manifest.archives.map((a) => a.id);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicates.length > 0) {
    throw new ManifestError(
      `ID archivio duplicati nel manifest: ${[...new Set(duplicates)].join(", ")}`,
      "manifest-duplicate-ids"
    );
  }
}

/**
 * Verifica che i percorsi degli archivi siano relativi e sicuri (nessun traversal).
 * Lancia ManifestError se un percorso non è sicuro.
 */
export function validateArchivePaths(manifest: ArchiveManifest): void {
  for (const archive of manifest.archives) {
    const p = archive.path;
    if (!p || typeof p !== "string") {
      throw new ManifestError(
        `Percorso archivio non valido per "${archive.id}"`,
        "manifest-invalid-path",
        archive.id
      );
    }
    if (p.startsWith("/") || p.startsWith("\\")) {
      throw new ManifestError(
        `Percorso archivio assoluto non consentito per "${archive.id}": ${p}`,
        "manifest-absolute-path",
        archive.id
      );
    }
    if (p.includes("..")) {
      throw new ManifestError(
        `Percorso archivio con traversal non consentito per "${archive.id}": ${p}`,
        "manifest-traversal",
        archive.id
      );
    }
    if (!p.match(/^[\w\-]+\/[\w\-]+\.json$/i)) {
      throw new ManifestError(
        `Percorso archivio non conforme per "${archive.id}": ${p}`,
        "manifest-invalid-path",
        archive.id
      );
    }
  }
}

/**
 * Verifica che per ogni archivio esista uno schema Zod corrispondente.
 * Lancia ManifestError se manca.
 */
export function validateSchemaCoverage(manifest: ArchiveManifest): void {
  for (const archive of manifest.archives) {
    if (!(archive.id in ARCHIVE_SCHEMAS)) {
      throw new ManifestError(
        `Nessuno schema di validazione definito per l'archivio "${archive.id}"`,
        "manifest-missing-schema",
        archive.id
      );
    }
  }
}

/**
 * Valida l'intero manifest: struttura, ID univoci, percorsi sicuri, copertura schemi.
 * Restituisce il manifest validato o lancia ManifestError.
 */
export function validateFullManifest(raw: unknown): ArchiveManifest {
  const manifest = validateManifest(raw);
  if (manifest.archives.length === 0) {
    throw new ManifestError(
      "Manifest non contiene archivi",
      "manifest-empty-archives"
    );
  }
  validateUniqueArchiveIds(manifest);
  validateArchivePaths(manifest);
  validateSchemaCoverage(manifest);
  return manifest;
}

/**
 * Valida i dati di un archivio scaricato rispetto allo schema Zod corrispondente.
 * Restituisce i dati validati o lancia ValidationError.
 */
export function validateArchiveData(
  archiveId: string,
  raw: unknown
): ArchiveData {
  const schema = ARCHIVE_SCHEMAS[archiveId];
  if (!schema) {
    throw new ValidationError(
      `Nessuno schema definito per l'archivio "${archiveId}"`,
      archiveId
    );
  }

  // Prima valida il contenitore dell'archivio
  const containerResult = archiveContainerSchema.safeParse(raw);
  if (!containerResult.success) {
    const issues = containerResult.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new ValidationError(
      `Contenitore archivio "${archiveId}" non valido: ${issues}`,
      archiveId
    );
  }

  const container = containerResult.data as {
    archiveId: string;
    archiveName: string;
    version: string;
    recordCount: number;
    updatedAt: string;
    schemaVersion: string;
    records: unknown[];
  };

  // Verifica coerenza archiveId
  if (container.archiveId !== archiveId) {
    throw new ValidationError(
      `archiveId mismatch: atteso "${archiveId}", trovato "${container.archiveId}"`,
      archiveId
    );
  }

  // Valida ogni record con lo schema specifico
  const specificSchema = ARCHIVE_SCHEMAS[archiveId];
  const validatedRecords: ArchiveRecordBase[] = [];
  for (let i = 0; i < container.records.length; i++) {
    const recordResult = specificSchema.safeParse(container.records[i]);
    if (!recordResult.success) {
      const issues = recordResult.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ");
      throw new ValidationError(
        `Record ${i} non valido in archivio "${archiveId}": ${issues}`,
        archiveId
      );
    }
    validatedRecords.push(recordResult.data as ArchiveRecordBase);
  }

  // Verifica che il numero di record corrisponda
  if (validatedRecords.length !== container.recordCount) {
    throw new ValidationError(
      `Conteggio record mismatch: dichiarato ${container.recordCount}, trovati ${validatedRecords.length}`,
      archiveId
    );
  }

  return {
    archiveId: container.archiveId,
    archiveName: container.archiveName,
    version: container.version,
    recordCount: container.recordCount,
    updatedAt: container.updatedAt,
    schemaVersion: container.schemaVersion,
    records: validatedRecords,
  };
}

/**
 * Determina se un archivio è considerato "pubblicato".
 * Un archivio non pubblicato ha records: 0 o sha256 vuoto.
 */
export function isArchivePublished(entry: ArchiveManifestEntry): boolean {
  return entry.records > 0 && entry.sha256.length > 0 && isValidSHA256(entry.sha256);
}

/**
 * Verifica che un hash SHA-256 sia valido (64 caratteri esadecimali).
 */
export function isValidSHA256(hash: string): boolean {
  return /^[0-9a-fA-F]{64}$/.test(hash);
}
