/**
 * Pubbliche esportazioni del modulo document-draft (FASE 4E.1 + 4E.2).
 *
 * Tipi, servizi e funzioni per l'integrazione tra dati progetto PSC
 * e generazione di bozze documenti.
 */

// Tipi base (FASE 4E.1)
export type {
  PscProject,
  PscCommittente,
  PscLavoro,
  PscResponsabile,
  PscImpresa,
  PscSectionRef,
  DocumentType,
  MappedField,
  DocumentTypeMapping,
  FieldMappingStatus,
  FieldResult,
  MappingResult,
  DraftStatus,
  DraftProvenance,
  DocumentDraft,
  CreateDraftParams,
  UpdateDraftParams,
  VaultOperationResult,
  DocumentDraftError,
} from "./types";

// Tipi template (FASE 4E.2)
export type {
  FieldCategory,
  TemplateBlockType,
  ConditionalRule,
  TemplateField,
  TemplateBlock,
  TemplateDefinition,
  FieldValidationResult,
  TemplateValidationResult,
  CatalogEntry,
  DataProvenance,
  FieldValueWithProvenance,
  RenderedBlock,
  DocumentPreview,
  PreviewParams,
} from "./types";

// Progetto (FASE 4E.1)
export {
  extractProjectFromDsf2,
  usePscProject,
  hasMinimalProjectData,
  getProjectSummary,
} from "./project-data";

// Mapping (FASE 4E.1)
export {
  DOCUMENT_TYPE_MAPPINGS,
  getDocumentTypeMapping,
  getAllDocumentTypes,
  mapProjectToDocument,
} from "./mappings";

// Catalogo e template (FASE 4E.2)
export {
  TEMPLATE_DEFINITIONS,
  getTemplateDefinition,
  getAllTemplateDefinitions,
  getAllCatalogEntries,
  getCatalogEntriesByCategory,
  getCatalogEntriesByStatus,
  getCatalogCategories,
  getCatalogAuthorRoles,
} from "./catalog";

// Validazione (FASE 4E.2)
export {
  validateField,
  validateTemplateFields,
  validateDocumentPreview,
  createTemplateValidationError,
  areRequiredFieldsFilled,
  areManualConfirmationsDone,
  getFieldsRequiringAction,
  getFieldId,
} from "./validation";

// Anteprima (FASE 4E.2)
export {
  generateDocumentPreview,
  getFieldValuesWithProvenance,
  getPreviewFieldsRequiringAction,
  countFieldsByProvenance,
  countFieldsByCategory,
  isDocumentReadyForReview,
  getPreviewSummary,
} from "./preview";

// Template rendering utilities (FASE 4E.2)
export {
  renderTemplatePreview,
  mappingResultsToFieldValues,
  draftToFieldConfirmations,
} from "./template";

// Servizio bozze (FASE 4E.1)
export {
  DocumentDraftService,
  documentDraftService,
  createDocumentDraftService,
} from "./draft-service";

// Esportazione documenti (FASE 4E.3)
export type {
  ExportFormat,
  ExportResult,
  ExportOptions,
  ExportValidationError,
  PrintableBlock,
  BlockExtractionResult,
} from "./export";
export {
  validateForExport,
  isExportable,
  generateExportFilename,
  extractPrintableBlocks,
} from "./export";
export { generatePDF } from "./export-pdf";
export { generateDOCX } from "./export-docx";
export { downloadBlob } from "./download";
