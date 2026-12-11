/**
 * Anteprima documento (FASE 4E.2).
 *
 * Genera l'anteprima completa di un documento a partire da blocchi
 * template, valori dei campi e risultati di validazione.
 */

import type {
  DocumentPreview,
  PreviewParams,
  RenderedBlock,
  FieldValueWithProvenance,
  FieldCategory,
  DataProvenance,
  FieldValidationResult,
  TemplateValidationResult,
  DocumentDraft,
  TemplateDefinition,
} from "./types";
import {
  renderTemplatePreview,
  mappingResultsToFieldValues,
  draftToFieldConfirmations,
} from "./template";
import { validateDocumentPreview } from "./validation";
import { mapProjectToDocument, getDocumentTypeMapping } from "./mappings";

/**
 * Genera un'anteprima completa del documento.
 *
 * Combina template, dati progetto, valori dei campi e risultati di
 * validazione in una struttura di anteprima pronta per il rendering UI.
 *
 * Non modifica mai il progetto originale né il draft.
 */
export function generateDocumentPreview(params: PreviewParams): DocumentPreview {
  const { templateId, projectId, projectName, project: projectParam, draft, fieldValues, fieldConfirmations } = params;

  // Trova il template
  const template = getTemplateDefinition(templateId);
  if (!template) {
    throw new Error(`Template non trovato: ${templateId}`);
  }

  // Usa i dati progetto passati, altrimenti costruisci un oggetto minimo
  const project: any = projectParam ?? {
    id: projectId,
    name: projectName,
    committente: {},
    lavoro: {},
    sections: [],
  };

  // Se c'è una bozza, estrai i valori dei campi da essa
  if (draft) {
    for (const fieldResult of draft.fields) {
      const fieldKey = fieldResult.field.documentField ?? fieldResult.field.id;
      if (fieldResult.userValue != null) {
        fieldValues[fieldKey] = fieldResult.userValue;
      } else if (fieldResult.value != null) {
        fieldValues[fieldKey] = fieldResult.value;
      }
      if (fieldResult.userModified !== undefined) {
        fieldConfirmations[fieldKey] = fieldResult.userModified;
      }
    }
  }

  // Esegui il mapping dal progetto per ottenere valori sorgente
  const mapping = getDocumentTypeMapping(templateId as any);
  const mappingResult = mapping
    ? mapProjectToDocument(project, templateId as any)
    : { fields: [], missingRequired: [], canGenerate: true };
  const mappedValues = mappingResultsToFieldValues(mappingResult.fields);

  // Unisci i valori mappati con quelli dell'utente (i valori utente hanno priorità)
  const mergedFieldValues: Record<string, string> = { ...mappedValues, ...fieldValues };

  // Valida il template
  const validation = validateDocumentPreview(template, project, mergedFieldValues, fieldConfirmations);

  // Renderisci i blocchi
  const blocks = renderTemplatePreview(
    template,
    project,
    draft,
    mergedFieldValues,
    fieldConfirmations,
    validation.fieldResults,
  );

  return {
    documentId: draft?.id ?? `preview-${Date.now()}`,
    templateId,
    templateVersion: template.version,
    projectId,
    projectName,
    createdAt: draft?.provenance.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: draft?.status ?? "draft",
    blocks,
    validation,
    canPreview: validation.valid && validation.missingRequired.length === 0,
  };
}

/**
 * Estrae i valori dei campi con provenienza da un'anteprima.
 */
export function getFieldValuesWithProvenance(
  preview: DocumentPreview,
  template: TemplateDefinition,
): FieldValueWithProvenance[] {
  const fieldMap: Record<string, FieldValueWithProvenance> = {};

  for (const block of preview.blocks) {
    for (const field of block.fields) {
      fieldMap[field.fieldId] = field;
    }
  }

  // Assicurati che tutti i campi del template siano presenti
  for (const field of template.fields) {
    if (!fieldMap[field.id]) {
      fieldMap[field.id] = {
        fieldId: field.id,
        label: field.label,
        value: null,
        provenance: "project",
        category: field.category,
        confirmed: false,
        sourcePath: field.sourcePath,
        helpText: field.helpText,
      };
    }
  }

  return Object.values(fieldMap);
}

/**
 * Ottiene i campi che richiedono azione utente dall'anteprima.
 */
export function getPreviewFieldsRequiringAction(
  preview: DocumentPreview,
  template: TemplateDefinition,
): FieldValueWithProvenance[] {
  return getFieldValuesWithProvenance(preview, template).filter((f) => {
    if (f.category === "required" && (f.value == null || f.value === "")) {
      return true;
    }
    if (f.category === "optional" && (f.value == null || f.value === "")) {
      return false;
    }
    if (!f.confirmed && template.fields.some((tf) => tf.id === f.fieldId && tf.manualConfirmation)) {
      return true;
    }
    return false;
  });
}

/**
 * Conta i campi per stato di provenienza.
 */
export function countFieldsByProvenance(
  preview: DocumentPreview,
  template: TemplateDefinition,
): Record<DataProvenance, number> {
  const counts: Record<DataProvenance, number> = {
    project: 0,
    user: 0,
    modified: 0,
    missing: 0,
  };

  for (const field of getFieldValuesWithProvenance(preview, template)) {
    counts[field.provenance]++;
  }

  return counts;
}

/**
 * Conta i campi per categoria.
 */
export function countFieldsByCategory(
  preview: DocumentPreview,
  template: TemplateDefinition,
): Record<FieldCategory, number> {
  const counts: Record<FieldCategory, number> = {
    required: 0,
    optional: 0,
    conditional: 0,
  };

  for (const field of template.fields) {
    counts[field.category]++;
  }

  return counts;
}

/**
 * Verifica se il documento è pronto per la revisione.
 */
export function isDocumentReadyForReview(preview: DocumentPreview): boolean {
  return preview.validation.valid && preview.validation.missingRequired.length === 0;
}

/**
 * Ottiene un riepilogo testuale dell'anteprima per l'interfaccia utente.
 */
export function getPreviewSummary(preview: DocumentPreview): {
  totalFields: number;
  completedFields: number;
  missingRequired: number;
  missingConfirmation: number;
  completionPercentage: number;
} {
  const totalFields = preview.blocks.reduce((sum, b) => sum + b.fields.length, 0);
  const completedFields = preview.blocks.reduce(
    (sum, b) => sum + b.fields.filter((f) => f.value != null && f.value !== "").length,
    0,
  );
  const missingRequired = preview.validation.missingRequired.length;
  const missingConfirmation = preview.validation.missingConfirmation.length;
  const completionPercentage =
    totalFields > 0 ? Math.round((completedFields / totalFields) * 100) : 0;

  return {
    totalFields,
    completedFields,
    missingRequired,
    missingConfirmation,
    completionPercentage,
  };
}

/**
 * Ottiene la definizione di template per un dato ID (re-esportato per comodità).
 */
import { getTemplateDefinition, TEMPLATE_DEFINITIONS } from "./catalog";

export { TEMPLATE_DEFINITIONS, getTemplateDefinition };
