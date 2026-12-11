/**
 * Validazione campi template (FASE 4E.2).
 *
 * Definisce schemi Zod per la validazione dei campi di template e
 * fornisce funzioni per validare l'intero documento prima del preview.
 */

import { z } from "zod";
import type {
  TemplateField,
  FieldValidationResult,
  TemplateValidationResult,
  TemplateDefinition,
  FieldCategory,
} from "./types";

/**
 * Ottiene l'identificatore di un campo, supportando sia TemplateField (id)
 * che MappedField (documentField).
 */
export function getFieldId(field: TemplateField): string {
  return (field as TemplateField & { documentField?: string }).id
    ?? (field as TemplateField & { documentField?: string }).documentField
    ?? "";
}

/**
 * Crea uno schema Zod per un singolo campo di template.
 */
function createFieldSchema(field: TemplateField): z.ZodTypeAny {
  let schema: z.ZodTypeAny = z.string();

  if (field.validation?.minLength != null) {
    schema = schema.min(field.validation.minLength, {
      message: field.validation.customMessage || `Minimo ${field.validation.minLength} caratteri`,
    });
  }
  if (field.validation?.maxLength != null) {
    schema = schema.max(field.validation.maxLength, {
      message: field.validation.customMessage || `Massimo ${field.validation.maxLength} caratteri`,
    });
  }
  if (field.validation?.pattern != null) {
    schema = schema.regex(new RegExp(field.validation.pattern), {
      message: field.validation.customMessage || "Formato non valido",
    });
  }

  return schema;
}

/**
 * Valida un singolo valore di campo.
 */
export function validateField(
  field: TemplateField,
  value: string | null,
): FieldValidationResult {
  const fieldId = getFieldId(field);

  // Se il campo è opzionale e vuoto, è valido
  if (field.category === "optional" && (value == null || value === "")) {
    return { fieldId, valid: true };
  }

  // Se il campo è condizionale e non attivo, è valido
  if (field.category === "conditional" && field.conditional) {
    const { dependsOn, equals, isEmpty } = field.conditional;
    // La condizione viene valutata dal chiamante; qui assumiamo che il campo sia attivo
    // se è stato passato un valore. Il chiamante dovrebbe filtrare i campi condizionali
    // non attivi prima di chiamare questa funzione.
  }

  if (value == null || value === "") {
    if (field.category === "required") {
      return {
        fieldId,
        valid: false,
        error: `Il campo "${field.label}" è obbligatorio`,
      };
    }
    return { fieldId, valid: true };
  }

  const schema = createFieldSchema(field);
  const result = schema.safeParse(value);

  if (!result.success) {
    return {
      fieldId,
      valid: false,
      error: result.error.errors[0]?.message || "Valore non valido",
    };
  }

  return { fieldId, valid: true };
}

/**
 * Valida tutti i campi di un template.
 */
export function validateTemplateFields(
  template: TemplateDefinition,
  fieldValues: Record<string, string>,
  fieldConfirmations: Record<string, boolean>,
): TemplateValidationResult {
  const fieldResults: FieldValidationResult[] = [];
  const missingRequired: string[] = [];
  const missingConfirmation: string[] = [];

  for (const field of template.fields) {
    const fieldId = getFieldId(field);
    const value = fieldValues[fieldId] ?? null;

    // Valida il campo solo se è attivo (non condizionale disattivato)
    const isConditionalInactive =
      field.category === "conditional" &&
      field.conditional &&
      field.conditional.isEmpty &&
      (value == null || value === "");

    if (isConditionalInactive) {
      continue;
    }

    const result = validateField(field, value);
    fieldResults.push(result);

    if (!result.valid && field.category === "required") {
      missingRequired.push(fieldId);
    }

    // Controlla conferma manuale solo per i campi obbligatori
    if (
      field.manualConfirmation &&
      field.category === "required" &&
      !fieldConfirmations[fieldId]
    ) {
      missingConfirmation.push(fieldId);
    }
  }

  return {
    valid: missingRequired.length === 0 && missingConfirmation.length === 0,
    fieldResults,
    missingRequired,
    missingConfirmation,
  };
}

/**
 * Valida un intero documento prima del preview.
 */
export function validateDocumentPreview(
  template: TemplateDefinition,
  project: any,
  fieldValues: Record<string, string>,
  fieldConfirmations: Record<string, boolean>,
): TemplateValidationResult {
  return validateTemplateFields(template, fieldValues, fieldConfirmations);
}

/**
 * Crea un errore di validazione template.
 */
export function createTemplateValidationError(
  message: string,
  fieldResults: FieldValidationResult[],
): Error & { fieldResults: FieldValidationResult[] } {
  const err = new Error(message) as Error & { fieldResults: FieldValidationResult[] };
  err.name = "TemplateValidationError";
  err.fieldResults = fieldResults;
  return err;
}

/**
 * Verifica se tutti i campi obbligatori hanno un valore.
 */
export function areRequiredFieldsFilled(
  template: TemplateDefinition,
  fieldValues: Record<string, string>,
): boolean {
  for (const field of template.fields) {
    if (field.category === "required") {
      const fieldId = getFieldId(field);
      const value = fieldValues[fieldId];
      if (value == null || value === "") {
        return false;
      }
    }
  }
  return true;
}

/**
 * Verifica se tutti i campi con conferma manuale sono confermati.
 */
export function areManualConfirmationsDone(
  template: TemplateDefinition,
  fieldConfirmations: Record<string, boolean>,
): boolean {
  for (const field of template.fields) {
    if (field.manualConfirmation) {
      const fieldId = getFieldId(field);
      if (!fieldConfirmations[fieldId]) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Ottiene i campi che richiedono azione utente (mancanti o non confermati).
 */
export function getFieldsRequiringAction(
  template: TemplateDefinition,
  fieldValues: Record<string, string>,
  fieldConfirmations: Record<string, boolean>,
): TemplateField[] {
  const actions: TemplateField[] = [];

  for (const field of template.fields) {
    const fieldId = getFieldId(field);
    const value = fieldValues[fieldId];
    const confirmed = fieldConfirmations[fieldId];

    if (field.category === "required" && (value == null || value === "")) {
      actions.push(field);
    } else if (field.manualConfirmation && !confirmed) {
      actions.push(field);
    }
  }

  return actions;
}
