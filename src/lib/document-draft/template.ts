/**
 * Template block rendering (FASE 4E.2).
 *
 * Converte i blocchi di template strutturati in blocchi renderizzati
 * con valori di campo, provenienza e stato di validazione.
 *
 * Non modifica mai il progetto originale né i dati del template.
 */

import type {
  TemplateBlock,
  TemplateField,
  TemplateDefinition,
  RenderedBlock,
  FieldValueWithProvenance,
  FieldCategory,
  DataProvenance,
  FieldValidationResult,
  DocumentDraft,
  FieldResult,
} from "./types";

/**
 * Risolve il valore di un campo sorgente dal progetto usando un path annidato.
 */
function resolveSourcePath(project: any, path: string | null): string | null {
  if (!path) return null;
  const parts = path.split(".");
  let value: any = project;
  for (const part of parts) {
    if (value == null || typeof value !== "object") return null;
    value = value[part];
  }
  return value == null || value === "" ? null : String(value);
}

/**
 * Determina la provenienza di un valore di campo.
 */
function determineProvenance(
  field: TemplateField,
  projectValue: string | null,
  userValue: string | null,
  userModified: boolean,
): DataProvenance {
  // Se il progetto ha un valore e l'utente lo ha modificato -> "modified"
  if (projectValue != null && projectValue !== "" && userModified && userValue != null && userValue !== "") {
    return "modified";
  }
  // Se il progetto ha un valore -> "project" (anche se l'utente ha inserito lo stesso valore)
  if (projectValue != null && projectValue !== "") {
    return "project";
  }
  // Nessun valore progetto, valore utente inserito -> "user"
  if (userValue != null && userValue !== "") {
    return "user";
  }
  return "missing";
}

/**
 * Converte un FieldResult in un FieldValueWithProvenance.
 */
function fieldResultToProvenance(
  field: TemplateField,
  fieldResult: FieldResult | null,
): FieldValueWithProvenance {
  const projectValue = fieldResult?.value ?? null;
  const userValue = fieldResult?.userValue ?? null;
  const userModified = fieldResult?.userModified ?? false;

  return {
    fieldId: field.id,
    label: field.label,
    value: userModified && userValue != null ? userValue : projectValue,
    provenance: determineProvenance(field, projectValue, userValue, userModified),
    category: field.category,
    confirmed: false, // Sarà aggiornato dalle conferme utente
    validationResult: undefined,
    sourcePath: field.sourcePath,
    helpText: field.helpText,
  };
}

/**
 * Renderisce un singolo blocco di template con i valori dei campi.
 */
function renderBlock(
  block: TemplateBlock,
  fieldMap: Record<string, FieldValueWithProvenance>,
  fieldMapBySourcePath: Record<string, FieldValueWithProvenance>,
): RenderedBlock {
  const blockFields: FieldValueWithProvenance[] = (block.fields ?? [])
    .map((fid) => {
      // Cerca prima per fieldId, poi per sourcePath (i blocchi possono
      // riferirsi ai campi usando il sourcePath anziché l'id del template)
      return fieldMap[fid] ?? fieldMapBySourcePath[fid];
    })
    .filter((f): f is FieldValueWithProvenance => f != null);

  let content = block.content ?? "";
  // Costruisci una mappa di tutti i nomi placeholder -> valore.
  // I placeholder nel contenuto possono usare sia l'id del campo che il sourcePath.
  const replacements: Record<string, string> = {};
  for (const field of blockFields) {
    const displayValue = field.value != null ? field.value : "[non specificato]";
    replacements[field.fieldId] = displayValue;
    if (field.sourcePath) {
      replacements[field.sourcePath] = displayValue;
    }
  }
  // Sostituisce tutti i placeholder nel contenuto
  for (const [placeholder, value] of Object.entries(replacements)) {
    content = content.replace(new RegExp(`\\{${placeholder}\\}`, "g"), value);
  }

  return {
    blockId: block.id,
    type: block.type,
    title: block.title,
    content,
    fields: blockFields,
    children: undefined,
    optional: block.optional,
  };
}

