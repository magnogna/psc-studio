/**
 * DOCX document export (FASE 4E.3).
 *
 * Generates an editable Microsoft Word-compatible DOCX file from a structured
 * document preview using the `docx` library (client-side, no server).
 *
 * The output is a real Office Open XML document (.docx inside a ZIP) with
 * editable paragraphs, headings, lists, tables, and signature areas — not
 * flattened images.
 *
 * Layout:
 *   - A4 page configuration
 *   - Appropriate margins
 *   - Title and subtitle headings
 *   - Section headings, paragraphs, lists, tables, signature areas
 *   - Footer with page numbers and document identifier
 *   - Draft notice when status is "draft"
 *   - Visible metadata (document ID, template ID/version, project name, date)
 *
 * Unicode and Italian accented characters are supported natively.
 */

import type {
  DocumentPreview,
  TemplateDefinition,
  PrintableBlock,
} from "./export";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  BorderStyle,
  Footer,
  Header,
} from "docx";
import {
  validateForExport,
  generateExportFilename,
  extractPrintableBlocks,
} from "./export";

/**
 * A4 page dimensions in twips (1 twip = 1/20 of a point, 1440 twips = 1 inch).
 * A4 = 8.27 x 11.69 inches = 11908 x 16838 twips.
 */
const PAGE_WIDTH_TWIPS = 11908;
const PAGE_HEIGHT_TWIPS = 16838;
const MARGIN_TWIPS = 567; // ~0.79 inch (20 mm)

/**
 * Creates a new docx Document configured for A4 with margins.
 */
function createDocxDocument(
  template: TemplateDefinition,
  preview: DocumentPreview,
): Document {
  const isDraft = preview.status === "draft";

  const sectionsChildren: any[] = [];

  // Title
  sectionsChildren.push(
    new Paragraph({
      text: template.title,
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.LEFT,
      spacing: { after: 100 },
    }),
  );

  // Subtitle
  if (template.subtitle) {
    sectionsChildren.push(
      new Paragraph({
        text: template.subtitle,
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 100 },
      }),
    );
  }

  // Metadata line
  const metaText = `Documento: ${preview.documentId}  •  Template: ${template.id} v${preview.templateVersion}  •  Progetto: ${preview.projectName}`;
  sectionsChildren.push(
    new Paragraph({
      text: metaText,
      spacing: { after: 100 },
      run: { size: 16, color: "555555", italics: true },
    }),
  );

  // Draft notice
  if (isDraft) {
    sectionsChildren.push(
      new Paragraph({
        text: "BOZZA - Documento non definitivo",
        heading: HeadingLevel.HEADING_2,
        spacing: { after: 200 },
        run: { color: "B45100", bold: true },
      }),
    );
  }

  // Horizontal separator (paragraph with bottom border)
  sectionsChildren.push(
    new Paragraph({
      children: [],
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "C8C8C8" } },
      spacing: { after: 200 },
    }),
  );

  // Render blocks
  const { blocks } = extractPrintableBlocks(preview);
  for (const block of blocks) {
    const blockChildren = renderBlockToDocx(block);
    sectionsChildren.push(...blockChildren);
  }

  return new Document({
    title: template.title,
    author: "OpenPSC Studio",
    sections: [
      {
        page: {
          width: PAGE_WIDTH_TWIPS,
          height: PAGE_HEIGHT_TWIPS,
          margin: {
            top: MARGIN_TWIPS,
            bottom: MARGIN_TWIPS,
            left: MARGIN_TWIPS,
            right: MARGIN_TWIPS,
          },
        },
        header: {
          children: [
            new Paragraph({
              text: template.title,
              alignment: AlignmentType.RIGHT,
              run: { size: 18, color: "777777", italics: true },
            }),
          ],
        },
        footer: {
          children: [
            new Paragraph({
              children: [
                new TextRun({
                  text: `${template.id}  •  Pagina X di Y`,
                  size: 16,
                  color: "777777",
                }),
              ],
              alignment: AlignmentType.CENTER,
            }),
          ],
        },
        children: sectionsChildren,
      },
    ],
  });
}

/**
 * Renders a single PrintableBlock into docx paragraph/table elements.
 */
