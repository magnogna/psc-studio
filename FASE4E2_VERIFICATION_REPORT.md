# FASE 4E.2 — Functional Verification and Regression Audit Report

## Executive Summary

- **Tests**: 646 passed across 40 test files (84 new audit tests added; all pre-existing tests continue to pass)
- **Build**: `bun run build` — successful
- **Browser verification**: Not available (no Playwright or browser automation installed in this environment)
- **Real Vault / PSC data**: None accessed or modified

---

## 1. Catalog Inventory

All 14 document types are registered in `TEMPLATE_DEFINITIONS` and `CATALOG_ENTRIES`.

| # | ID | Title | Category | Author Role | Recipient Role | Version | Status |
|---|----|-------|----------|-------------|----------------|---------|--------|
| 1 | RLV-001 | Incarico RLV (Responsabile dei Lavori) | Nomine e incarichi | Committente | Responsabile dei Lavori | 1.0.0 | published |
| 2 | CSP-001 | Designazione CSP | Nomine e incarichi | Committente | CSP | 1.0.0 | published |
| 3 | CSE-001 | Designazione CSE | Nomine e incarichi | Committente | CSE | 1.0.0 | published |
| 4 | PSC-001 | Trasmissione PSC all'impresa esecutrice | Piani della sicurezza | Committente | Impresa esecutrice | 1.0.0 | published |
| 5 | VERB-CSE-001 | Verbale di visita [CONFORME] | Vigilanza | Coordinatore Esecuzione | Committente / Impresa esecutrice | 1.0.0 | published |
| 6 | NOM-CSE-001 | Comunicazione nomina CSE | Comunicazioni | Committente | Committente | 1.0.0 | draft |
| 7 | TRAS-DOC-001 | Trasmissione documentazione di sicurezza | Trasmissioni | CSE | Committente | 1.0.0 | draft |
| 8 | VERB-COORD-001 | Verbale di coordinamento | Verbali | CSE | Committente / Imprese esecutrici | 1.0.0 | draft |
| 9 | RICH-DOC-001 | Richiesta documentazione all'impresa | Richieste | CSE | Impresa esecutrice | 1.0.0 | draft |
| 10 | COMM-NC-001 | Comunicazione di non conformità | Comunicazioni | CSE | Impresa esecutrice / Committente | 1.0.0 | draft |
| 11 | REG-VERIF-001 | Registro delle verifiche | Registri | CSE | Committente | 1.0.0 | draft |
| 12 | VERB-SOSP-001 | Verbale di sospensione o ripresa lavorazioni | Verbali | CSE / Committente | Impresa esecutrice | 1.0.0 | draft |
| 13 | COMM-COMM-001 | Comunicazione al committente | Comunicazioni | CSE | Committente | 1.0.0 | draft |
| 14 | ATT-REC-001 | Attestazione di ricezione documentazione | Attestazioni | Committente | CSE | 1.0.0 | draft |

**Verification**: All 14 have stable IDs, Italian titles, categories, author roles, versions matching semver pattern, at least one field, and at least one block. Required fields have either a `sourcePath` (mappable) or `sourcePath: null` (manual-only).

**Status**: Implemented and automatically tested.

---

## 2. Template Completeness

### Block types used
- `section` — used in intestazione, oggettoLavori, dati cantiere blocks
- `paragraph` — used for narrative content with placeholders
- `signature` — used for firma blocks (firmaResponsabile, firmaCommittente, firmaCSE)

### Unsupported block types
- `placeholder`, `list`, `table`, `footer` — defined in `TemplateBlockType` union but **not used by any template**. These are declared but unused.

### Defects found and fixed
- **PSC-001 template**: Referenced `lavoro.indirizzo`, `lavoro.citta`, `lavoro.provincia` in content and block fields but these fields were missing from the template's `fields` array. Added `COMMON_FIELDS.lavoroIndirizzo`, `COMMON_FIELDS.lavoroCitta`, `COMMON_FIELDS.lavoroProvincia` to PSC-001.
- **intestazione block**: Was missing `content` property entirely. Added placeholder content.
- **Signature blocks**: Block fields reference sourcePath-style names (e.g., `responsabile.nome`) but TemplateField IDs differ (e.g., `rlv.nome`). Fixed `renderBlock` to fall back to `sourcePath` lookup when `fieldId` lookup fails.

