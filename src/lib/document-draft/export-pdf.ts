/**
 * PDF document export (FASE 4E.3).
 *
 * Generates a printable A4 portrait PDF from a structured document preview
 * using jsPDF (client-side, no server).
 *
 * Layout:
 *   - A4, portrait orientation
 *   - 20 mm margins
 *   - Header with document title and subtitle on first page
 *   - Footer with page number and document identifier on every page
 *   - Section headings, paragraphs, lists, tables, signature areas
 *   - Draft notice when the document status is "draft"
 *   - Visible metadata (document ID, template ID/version, project name, date)
 *
 * All text uses jsPDF's built-in "helvetica" font which supports Latin-1,
 * covering Italian accented characters (à, è, é, ì, ò, ù).
 *
 * Tables are rendered manually to avoid external table plugin dependencies.
 */

import { jsPDF } from "jspdf";
import type {
  DocumentPreview,
  TemplateDefinition,
  PrintableBlock,
} from "./export";
import {
  validateForExport,
  generateExportFilename,
  extractPrintableBlocks,
} from "./export";

/**
 * PDF page dimensions (A4 in mm).
 */
const PAGE_WIDTH_MM = 210;
const PAGE_HEIGHT_MM = 297;
const MARGIN_MM = 20;
const CONTENT_WIDTH_MM = PAGE_WIDTH_MM - 2 * MARGIN_MM;

/**
 * Font family registered for Unicode support (Italian accented characters).
 * jsPDF's built-in "helvetica" supports Latin-1 which covers Italian.
 */
const FONT_FAMILY = "helvetica";

/**
 * Creates a new jsPDF instance configured for A4 portrait.
 */
function createPDFDocument(): jsPDF {
  return new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });
}

/**
 * Adds the document header (title, subtitle, metadata) to the first page.
 */
function addDocumentHeader(
  doc: jsPDF,
  template: TemplateDefinition,
  preview: DocumentPreview,
): number {
  let y = MARGIN_MM;

  // Document title
  doc.setFont(FONT_FAMILY, "bold");
  doc.setFontSize(16);
  doc.setTextColor(30, 30, 30);
  doc.text(template.title, MARGIN_MM, y);
  y += 10;

  // Subtitle
  if (template.subtitle) {
    doc.setFont(FONT_FAMILY, "normal");
    doc.setFontSize(10);
    doc.setTextColor(80, 80, 80);
    doc.text(template.subtitle, MARGIN_MM, y);
    y += 6;
  }

  // Metadata line: template ID / version / document ID / project
  doc.setFont(FONT_FAMILY, "normal");
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  const metaLine = `Documento: ${preview.documentId}  •  Template: ${template.id} v${preview.templateVersion}  •  Progetto: ${preview.projectName}`;
  doc.text(metaLine, MARGIN_MM, y);
  y += 8;

  // Draft status notice
  if (preview.status === "draft") {
    doc.setFont(FONT_FAMILY, "bold");
    doc.setFontSize(9);
    doc.setTextColor(180, 80, 0);
    doc.text("BOZZA - Documento non definitivo", MARGIN_MM, y);
    y += 7;
  }

  // Separator line
  doc.setDrawColor(200, 200, 200);
  doc.line(MARGIN_MM, y, PAGE_WIDTH_MM - MARGIN_MM, y);
  y += 10;

  return y;
}

/**
 * Adds page footers (page number, document ID) to every page.
 */
function addPageFooters(
  doc: jsPDF,
  templateId: string,
): void {
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const y = PAGE_HEIGHT_MM - 12;
    doc.setDrawColor(200, 200, 200);
    doc.line(MARGIN_MM, y, PAGE_WIDTH_MM - MARGIN_MM, y);
    doc.setFont(FONT_FAMILY, "normal");
    doc.setFontSize(7);
    doc.setTextColor(120, 120, 120);
    doc.text(
      `Pagina ${i} di ${pageCount}`,
      PAGE_WIDTH_MM - MARGIN_MM,
      y + 6,
      { align: "right" },
    );
    doc.text(templateId, MARGIN_MM, y + 6);
  }
}

/**
 * Adds a section heading block.
 */
function addSectionBlock(
  doc: jsPDF,
  block: PrintableBlock,
  y: number,
): number {
  if (block.title) {
    doc.setFont(FONT_FAMILY, "bold");
    doc.setFontSize(12);
    doc.setTextColor(30, 30, 30);
    doc.text(block.title, MARGIN_MM, y);
    y += 7;
    doc.setDrawColor(100, 100, 100);
    doc.line(MARGIN_MM, y, PAGE_WIDTH_MM - MARGIN_MM, y);
    y += 6;
  }
  return y;
}

/**
 * Adds a paragraph block with inline field value substitution.
 */