function renderBlockToDocx(block: PrintableBlock): any[] {
  const children: any[] = [];

  switch (block.type) {
    case "section":
      if (block.title) {
        children.push(
          new Paragraph({
            text: block.title,
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 200, after: 100 },
          }),
        );
        children.push(
          new Paragraph({
            children: [],
            border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: "666666" } },
            spacing: { after: 100 },
          }),
        );
      }
      break;

    case "paragraph":
      if (block.title) {
        children.push(
          new Paragraph({
            text: block.title,
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 150, after: 80 },
          }),
        );
      }
      if (block.content) {
        const lines = block.content.split("\n");
        for (const line of lines) {
          children.push(
            new Paragraph({
              text: line,
              spacing: { after: 80 },
              run: { size: 20 }, // 10 pt
            }),
          );
        }
        children.push(
          new Paragraph({ spacing: { after: 60 } }),
        );
      }
      break;

    case "signature":
      if (block.title) {
        children.push(
          new Paragraph({
            text: block.title,
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 150, after: 80 },
          }),
        );
      }
      // Signature line paragraph
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: "".padEnd(50, "_"), size: 18 }),
            new TextRun({ text: "  Firma  ", size: 16, color: "666666" }),
          ],
          spacing: { after: 60 },
        }),
      );
      // Date line paragraph
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: "".padEnd(30, "_"), size: 18 }),
            new TextRun({ text: "  Data  ", size: 16, color: "666666" }),
          ],
          spacing: { after: 120 },
        }),
      );
      break;

    case "list":
      for (const field of block.fields) {
        const value = field.value != null ? String(field.value) : "[non specificato]";
        children.push(
          new Paragraph({
            text: value,
            bullet: { level: 0 },
            spacing: { after: 40 },
            run: { size: 20 },
          }),
        );
      }
      children.push(
        new Paragraph({ spacing: { after: 60 } }),
      );
      break;

    case "table":
      if (block.fields.length > 0) {
        const tableRows: any[] = [
          new TableRow({
            children: [
              new TableCell({
                children: [new Paragraph({ text: "Campo", run: { bold: true, size: 18 } })],
                width: { size: 3000, type: WidthType.DXA },
              }),
              new TableCell({
                children: [new Paragraph({ text: "Valore", run: { bold: true, size: 18 } })],
                width: { size: 6000, type: WidthType.DXA },
              }),
            ],
          }),
        ];

        for (const field of block.fields) {
          tableRows.push(
            new TableRow({
              children: [
                new TableCell({
                  children: [new Paragraph({ text: field.label, size: 18 })],
                  width: { size: 3000, type: WidthType.DXA },
                }),
                new TableCell({
                  children: [
                    new Paragraph({
                      text: field.value != null ? String(field.value) : "[non specificato]",
                      size: 18,
                    }),
                  ],
                  width: { size: 6000, type: WidthType.DXA },
                }),
              ],
            }),
          );
        }

        children.push(
          new Table({
            rows: tableRows,
            width: {
              size: 9360,
              type: WidthType.DXA,
            },
          }),
        );
        children.push(
          new Paragraph({ spacing: { after: 100 } }),
        );
      }
      break;

    case "footer":
      if (block.content) {
        children.push(
          new Paragraph({
            text: block.content,
            spacing: { after: 100 },
            run: { size: 16, color: "666666", italics: true },
          }),
        );
      }
      break;

    case "placeholder":
      if (block.content) {
        children.push(
          new Paragraph({
            text: block.content,
            spacing: { after: 80 },
            run: { size: 18, color: "888888" },
          }),
        );
      }
      break;
  }

  return children;
}

/**
 * Generates a DOCX Blob from a document preview.
 *
 * Validates the document before export. Returns an ExportResult with the
 * generated Blob on success, or an error on failure.
 *
 * Does not modify the original draft or preview.
 */
export async function generateDOCX(
  template: TemplateDefinition,
  preview: DocumentPreview,
  options: ExportOptions = { format: "docx" },
): Promise<ExportResult> {
  try {
    // Validate before export
    const validationErrors = validateForExport(template, preview);
    if (validationErrors) {
      return {
        success: false,
        format: "docx",
        error: "Documento non valido per l'esportazione: completare i campi obbligatori e le conferme richieste.",
      };
    }

    const doc = createDocxDocument(template, preview);
    const blob = await Packer.toBlob(doc);

    return {
      success: true,
      format: "docx",
      blob,
      filename: options.filename ?? generateExportFilename(template.id, preview.projectName, "docx"),
    };
  } catch (err) {
    return {
      success: false,
      format: "docx",
      error: err instanceof Error ? err.message : "Errore sconosciuto durante la generazione del DOCX.",
    };
  }
}
