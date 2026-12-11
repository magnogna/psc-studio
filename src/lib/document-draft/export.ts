/**
 * Document export (FASE 4E.3).
 *
 * Shared export logic for PDF and DOCX generation. Both formats consume the
 * same structured document representation (DocumentPreview.blocks) produced by
 * FASE 4E.2 preview generation.
 *
 * Export is client-side only: no document content is transmitted to external
 * services, no Vault data is exposed, and exported files are downloaded via the
 * browser's normal download behavior.
 */

import type {
  DocumentPreview,
  TemplateDefinition,
  RenderedBlock,
  FieldValueWithProvenance,
  TemplateBlockType,
} from "./types";
import {
  validateDocumentPreview,
  isDocumentReadyForReview,
  getFieldValuesWithProvenance,
} from "./preview";

/**
 * Supported export formats.
 */
export type ExportFormat = "pdf" | "docx";

/**
 * Result of an export operation.
 */
export interface ExportResult {
  success: boolean;
  format: ExportFormat;
  blob?: Blob;
  filename?: string;
  error?: string;
}

/**
 * Options for export.
 */
export interface ExportOptions {
  format: ExportFormat;
  filename?: string;
  includeDraftWatermark?: boolean;
  includeMetadata?: boolean;
}

/**
 * Validation error details for export.
 */
export interface ExportValidationError {
  fieldId: string;
  label: string;
  reason: "missing-required" | "missing-confirmation" | "unresolved-placeholder";
}

/**
 * Validates a document preview before export.
 *
 * Rejects documents with missing required fields, missing required manual
 * confirmations, or unresolved placeholders in block content.
 *
 * Returns null when the document is valid for export, otherwise returns an
 * array of validation errors describing what must be fixed.
 */
export function validateForExport(
  template: TemplateDefinition,
  preview: DocumentPreview,
): ExportValidationError[] | null {
  const errors: ExportValidationError[] = [];

  // Reject if the document is not ready for review (missing required fields or
  // required confirmations).
  if (!isDocumentReadyForReview(preview)) {
    const validation = preview.validation;

    for (const fieldId of validation.missingRequired) {
      const field = template.fields.find((f) => f.id === fieldId);
      errors.push({
        fieldId,
        label: field?.label ?? fieldId,
        reason: "missing-required",
      });
    }

    for (const fieldId of validation.missingConfirmation) {
      const field = template.fields.find((f) => f.id === fieldId);
      errors.push({
        fieldId,
        label: field?.label ?? fieldId,
        reason: "missing-confirmation",
      });
    }
  }

  // Detect unresolved placeholders in rendered block content.
  const placeholderPattern = /\{[a-zA-Z0-9_.]+\}/;
  for (const block of preview.blocks) {
    if (block.content && placeholderPattern.test(block.content)) {
      const match = block.content.match(placeholderPattern);
      if (match) {
        errors.push({
          fieldId: match[0].slice(1, -1),
          label: match[0].slice(1, -1),
          reason: "unresolved-placeholder",
        });
      }
    }
  }

  return errors.length > 0 ? errors : null;
}

/**
 * Determines whether a document can be exported.
 *
 * A document is exportable only when it passes validation and has no
 * unresolved placeholders.
 */
export function isExportable(
  template: TemplateDefinition,
  preview: DocumentPreview,
): boolean {
  return validateForExport(template, preview) === null;
}

/**
 * Generates a default filename for an exported document.
 */
export function generateExportFilename(
  templateId: string,
  projectName: string,
  format: ExportFormat,
): string {
  const safeProject = projectName.replace(/[^a-z0-9]/gi, "_").toLowerCase();
  const safeTemplate = templateId.replace(/[^a-z0-9]/gi, "_").toLowerCase();
  const date = new Date().toISOString().slice(0, 10);
  return `${safeTemplate}_${safeProject}_${date}.${format}`;
}

/**
 * Extracts printable block content from a preview, filtering out blocks that
 * cannot be represented and returning warnings for unsupported types.
 */
export interface BlockExtractionResult {
  blocks: PrintableBlock[];
  unsupported: string[];
}

/**
 * A block ready for printing/export.
 */
export interface PrintableBlock {
  blockId: string;
  type: TemplateBlockType;
  title?: string;
  content: string;
  fields: FieldValueWithProvenance[];
  children?: PrintableBlock[];
  optional?: boolean;
}

/**
 * Extracts and normalizes blocks from a preview for export.
 *
 * Currently supported block types: section, paragraph, signature, footer,
 * placeholder, list, table. Unsupported types are reported in `unsupported`
 * rather than silently dropped.
 */
export function extractPrintableBlocks(
  preview: DocumentPreview,
): BlockExtractionResult {
  const blocks: PrintableBlock[] = [];
  const unsupported: string[] = [];

  const supportedTypes: TemplateBlockType[] = [
    "section",
    "paragraph",
    "signature",
    "footer",
    "placeholder",
    "list",
    "table",
  ];

  for (const block of preview.blocks) {
    if (!supportedTypes.includes(block.type)) {
      unsupported.push(block.blockId);
      continue;
    }

    blocks.push({
      blockId: block.blockId,
      type: block.type,
      title: block.title,
      content: block.content,
      fields: block.fields,
      children: block.children as PrintableBlock[] | undefined,
      optional: block.optional,
    });
  }

  return { blocks, unsupported };
}