function addParagraphBlock(
  doc: jsPDF,
  block: PrintableBlock,
  y: number,
): number {
  const content = block.content || "";

  const lines = doc.splitTextToSize(content, CONTENT_WIDTH_MM, {
    font: FONT_FAMILY,
    fontSize: 10,
  });

  doc.setFont(FONT_FAMILY, "normal");
  doc.setFontSize(10);
  doc.setTextColor(30, 30, 30);

  for (const line of lines) {
    if (y > PAGE_HEIGHT_MM - MARGIN_MM - 15) {
      doc.addPage();
      y = MARGIN_MM + 5;
    }
    doc.text(line, MARGIN_MM, y);
    y += 5.5;
  }

  y += 4;
  return y;
}

/**
 * Adds a signature block.
 */
function addSignatureBlock(
  doc: jsPDF,
  block: PrintableBlock,
  y: number,
): number {
  if (block.title) {
    doc.setFont(FONT_FAMILY, "bold");
    doc.setFontSize(11);
    doc.setTextColor(30, 30, 30);
    doc.text(block.title, MARGIN_MM, y);
    y += 6;
  }

  // Signature line
  const sigWidth = 60;
  const sigX = PAGE_WIDTH_MM - MARGIN_MM - sigWidth;
  doc.setDrawColor(80, 80, 80);
  doc.line(sigX, y, PAGE_WIDTH_MM - MARGIN_MM, y);
  doc.setFont(FONT_FAMILY, "normal");
  doc.setFontSize(8);
  doc.setTextColor(80, 80, 80);
  doc.text("Firma", sigX + sigWidth / 2 - 10, y + 4, { align: "center" });
  y += 10;

  // Date line
  const dateWidth = 40;
  const dateX = PAGE_WIDTH_MM - MARGIN_MM - dateWidth;
  doc.line(dateX, y, PAGE_WIDTH_MM - MARGIN_MM, y);
  doc.text("Data", dateX + dateWidth / 2 - 10, y + 4, { align: "center" });
  y += 10;

  return y;
}

/**
 * Adds a list block.
 */
function addListBlock(
  doc: jsPDF,
  block: PrintableBlock,
  y: number,
): number {
  const fields = block.fields;
  if (fields.length === 0) {
    return y;
  }

  doc.setFont(FONT_FAMILY, "normal");
  doc.setFontSize(10);
  doc.setTextColor(30, 30, 30);

  for (const field of fields) {
    const value = field.value != null ? String(field.value) : "[non specificato]";
    const listItem = `• ${value}`;

    if (y > PAGE_HEIGHT_MM - MARGIN_MM - 15) {
      doc.addPage();
      y = MARGIN_MM + 5;
    }

    const lines = doc.splitTextToSize(listItem, CONTENT_WIDTH_MM - 5, {
      font: FONT_FAMILY,
      fontSize: 10,
    });
    for (const line of lines) {
      doc.text(line, MARGIN_MM + 5, y);
      y += 5.5;
    }
  }

  y += 4;
  return y;
}

/**
 * Adds a table block (manual rendering, two columns: Field | Value).
 */
function addTableBlock(
  doc: jsPDF,
  block: PrintableBlock,
  y: number,
): number {
  const fields = block.fields;
  if (fields.length === 0) {
    return y;
  }

  const col1Width = 60;
  const col2Width = CONTENT_WIDTH_MM - col1Width;
  const rowHeight = 7;
  const headerHeight = 8;

  // Check page space for header + at least one row
  if (y > PAGE_HEIGHT_MM - MARGIN_MM - headerHeight - rowHeight) {
    doc.addPage();
    y = MARGIN_MM + 5;
  }

  // Table header
  doc.setFillColor(230, 230, 230);
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.3);
  doc.rect(MARGIN_MM, y, col1Width, headerHeight, "FD");
  doc.rect(MARGIN_MM + col1Width, y, col2Width, headerHeight, "FD");

  doc.setFont(FONT_FAMILY, "bold");
  doc.setFontSize(9);
  doc.setTextColor(50, 50, 50);
  doc.text("Campo", MARGIN_MM + 3, y + 5.5);
  doc.text("Valore", MARGIN_MM + col1Width + 3, y + 5.5);
  y += headerHeight;

  // Table body rows
  for (let i = 0; i < fields.length; i++) {
    const field = fields[i];
    const label = field.label;
    const value = field.value != null ? String(field.value) : "[non specificato]";

    // Check page space before each row
    if (y > PAGE_HEIGHT_MM - MARGIN_MM - rowHeight) {
      doc.addPage();
      y = MARGIN_MM + 5;
    }

    const rowFill = i % 2 === 1 ? [245, 245, 245] : [255, 255, 255];
    doc.setFillColor(rowFill[0], rowFill[1], rowFill[2]);
    doc.rect(MARGIN_MM, y, col1Width, rowHeight, "F");
    doc.rect(MARGIN_MM + col1Width, y, col2Width, rowHeight, "F");

    doc.setDrawColor(150, 150, 150);
    doc.line(MARGIN_MM, y + rowHeight, PAGE_WIDTH_MM - MARGIN_MM, y + rowHeight);

    doc.setFont(FONT_FAMILY, "normal");
    doc.setFontSize(9);
    doc.setTextColor(30, 30, 30);

    // Split label and value if they don't fit
    const labelLines = doc.splitTextToSize(label, col1Width - 6, {
      font: FONT_FAMILY,
      fontSize: 9,
    });
    const valueLines = doc.splitTextToSize(value, col2Width - 6, {
      font: FONT_FAMILY,
      fontSize: 9,
    });

    const maxLines = Math.max(labelLines.length, valueLines.length);
    const rowY = y + 4;

    doc.text(labelLines, MARGIN_MM + 3, rowY);
    doc.text(valueLines, MARGIN_MM + col1Width + 3, rowY);

    y += rowHeight;
  }

  y += 6;
  return y;
}