**Status**: Implemented and automatically tested, but `placeholder`/`list`/`table`/`footer` block types are declared yet unused (documented limitation).

---

## 3. PSC Mapping Verification

Mappings exist for 5 of 14 types (the original FASE 4E.1 types). The 9 new draft types have no PSC mapping and rely entirely on manual input.

### Mapping verification results

| Mapping | Committente | Lavoro/Cantiere | Responsabile | Impresa esecutrice |
|---------|-------------|-----------------|--------------|-------------------|
| RLV-001 | ragioneSociale, indirizzo, citta, provincia, partitaIva, codiceFiscale, fax | oggetto, indirizzo, citta, provincia, importo, dataInizio, dataFine | nome, cognome, qualifica | — |
| CSP-001 | ragioneSociale, indirizzo, citta, provincia | oggetto, indirizzo, citta, provincia | nome (as csp.nome), cognome, qualifica | — |
| CSE-001 | ragioneSociale, indirizzo, citta, provincia | oggetto, indirizzo | nome (as cse.nome), cognome, qualifica | — |
| PSC-001 | ragioneSociale, indirizzo, citta | oggetto, indirizzo, citta, provincia, importo | — | ragioneSociale, indirizzo |
| VERB-CSE-001 | — | oggetto, citta | nome (as cse.nome), cognome | — |

**Source property correctness**: All `sourcePath` values correctly point to nested project properties (e.g., `committente.ragioneSociale` → `project.committente.ragioneSociale`).

**Missing-value behavior**: `mapProjectToDocument` returns `status: "missing"` for required fields with null source values, and `status: "optional"` for optional fields with null values. `canGenerate` is `false` when any required field is missing.

**Source section resolution**: `findSourceSection` matches the last path segment against DSF2 section field names. Works when names align (e.g., `ragioneSociale` in `CollectionComm`).

### Defect found and fixed
- **PSC_FIELDS missing fields**: `lavoro.indirizzo`, `lavoro.citta`, `lavoro.provincia` were missing from `PSC_FIELDS` but referenced by the PSC-001 template. Added to mappings.

**Status**: Implemented and automatically tested.

---

## 4. Provenance Verification

`determineProvenance` logic (in `template.ts`):

| Case | Project Value | User Value | User Modified | Result |
|------|--------------|------------|---------------|--------|
| 1. PSC value, unmodified | "Edilizia Rossi" | null | false | `project` |
| 2. Absent PSC, manual entry | null | "Nuova Impresa" | true | `user` |
| 3. PSC value, manually modified | "Edilizia Rossi" | "Edilizia Rossi MOD" | true | `modified` |
| 4. Absent PSC, left empty | null | null | false | `missing` |
| 5. Value confirmed | any | any | any | confirmed flag set independently |

**Defect found and fixed**: Originally, case 2 returned `"modified"` because `userModified` was true (userValue !== null projectValue). Fixed to check project value first: if project value exists and user changed it → `"modified"`; if no project value and user entered → `"user"`.

Original imported value and modified value remain distinguishable: `provenance` field reports `"modified"`, `sourcePath` still points to the original project field, and `userValue` vs `value` distinction is preserved in `FieldResult`.

**Status**: Implemented and automatically tested.

---

## 5. Template Rendering Results

All 14 templates render without errors. Verified:

- **Header content**: Substituted committente data correctly (e.g., "Costruzioni Alpha SRL, Via delle Industrie 45, Milano (MI)")
- **Paragraphs**: All `{placeholder}` substitutions resolved; no unresolved placeholders remain
- **Source-path placeholders**: Both `field.id` and `field.sourcePath` placeholder names resolve correctly (e.g., `{responsabile.nome}` resolves even though TemplateField id is `rlv.nome`)
- **Optional blocks**: `optional` flag propagated correctly
- **Signature blocks**: Fields populated correctly after sourcePath fallback fix
- **No empty headings**: All block titles are non-empty strings
- **No duplicate content**: Each block renders once; child blocks rendered separately when `children` defined