/**
 * Renderisce l'intero template in un'anteprima documento.
 */
export function renderTemplatePreview(
  template: TemplateDefinition,
  project: any,
  draft: DocumentDraft | null,
  fieldValues: Record<string, string>,
  fieldConfirmations: Record<string, boolean>,
  validationResults: FieldValidationResult[],
): RenderedBlock[] {
  const blockMap: Record<string, TemplateBlock> = {};
  for (const block of template.blocks) {
    blockMap[block.id] = block;
    if (block.children) {
      for (const childId of block.children) {
        const child = template.blocks.find((b) => b.id === childId);
        if (child) blockMap[childId] = child;
      }
    }
  }

  // Costruisci la mappa dei campi con provenienza
  const fieldMap: Record<string, FieldValueWithProvenance> = {};
  const fieldMapBySourcePath: Record<string, FieldValueWithProvenance> = {};
  for (const field of template.fields) {
    const projectValue = resolveSourcePath(project, field.sourcePath);
    const userValue = fieldValues[field.id] ?? null;
    const userModified = userValue != null && userValue !== "" && userValue !== projectValue;

    const entry: FieldValueWithProvenance = {
      fieldId: field.id,
      label: field.label,
      value: userModified ? userValue : projectValue,
      provenance: determineProvenance(field, projectValue, userValue, userModified),
      category: field.category,
      confirmed: !!fieldConfirmations[field.id],
      validationResult: validationResults.find((vr) => vr.fieldId === field.id),
      sourcePath: field.sourcePath,
      helpText: field.helpText,
    };

    fieldMap[field.id] = entry;
    if (field.sourcePath) {
      fieldMapBySourcePath[field.sourcePath] = entry;
    }
  }

  // Applica i valori della bozza se presente
  if (draft) {
    for (const fieldResult of draft.fields) {
      const fieldKey = fieldResult.field.documentField ?? fieldResult.field.id;
      const field = template.fields.find((f) => f.id === fieldKey);
      if (field) {
        fieldMap[field.id] = {
          ...fieldMap[field.id],
          value: fieldResult.userValue ?? fieldResult.value,
          provenance: fieldResult.userModified ? "modified" : fieldMap[field.id].provenance,
          confirmed: fieldMap[field.id].confirmed,
          userModified: fieldResult.userModified,
        };
        if (field.sourcePath) {
          fieldMapBySourcePath[field.sourcePath] = fieldMap[field.id];
        }
      }
    }
  }

  // Renderisci i blocchi in ordine
  const rendered: RenderedBlock[] = [];
  for (const block of template.blocks) {
    rendered.push(renderBlock(block, fieldMap, fieldMapBySourcePath));
    if (block.children) {
      for (const childId of block.children) {
        const childBlock = blockMap[childId];
        if (childBlock) {
          rendered.push(renderBlock(childBlock, fieldMap, fieldMapBySourcePath));
        }
      }
    }
  }

  return rendered;
}

/**
 * Converte i risultati del mapping in FieldValueWithProvenance.
 */
export function mappingResultsToFieldValues(
  mappingFields: { field: TemplateField; value: string | null; userModified: boolean; userValue?: string }[],
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const mf of mappingFields) {
    const fieldId = mf.field.documentField || mf.field.id;
    if (mf.userModified && mf.userValue != null) {
      values[fieldId] = mf.userValue;
    } else if (mf.value != null) {
      values[fieldId] = mf.value;
    }
  }
  return values;
}

/**
 * Estrae i conferme di campo da una bozza.
 */
export function draftToFieldConfirmations(draft: DocumentDraft): Record<string, boolean> {
  const confirmations: Record<string, boolean> = {};
  for (const field of draft.fields) {
    const fieldKey = field.field.documentField ?? field.field.id;
    confirmations[fieldKey] = field.userModified ?? false;
  }
  return confirmations;
}