/**
 * Adds a footer block.
 */
function addFooterBlock(
  doc: jsPDF,
  block: PrintableBlock,
  y: number,
): number {
  const content = block.content || "";
  if (!content) {
    return y;
  }

  doc.setFont(FONT_FAMILY, "italic");
  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  const lines = doc.splitTextToSize(content, CONTENT_WIDTH_MM, {
    font: FONT_FAMILY,
    fontSize: 8,
  });
  for (const line of lines) {
    if (y > PAGE_HEIGHT_MM - MARGIN_MM - 10) {
      doc.addPage();
      y = MARGIN_MM + 5;
    }
    doc.text(line, MARGIN_MM, y);
    y += 4.5;
  }
  y += 4;
  return y;
}

/**
 * Adds a placeholder block.
 */
function addPlaceholderBlock(
  doc: jsPDF,
  block: PrintableBlock,
  y: number,
): number {
  const content = block.content || `[${block.blockId}]`;
  doc.setFont(FONT_FAMILY, "normal");
  doc.setFontSize(9);
  doc.setTextColor(120, 120, 120);
  const lines = doc.splitTextToSize(content, CONTENT_WIDTH_MM, {
    font: FONT_FAMILY,
    fontSize: 9,
  });
  for (const line of lines) {
    if (y > PAGE_HEIGHT_MM - MARGIN_MM - 10) {
      doc.addPage();
      y = MARGIN_MM + 5;
    }
    doc.text(line, MARGIN_MM, y);
    y += 5;
  }
  y += 4;
  return y;
}

/**
 * Renders all printable blocks to the PDF document.
 */
function renderBlocksToPDF(
  doc: jsPDF,
  blocks: PrintableBlock[],
): void {
  let y = MARGIN_MM + 10; // start below header area

  for (const block of blocks) {
    if (y > PAGE_HEIGHT_MM - MARGIN_MM - 20) {
      doc.addPage();
      y = MARGIN_MM + 5;
    }

    switch (block.type) {
      case "section":
        y = addSectionBlock(doc, block, y);
        break;
      case "paragraph":
        y = addParagraphBlock(doc, block, y);
        break;
      case "signature":
        y = addSignatureBlock(doc, block, y);
        break;
      case "list":
        y = addListBlock(doc, block, y);
        break;
      case "table":
        y = addTableBlock(doc, block, y);
        break;
      case "footer":
        y = addFooterBlock(doc, block, y);
        break;
      case "placeholder":
        y = addPlaceholderBlock(doc, block, y);
        break;
    }
  }
}

/**
 * Generates a PDF Blob from a document preview.
 *
 * Validates the document before export. Returns an ExportResult with the
 * generated Blob on success, or an error on failure.
 *
 * Does not modify the original draft or preview.
 */
export function generatePDF(
  template: TemplateDefinition,
  preview: DocumentPreview,
  options: ExportOptions = { format: "pdf" },
): ExportResult {
  try {
    // Validate before export
    const validationErrors = validateForExport(template, preview);
    if (validationErrors) {
      return {
        success: false,
        format: "pdf",
        error: "Documento non valido per l'esportazione: completare i campi obbligatori e le conferme richieste.",
      };
    }

    const doc = createPDFDocument();

    // Add header on first page
    let y = addDocumentHeader(doc, template, preview);

    // Extract printable blocks
    const { blocks } = extractPrintableBlocks(preview);

    // Render blocks
    renderBlocksToPDF(doc, blocks);

    // Add page footers
    addPageFooters(doc, template.id);

    // Generate Blob
    const pdfBlob = doc.output("blob");

    return {
      success: true,
      format: "pdf",
      blob: pdfBlob,
      filename: options.filename ?? generateExportFilename(template.id, preview.projectName, "pdf"),
    };
  } catch (err) {
    return {
      success: false,
      format: "pdf",
      error: err instanceof Error ? err.message : "Errore sconosciuto durante la generazione del PDF.",
    };
  }
}