**Defect found and fixed**: `renderBlock` only looked up fields by `field.id`, but blocks use sourcePath-style references (e.g., `responsabile.nome` vs id `rlv.nome`). Added `fieldMapBySourcePath` fallback.

**Status**: Implemented and automatically tested.

---

## 6. Validation and Manual Confirmation Results

| Scenario | Result |
|----------|--------|
| All required fields filled + confirmed | `valid: true` |
| Missing required field | `valid: false`, in `missingRequired` |
| Missing manual confirmation (required field) | `valid: false`, in `missingConfirmation` |
| Optional field empty | Does not block validation |
| Optional field with manualConfirmation=true | Does NOT block validation (confirmation check only for required) |
| Invalid pattern value | `valid: false` with error message |
| `areRequiredFieldsFilled` | Correctly returns true/false |
| `areManualConfirmationsDone` | Checks ALL manualConfirmation fields |
| `getFieldsRequiringAction` | Returns missing required + unconfirmed manual fields |

**Defect found and fixed**: `validateTemplateFields` checked `manualConfirmation` for ALL fields (including optional), which could block validation on optional fields. Fixed to only check confirmation for `category === "required"` fields.

`areManualConfirmationsDone` and `getFieldsRequiringAction` still check all manualConfirmation fields (by design — these report on confirmation state, not validation blocking).

**Status**: Implemented and automatically tested.

---

## 7. Preview Verification

Previews generated successfully for all 14 template types. Verified:

- **Uses actual project object**: `generateDocumentPreview` uses `projectParam` when provided; only falls back to minimal empty project when omitted.
- **Correct field substitutions**: All placeholders resolved with project data
- **Correct provenance**: `project` / `user` / `modified` / `missing` as appropriate
- **Correct validation status**: `validation.valid`, `missingRequired`, `missingConfirmation` populated
- **Correct `canPreview`**: `true` only when valid and no missing required
- **Document metadata**: `documentId`, `templateId`, `templateVersion`, `projectId`, `projectName`, `status` all correct

**Defect found and fixed**: `generateDocumentPreview` previously created a minimal empty project `{committente: {}, lavoro: {}, sections: []}` ignoring the supplied project. Fixed to use `projectParam ?? minimalProject`.

**Status**: Implemented and automatically tested.

---

## 8. Draft Persistence Verification

Tests performed with an isolated in-memory Vault test double (no real Vault interaction):

| Test | Result |
|------|--------|
| Draft creation in memory | Correct id, status, provenance, fields |
| Template version preservation | `mappingSchemaVersion: "1.0.0"` preserved |
| Provenance preservation | `projectId`, `projectName`, `documentType` preserved |
| Manual confirmation preservation | `userModified` / `userValue` preserved in draft fields |
| Draft update | Status and fields updated; provenance preserved |
| Draft deletion | Removed from store |
| Locked Vault | `saveDraft` returns error; `isVaultReady` returns `ready: false` |
| Unlocked Vault | Store and retrieve successful |
| No auto-persistence | `renderTemplatePreview` and `generateDocumentPreview` are pure functions; no Vault calls |

**Status**: Implemented and automatically tested (with test double; real Vault not accessed per safety constraints).

---

## 9. Browser Verification

**Not available.** No Playwright or browser automation tooling is installed in this environment (`node_modules/.bin` contains only `vitest`, no `playwright`).

Manual verification steps needed for browser-level checks:
1. Navigate to `/documenti` — catalog should list all 14 templates (5 published, 9 draft)
2. Click each template — editor should open with correct fields
3. Edit a mapped field — provenance should show "modified"
4. Enter value in manual-only field — provenance should show "user"
5. Leave required field empty — validation error should appear
6. Leave required manual confirmation unchecked — "Conferma richiesta" alert should appear
7. Click "Salva bozza" — should succeed only if Vault unlocked; error if locked
8. Reopen saved draft — values and confirmations should be preserved

**Status**: Not implemented (no browser automation available); manual steps documented above.

---

## 10. Defects Discovered and Fixes Applied

| # | File | Defect | Fix |
|---|------|--------|-----|
| 1 | `template.ts` | `determineProvenance` returned "modified" when user entered a value where none existed (case 2 should be "user") | Check project value first; return "modified" only when project value existed and was changed |
| 2 | `template.ts` | `renderBlock` looked up fields only by `field.id`, but blocks use sourcePath-style names (e.g., `responsabile.nome` vs id `rlv.nome`) | Added `fieldMapBySourcePath` fallback lookup |
| 3 | `template.ts` | `renderTemplatePreview` draft loop used `fieldResult.field.id` (undefined on MappedField) | Changed to `fieldResult.field.documentField ?? fieldResult.field.id` |
| 4 | `template.ts` | `draftToFieldConfirmations` used `field.field.id` | Changed to `field.field.documentField ?? field.field.id` |
| 5 | `preview.ts` | `generateDocumentPreview` draft extraction used `fieldResult.field.id` | Changed to `fieldResult.field.documentField ?? fieldResult.field.id` |
| 6 | `preview.ts` | `generateDocumentPreview` ignored supplied project, creating minimal empty project | Uses `projectParam ?? minimalProject` |
| 7 | `mappings.ts` | `PSC_FIELDS` missing `lavoro.indirizzo`, `lavoro.citta`, `lavoro.provincia` | Added all three fields |
| 8 | `catalog.ts` | PSC-001 template `fields` array missing `lavoroIndirizzo`, `lavoroCitta`, `lavoroProvincia` | Added all three to fields array |
| 9 | `catalog.ts` | `intestazione` block missing `content` property | Added placeholder content |
| 10 | `template.test.ts` | Test used `field.field.id` instead of `documentField` | Fixed to `field.field.documentField ?? field.field.id` |
| 11 | `preview.test.ts` | `areManualConfirmationsDone` test didn't confirm all manual fields | Added all manualConfirmation fields to confirmations |

---

## 11. Exact Test Results

```
Test Files  40 passed (40)
Tests       646 passed (646)
Duration    ~11.5s
```

- 39 pre-existing test files: 562 tests (all passing)
- 1 new audit test file (`faise4e2-audit.test.ts`): 84 tests (all passing)

---

## 12. Exact Build Result

```
✓ built in 1.07s
[copy-data] copiato D:\Progetti\Coding\psc-studio\data → D:\Progetti\Coding\psc-studio\dist\data
```

Production build succeeds with no errors.

---

## 13. Remaining Limitations

1. **Unused block types**: `placeholder`, `list`, `table`, `footer` are declared in `TemplateBlockType` but not used by any template.
2. **No mappings for 9 draft types**: NOM-CSE-001, TRAS-DOC-001, VERB-COORD-001, RICH-DOC-001, COMM-NC-001, REG-VERIF-001, VERB-SOSP-001, COMM-COMM-001, ATT-REC-001 have no PSC mapping. They provide complete manual workflows (all fields with `sourcePath: null`), but cannot auto-populate from project data.
3. **No browser verification**: Playwright not installed; manual UI verification steps documented in Section 9.
4. **`findSourceSection` naming mismatch**: Compares sourcePath attribute names (camelCase, e.g., `ragioneSociale`) against DSF2 section attribute names (may differ, e.g., `RagSociale`). Returns `undefined` when names don't match. This is existing FASE 4E.1 behavior.
5. **Draft persistence tested with double only**: Real Vault not accessed per safety constraints.

---

## 14. Confirmations

- **No real Vault or user data was accessed or modified.** All tests use synthetic fixtures and an isolated in-memory Vault test double.
- **No DSF2 parser/writer, cryptographic algorithm, or migration logic was modified.**
- **No dependencies were installed.**
- **No commit, push, or deployment occurred.**
- **All changes are uncommitted in the working directory.**

---

## 15. Conclusion

FASE 4E.2 is **implemented and functionally verified** for all core document generation, provenance, validation, and preview behavior. All 646 tests pass across 40 test files, and the production build succeeds.

**Authorization required before starting FASE 4E.3.**
