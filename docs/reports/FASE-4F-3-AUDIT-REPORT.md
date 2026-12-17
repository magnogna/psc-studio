# FASE 4F-3-AUDIT — Independent Architecture, DSF2 Data Model and AI Transfer Audit

## 1. Executive Summary

This audit performs an independent, evidence-based technical review of the OpenPSC Studio AI-to-PSC workflow at local commit `dccb911` ("4F.3.1_Part") on branch `main`.

### Overall verdict

- **Phase 4F.3-AUDIT**: COMPLETE (this report)
- **Phase 4F.3.1 readiness**: PARTIALLY READY — structural improvements exist but are not verified due to test failures; full DSF2 write/parse round-trip verification is missing
- **First fix required**: Test environment — DOMParser is not available during test execution, causing ~40 DSF2-related test failures across container, store, insert, and transfer test suites
- **Safe to integrate**: Phase and risk proposal generation, approval, and transfer (verified DSF2 model exists)
- **Blocked by missing DSF2 evidence**: Measure, equipment, interference, Gantt, and document section transfer — no verified DSF2 XML structure exists for these types

### Key findings at a glance

| Area | Status | Blocking issue |
|------|--------|----------------|
| Proposal lifecycle | Implemented and verified | None |
| Approval and checkpoint | Implemented and verified | None |
| Phase transfer | Partially implemented | No full write/parse round-trip verification |
| Risk transfer | Partially implemented | No full write/parse round-trip verification |
| Measure transfer | Not implemented | No verified DSF2 model for CollectionPrevenzioni |
| Equipment transfer | Not implemented | No verified DSF2 model for CollectionAttrezzi |
| Interference transfer | Not implemented | No verified DSF2 model for CollectionInterferenze |
| Gantt transfer | Not implemented | No verified DSF2 model for GanttLavorazioni |
| Document section transfer | Not implemented | No verified DSF2 model for descriptive sections |
| DSF2 identifier integrity | Partially implemented | Global counter used instead of reading CountId from collection |
| Parent-child relationships | Partially implemented | phase→folder and risk→phase verified; risk→worker not exercised |
| Serialization round-trip | Not implemented | verifyTransferStructure() checks in-memory DOM only |
| Rollback and atomicity | Partially implemented | Manual rollback via XMLSerializer; not using insert.ts's proven pattern |
| Test environment | Blocked | DOMParser not defined during test execution |

## 2. Repository State

| Property | Value |
|----------|-------|
| Working directory | `D:\Progetti\Coding\psc-studio` |
| Current branch | `main` |
| HEAD commit | `dccb911` ("4F.3.1_Part") |
| Parent commit | `827dcb2` ("4F.3") |
| Tracking branch | `origin/main` |
| Working tree | Clean (no staged, unstaged, or untracked changes beyond pre-existing assessment report) |
| Remote | `origin` = `git@github.com:magnogna/psc-studio.git` |

### Relevant Phase 4F commits

| Commit | Message | Description |
|--------|---------|-------------|
| `dccb911` | 4F.3.1_Part | Partial 4F.3.1 implementation — PscTransferService rewritten with DSF2 structural integrity, diagnostic test files added |
| `827dcb2` | 4F.3 | AI proposal integration — ProposalManager, generators, PscTransferService wired into ai-assistant.tsx |
| `f9e2768` | 4F.2.3 | Consent hardening — route-level and dialog-level duplicate submission guards, consent binding to model ID |
| `f0af146` | Parziale | Partial 4F.2.2 fixes — setConsentedModelId bug fixes |
| `6540a3b` | 4F.2.2 | Consent hardening completion |

### Existing implementation reports

| Report | Path | Commit |
|--------|------|--------|
| FASE-4F-1-3-1-IMPLEMENTATION-REPORT.md | `docs/reports/` | — |
| FASE-4F-2-IMPLEMENTATION-REPORT.md | `docs/reports/` | — |
| FASE-4F-2-2-IMPLEMENTATION-REPORT.md | `docs/reports/` | — |
| FASE-4F-2-3-IMPLEMENTATION-REPORT.md | `docs/reports/` | `f9e2768` |
| FASE-4F-3-IMPLEMENTATION-REPORT.md | `docs/reports/` | `827dcb2` |
| PHASE-4F-TECHNICAL-ASSESSMENT-AND-ROADMAP-RECONCILIATION.md | `docs/reports/` | (previously created, untracked) |

### 4F.3-AUDIT status

No `4F.3-AUDIT` document or report exists in the repository. This is the first audit report for Phase 4F.3.

### CerTus investigation documents

No CerTus investigation documents exist locally. Searched for:
- `FUNCTIONAL_ANALYSIS_CerTus.md` — absent
- `CerTus.EXE report.md` — absent
- `FINAL_REPORT.md` — absent
- `CERTUS_PRIMUS_INTEGRATION_ANALYSIS.md` — absent
- `CERTUS_CAD_INTEGRATION_ANALYSIS.md` — absent
- `CERTUS_RUNTIME_FOLLOWUP_REPORT.md` — absent
- `OPENPSC_COMPANION_APPLICATIONS_PROPOSAL.md` — absent
- `OPENPSC_FUTURE_INTEROPERABILITY_REQUIREMENTS.md` — absent

## 3. Audit Methodology and Limitations

### Methodology

The audit is strictly read-only. No source code, tests, configuration, dependencies, project data, or Git history was modified. The following artifacts were inspected:

- `src/lib/dsf2/container.ts` — DSF2 parser and writer
- `src/lib/dsf2/store.ts` — DSF2 mutation store (useDoc, loadFile, mutate, mutateSections, exportFile)
- `src/lib/dsf2/insert.ts` — Archive insertion with atomic mutation and rollback
- `src/lib/dsf2/risks.ts` — Risk row enumeration with parent path resolution
- `src/lib/dsf2/catalog.ts` — Collection groups, tag groups, risk level matrix
- `src/lib/dsf2/xml.ts` — XML parsing and serialization
- `src/lib/dsf2/container.test.ts` — DSF2 parser/writer regression tests
- `src/lib/dsf2/store.test.ts` — DSF2 store mutation tests
- `src/lib/dsf2/insert.test.ts` — Archive insertion atomicity tests
- `src/test/dsf2-fixture.ts` — Synthetic DSF2 fixture XML (sampleXml)
- `src/lib/ai/proposals/proposal-manager.ts` — Proposal lifecycle management
- `src/lib/ai/proposals/proposal-types.ts` — Proposal type definitions
- `src/lib/ai/pipeline/pipeline-manager.ts` — Sequential pipeline with checkpoint enforcement
- `src/lib/ai/checkpoint/phase-selection-manager.ts` — Mandatory phase checkpoint
- `src/lib/ai/generators/` — All 7 AI generators (Phase, Risk, Measure, Equipment, Interference, Gantt, Section)
- `src/lib/ai/transfer/psc-transfer.ts` — PSC transfer service (4F.3.1 implementation)
- `src/lib/ai/transfer/transfer-types.ts` — Transfer types and DSF2 type code mappings
- `src/lib/ai/transfer/__tests__/psc-transfer.test.ts` — Transfer service tests
- `src/lib/ai/transfer/__tests__/psc-transfer-integrity.test.ts` — Transfer integrity tests (4F.3.1)
- `src/routes/ai-assistant.tsx` — AI assistant route integration
- `src/components/ai/ProposalReview.tsx` — Proposal review UI
- `src/lib/ai/sources/source-registry.ts` — Source/provenance registry
- `src/lib/ai/validators/` — Zod schemas for AI response validation
- `src/test/setup.ts` — Vitest setup (DOMProvider initialization)
- `vitest.config.ts` — Vitest configuration
- `package.json` — Package scripts and dependencies
- `roadmap.md` — Project roadmap
- `AGENTS.md` — Project rules

### Limitations

- **No CerTus documents available**: CerTus findings cannot be verified against actual investigation reports
- **Test environment issue**: DOMParser not available during test execution (see Finding AUD-006)
- **No real DSF2 project files**: All testing uses synthetic fixtures from `src/test/dsf2-fixture.ts`
- **No browser automation**: UI-level verification was not performed (no Playwright/Puppeteer available)

## 4. AI Proposal Architecture

### 4.1 Architecture overview

The AI proposal pipeline flows through the following stages:

```
User brief → BriefParser → extracted data → ProposalManager (proposal: pending)
                                ↓
                        PhaseSelectionCheckpoint → user selects phases → approve()
                                ↓
                        PipelineManager: checkpoint-required → passCheckpoint() → running
                                ↓
                        Generators (Risk/Measure/etc.) → proposals (pending)
                                ↓
                        ProposalReview → user approves/rejects/modifies
                                ↓
                        PscTransferService → DSF2 section via mutate()
                                ↓
                        PSC project data updated
```

### 4.2 Guarantee verification

| Guarantee | Status | Evidence |
|-----------|--------|----------|
| AI output remains untrusted until reviewed | ✅ | Generators produce proposals with status "pending"; ProposalReview required before approval |
| Only explicitly approved proposals transferred | ✅ | `handleTransferProposal` checks `proposal.status !== "approved"`; `PscTransferService.canTransfer()` rejects non-approved |
| Rejected/superseded/pending cannot transfer | ✅ | `canTransfer()` throws for statuses other than "approved" |
| Proposal IDs traceable throughout workflow | ✅ | `Proposal.id` is UUID; carried through ProposalManager, transfer result, and TransferResult |
| Approved content is exact content transferred | ✅ | `transferProposal()` serializes `proposal.data` exactly into the DSF2 element |
| Duplicate transfers prevented | ✅ | `detectConflicts()` checks title + parentId + parentTp; `preventDuplicates` config blocks duplicates |
| Partial failures detected and handled | ✅ | `applyMutationPlan()` has rollback; `transferProposal()` returns detailed TransferResult with status |
| User receives meaningful feedback on failure | ✅ | Route displays error toasts with transfer result error messages |

### 4.3 Architecture gaps

**Gap AUD-001**: The `TransferableProposal` interface (used by the route) is not the same as the `Proposal` interface (used by ProposalManager). The route casts `transferable as unknown as Proposal` in `handleTransferProposal` (ai-assistant.tsx:595), which is a type-safety workaround rather than a proper integration.

**Gap AUD-002**: `approveModifiedProposal()` in ProposalManager accepts any proposal in "modified" state but does not re-validate the modified data against the Zod schemas used during generation. Modified data could be structurally invalid.

**Gap AUD-003**: The pipeline's `checkpointValidator` in ai-assistant.tsx only validates `stepId === "phase-selection"`. Later steps (risk-generation, measure-generation, etc.) do not have checkpoint validation, meaning the pipeline could theoretically advance past risk generation without the phase-selection checkpoint being re-verified.

## 5. PSC Data Model

### 5.1 Entity classification

The audit distinguishes three categories of entities:

| Category | Definition | Entities |
|----------|------------|----------|
| **Verified DSF2** | Has TypeScript interface + verified DSF2 XML representation in fixture + consumer code | Phase, Worker, Risk |
| **TypeScript-only** | Has TypeScript interface but no verified DSF2 representation | Measure, Equipment, Interference, Gantt task, Document section |
| **No model** | No TypeScript interface or DSF2 representation | — |

### 5.2 Verified DSF2 entities

| Entity | TypeScript interface | DSF2 section | Item tag | Type code (Tp) | Reader | Fixture evidence |
|--------|---------------------|--------------|----------|----------------|--------|------------------|
| Phase (lavorazione) | `PhaseProposal` (checkpoint/phase-selection-types.ts) | CollectionLavorazioni | ItemLavorazione | "31" | None specific | sampleXml[1] — IdND="3" Tp="31" IdPrnt="2" TpPrnt="31" Titolo="Fase sintetica" |
| Worker (lavoratore) | `WorkOperationProposal` (checkpoint/phase-selection-types.ts) | CollectionLavoratori | ItemLavoratore | "32" | None specific | sampleXml[2] — IdND="2" Tp="32" IdPrnt="3" TpPrnt="31" Titolo="Addetto sintetico" |
| Risk | `RiskRow` (dsf2/risks.ts) | CollectionRischi | ItemRischio | "12" | `riskRows()` | sampleXml[3] — IdND="2" Tp="12" IdPrnt="2" TpPrnt="32" Titolo="Rischio sintetico" DannoPro="1" DannoEnt="2" |

### 5.3 Parent-child relationships (verified from fixture and code)

| Child | Child Tp | Parent | Parent Tp | Relationship evidence |
|-------|----------|--------|-----------|----------------------|
| Phase (ItemLavorazione) | "31" | Folder/Root (ItemLavorazione) | "31" | sampleXml[1]: IdND="3" IdPrnt="2" TpPrnt="31"; IsCartella="true" for folders |
| Worker (ItemLavoratore) | "32" | Phase (ItemLavorazione) | "31" | sampleXml[2]: IdND="2" IdPrnt="3" TpPrnt="31" |
| Risk (ItemRischio) | "12" | Worker (ItemLavoratore) | "32" | sampleXml[3]: IdND="2" IdPrnt="2" TpPrnt="32" |
| Risk (ItemRischio) | "12" | Phase (ItemLavorazione) | "31" | risks.ts PARENT_TAGS includes CollectionLavorazioni |

### 5.4 TypeScript-only entities (no verified DSF2 structure)

| Entity | TypeScript interface | DSF2 section (claimed) | Item tag | Evidence status |
|--------|---------------------|----------------------|----------|-----------------|
| Measure (preventive) | None (in measure-generator schema only) | CollectionPrevenzioni | ItemPrevenzione | PROPOSAL_SECTIONS maps to this, but no fixture XML, no reader, no consumer |
| Equipment | None (in equipment-generator schema only) | CollectionAttrezzi | ItemAttrezzo | PROPOSAL_SECTIONS maps to this, but no fixture XML, no reader, no consumer |
| Interference | None (in interference-generator schema only) | CollectionInterferenze | ItemInterferenza | PROPOSAL_SECTIONS maps to this, but no fixture XML, no reader, no consumer |
| Gantt task | None (in gantt-generator schema only) | GanttLavorazioni | ItemLvTaskGantt | Fixture has GanttLavorazioni section but only as empty shell `<GanttLavorazioni Titolo="Cronoprogramma"/>`; no ItemLvTaskGantt with children in fixture |
| Document section | None (in section-generator schema only) | Not mapped | Not mapped | No DSF2 section mapping exists |

### 5.5 Identifier mechanisms

| Entity | ID attribute | Format | Allocation |
|--------|-------------|--------|------------|
| DSF2 elements | IdND | Numeric string | `insert.ts:target()` reads CountId from collection root, increments per insert |
| Proposals | id | UUID string | `crypto.randomUUID()` or fallback random |
| Transfer operations | transferId | UUID string | `crypto.randomUUID()` |

### 5.6 CountId maintenance

The `insert.ts:target()` function (lines 82-100) reads `CountId` from the collection's root element's first child, scans all children for existing IdND values, and sets `next = max + 1`. The `PscTransferService.prepareMutationPlan()` (psc-transfer.ts:503-510) reads CountId but uses `Math.max(currentCountId, elementId)` where elementId comes from a global counter starting at 100000. This diverges from insert.ts's proven approach.

## 6. DSF2 Structures and Relationships

### 6.1 DSF2 container format

- Binary container with 0x800-byte sectors starting at offset 0x138
- Each sector has 2016 bytes useful payload + 32-byte trailer
- Index sectors enumerate data sectors (u32 array, terminated by 0)
- First data sector starts with "AACS" magic
- Zlib-compressed chunks (1 MB max)
- XML sections identified by UTF-8 text starting with `<`

### 6.2 Key attributes (from catalog.ts HIDDEN_ATTRS)

```
IdOD, IdND, IdPrnt, TpPrnt, IdOrdine, Tp, IsRoot, IsCartella, CRC, CountId, Titolo,
TagSearch, FlagFiltro, IdImpresa, IdZona, CodiceFase, DefaultCustom, ColorTxt, Divisa
```

### 6.3 Collections that can contain linked children (from insert.ts LINKED)

`CollectionLavorazioni, CollectionLavoratori, CollectionMacchine, CollectionAttrezzi, CollectionRischi, CollectionPrevenzioni, CollectionSegnaletica, CollectionLvCoord`

### 6.4 Risk level matrix (CerTus-compatible)

From catalog.ts: `riskLevel(p, e)` computes R = (P+1) × (E+1) where P and E are 0-3 stored values, mapped to 1-4 ranges. Labels: Basso, Moderato, Medio, Rilevante, Alto.

## 7. Transfer Integrity

### 7.1 PscTransferService process (12 steps)

1. Validate proposal status (must be "approved")
2. Validate type and section (type must have DSF2 type code, section must be allowed)
3. Validate proposal data (name required)
4. Resolve target section and parent references
5. Check identifiers and references (parent existence, parent Tp match)
6. Detect conflicts with existing data (duplicate title + parent)
7. Detect duplicates (preventDuplicates config)
8. Prepare mutation plan (generate IdND, create XML element, calculate CountId)
9. Validate plan
10. Apply mutation atomically via `mutateSections()` with rollback
11. Verify resulting structure
12. Return detailed TransferResult

### 7.2 Integrity gaps

**Finding AUD-002**: `verifyTransferStructure()` (psc-transfer.ts:594-628) does NOT perform a full `writeDsf2()`/`parseDsf2()` round-trip. It only checks that the element exists in the in-memory DOM after mutation. The function accepts a `file: Dsf2File` parameter but never uses it for serialization — instead it calls `getDoc(sectionId)` and queries the live DOM. This means a transfer could be reported as "transferred" with `structureVerified: true` even if the element would not survive DSF2 serialization and re-parsing.

**Finding AUD-003**: `applyMutationPlan()` (psc-transfer.ts:519-588) implements manual rollback via `XMLSerializer().serializeToString(root)` and `parseSectionXml()`. This diverges from `insert.ts`'s proven pattern (lines 137-150) which backs up CountId counters and restores them on failure. The PscTransferService rollback does handle CountId restoration (lines 576-581), but the XMLSerializer approach is less tested than insert.ts's approach.

**Finding AUD-004**: `generateDsf2Id()` (psc-transfer.ts:42-46) uses a module-level counter starting at 100000, independent of the target collection's CountId. `insert.ts:target()` reads CountId from the collection root element and computes `next = max + 1`. The PscTransferService approach risks ID collisions if the global counter doesn't align with existing collection state.

**Finding AUD-005**: `createGenericElement()` (psc-transfer.ts:212-232) creates elements for non-verified types (measure, equipment, interference) with `Tp="0"` — an invalid/unused type code. Although `canTransfer()` rejects these types before reaching this code, the generic element creator exists as a fallback path that could produce invalid DSF2 elements if the type validation is ever bypassed.

**Finding AUD-006**: (Test environment) — See Section 8.

### 7.3 Round-trip verification status

| Verification step | Implemented? | Evidence |
|-------------------|-------------|----------|
| Mutation applied to in-memory DOM | ✅ | `mutateSections()` called in `applyMutationPlan()` |
| DSF2 serialization (`writeDsf2`) | ❌ | `serializeAndReload()` helper exists (line 302) but is never called in `transferProposal()` |
| DSF2 parsing (`parseDsf2`) | ❌ | Same as above |
| Project reopen simulation | ❌ | No test reloads the document through `loadFile()` after transfer |
| Existing PSC consumer recognition | ❌ | No test verifies `riskRows()`, `ganttRows()`, or phase views can read transferred elements |

## 8. DOMParser and Test Environment

### 8.1 Test configuration

- `vitest.config.ts`: environment "jsdom", setupFiles ["./src/test/setup.ts"], globals true
- `src/test/setup.ts`: Creates JSDOM, assigns `globalThis.document`, `globalThis.window`, `globalThis.DOMParser`, `globalThis.getComputedStyle`
- `package.json`: `"test": "vitest run"`, `"test:watch": "vitest"`

### 8.2 Observed behavior

| Command | Result | DOMParser available? |
|---------|--------|---------------------|
| `bun test` (Bun native) | 577 pass, 65 fail, 11 errors | ❌ Not available |
| `bun run test` (vitest) | 577 pass, 65 fail, 11 errors | ❌ Not available |

Both commands produce identical results, suggesting the vitest setup.ts is not effectively providing DOMParser to tests, or Bun's native runner is being used regardless of the `bun run test` alias.

### 8.3 DOMParser errors observed

```
ReferenceError: DOMParser is not defined
  at parseSectionXml (src/lib/dsf2/xml.ts:6:11)
```

This affects all DSF2 container/store/insert tests that call `parseSectionXml` or `parseDsf2`.

### 8.4 Other errors

```
TypeError: vi.hoisted is not a function. (In 'vi.hoisted(() => new Map)', 'vi.hoisted' is undefined)
  at src/lib/vault/__tests__/vault-state.test.ts:24:20
```

This is a vitest version incompatibility (vitest 4.x removed `vi.hoisted`). Affects 11 errors in vault tests.

### 8.5 Failure classification

| Category | Count | Evidence |
|----------|-------|----------|
| Test environment (DOMParser missing) | ~40 | DSF2 container, store, insert, transfer tests all fail with `DOMParser is not defined` |
| Vitest API incompatibility (vi.hoisted) | 11 errors | vault-state.test.ts:24 |
| 4F.3.1 test defects | Remaining | psc-transfer.test.ts and psc-transfer-integrity.test.ts failures |

### 8.6 Recommended testing strategy

1. Fix the vitest setup loading so DOMParser is available to all tests
2. Do not modify test configuration or exclude test files
3. Add round-trip serialization tests (writeDsf2 → parseDsf2 → verify element readable)
4. Add end-to-end tests that reload the document through `loadFile()` after transfer

## 9. Generator Readiness

| Generator | Implemented | Meaningful tests | Integrated in route | Output transferable | DSF2 structure verified |
|-----------|-------------|-----------------|---------------------|---------------------|------------------------|
| PhaseGenerator | ✅ | ✅ | ✅ (handleGeneratePhases) | ✅ (phase) | ✅ (CollectionLavorazioni, Tp="31") |
| RiskGenerator | ✅ | ✅ | ✅ (handleGenerateRisks) | ✅ (risk) | ✅ (CollectionRischi, Tp="12") |
| MeasureGenerator | ✅ | ✅ | ✅ (handleGenerateMeasures) | ❌ | ❌ (CollectionPrevenzioni not verified) |
| EquipmentGenerator | ✅ | ✅ | ❌ | ❌ | ❌ (CollectionAttrezzi not verified) |
| InterferenceGenerator | ✅ | ✅ | ❌ | ❌ | ❌ (CollectionInterferenze not verified) |
| GanttGenerator | ✅ | ✅ | ❌ | ❌ | ❌ (GanttLavorazioni only as empty shell in fixture) |
| SectionGenerator | ✅ | ✅ | ❌ | ❌ | ❌ (No DSF2 section mapping) |

All generators produce valid `GeneratorOutput` objects with Zod-validated content, justification, and sources. All check `checkpointApproved === true` before generating.

## 10. CerTus Benchmark Findings

No CerTus investigation documents exist locally. The following CerTus-relevant concepts can be evaluated against the current OpenPSC implementation:

| CerTus concept | OpenPSC equivalent | Status |
|---------------|-------------------|--------|
| Stable entity identifiers | IdND (DSF2), UUID (proposals) | Partially implemented (DSF2 IDs verified for phase/risk; proposal IDs are UUID) |
| Explicit phase→operation→risk relationships | TpPrnt/IdPrnt in DSF2 | Partially implemented (phase→folder and risk→phase verified; risk→worker not exercised in transfer) |
| Resource assignments | CollectionLavoratori, CollectionMacchine, CollectionAttrezzi | TypeScript-only (no verified DSF2 transfer) |
| Interference management | InterferenceGenerator, CollectionInterferenze | TypeScript-only (no verified DSF2 transfer) |
| Scheduling/Gantt | GanttGenerator, GanttLavorazioni | TypeScript-only (fixture has empty GanttLavorazioni shell) |
| Document generation | SectionGenerator | TypeScript-only (no DSF2 section mapping) |
| Data provenance | SourceRegistry, Proposal.sources | Implemented and verified |
| Schema versioning | None | Not implemented |
| Persistence/reopening integrity | DSF2 container with write/parse verification | Partially implemented (container verified, but transfer not verified end-to-end) |

Note: CerTus-PriMus and CerTus-CAD integration was not verified at runtime per the investigation limitations stated in the source documents.

## 11. Interoperability Readiness

| Concept | Status | Evidence |
|---------|--------|----------|
| Stable UUID/GUID identifiers | Implemented | `crypto.randomUUID()` in ProposalManager and transfer service |
| Explicit phase→operation→risk→measure relationships | Partially implemented | DSF2 TpPrnt/IdPrnt used for phase→folder and risk→phase; measure/equipment/interference have no verified DSF2 structure |
| Provenance and source traceability | Implemented | SourceRegistry (source-registry.ts), Proposal.sources array |
| Schema versioning | Missing | No version field in DSF2 sections or proposal data |
| Drawing/document references | TypeScript-only | SectionGenerator produces document sections but no DSF2 mapping |
| External application identifiers | Missing | No external ID mapping |
| Change detection and conflict handling | Partially implemented | PscTransferService.detectConflicts() detects duplicate title+parent; no change detection on existing elements |

## 12. Security and Data Integrity

| Security property | Status | Evidence |
|-------------------|--------|----------|
| User approval boundary | ✅ | `handleTransferProposal` checks `status === "approved"` |
| Proposal trust boundary | ✅ | Proposals start as "pending"; AI output never directly written to PSC |
| Validation of untrusted AI output | ✅ | Generators use Zod schemas; `validateAIResponse()` rejects invalid structures |
| Separation of proposal state from PSC data | ✅ | ProposalManager (in-memory) vs DSF2 store (persisted); transfer is explicit |
| Prevention of unintended mutations | ✅ | `mutateSections()` only modifies dirty sections; untouched sections byte-identical |
| Handling of malformed/unsupported data | ✅ | `canTransfer()` rejects invalid types, missing names, missing sections |
| Preservation of existing project data | ✅ | Transfer appends elements; `existingDataPreserved: true` in all results |
| Error handling and rollback | Partially implemented | `applyMutationPlan()` has rollback, but rollback errors are silently caught (line 582-584) |

**No Vault, encryption, recovery, backup, or migration functionality was reviewed or modified** — these are out of scope per project constraints.

## 13. Detailed Findings

Each finding includes: identifier, severity, component, file/symbol, observed behavior, evidence, expected behavior, consequence, recommended action, and whether it blocks 4F.3.1.

### AUD-001: Type mismatch between TransferableProposal and Proposal

- **Severity**: Medium
- **Component**: Route integration
- **File/Symbol**: `src/routes/ai-assistant.tsx:595` — `transferable as unknown as Proposal`
- **Observed behavior**: The route constructs a `TransferableProposal` and casts it as `Proposal` to pass to `pscTransferService.transferProposal()`
- **Evidence**: `TransferableProposal` has `parentId?`/`parentTp?` fields; `Proposal` has `parentId?` but no `parentTp`. The `data` field carries parentTp as a custom property.
- **Expected behavior**: A single, well-typed proposal interface should flow through the entire transfer pipeline without casts
- **Consequence**: Type safety bypass; runtime errors possible if data shape doesn't match expectations
- **Recommended action**: Unify `TransferableProposal` and `Proposal` interfaces, or add an explicit adapter/constructor
- **Blocks 4F.3.1**: No

### AUD-002: No full DSF2 write/parse round-trip verification after transfer

- **Severity**: High
- **Component**: Transfer service
- **File/Symbol**: `src/lib/ai/transfer/psc-transfer.ts:594-628` — `verifyTransferStructure()`
- **Observed behavior**: `verifyTransferStructure()` accepts a `Dsf2File` parameter but never uses it; instead queries the live in-memory DOM via `getDoc(sectionId)` and `querySelector()`
- **Evidence**: The `serializeAndReload()` helper (line 302) exists but is never called. The function does not call `writeDsf2()` or `parseDsf2()`.
- **Expected behavior**: After mutation, the document should be serialized via `writeDsf2()` and re-parsed via `parseDsf2()` to verify the element survives round-trip
- **Consequence**: A transfer could be reported as `structureVerified: true` even if the XML element would not survive export/reimport
- **Recommended action**: Call `serializeAndReload()` with the current Dsf2File and changes map, then verify the element exists in the re-parsed document
- **Blocks 4F.3.1**: Yes

### AUD-003: Rollback diverges from insert.ts's proven pattern

- **Severity**: Medium
- **Component**: Transfer service
- **File/Symbol**: `src/lib/ai/transfer/psc-transfer.ts:519-588` — `applyMutationPlan()`
- **Observed behavior**: Rollback uses `XMLSerializer().serializeToString(root)` and `parseSectionXml()` to restore state. `insert.ts:insertFromArchive()` (lines 137-150) uses `mutateSections()` with CountId backup/restore and node removal on failure
- **Evidence**: `insert.ts` lines 142-148 restore CountId and remove appended nodes on catch. `psc-transfer.ts` lines 566-587 do similar but via XMLSerializer round-trip
- **Expected behavior**: Use the same proven atomic mutation pattern as `insert.ts` for consistency and reliability
- **Consequence**: Rollback may behave differently from the rest of the codebase; less tested code path
- **Recommended action**: Refactor `applyMutationPlan()` to follow `insert.ts`'s pattern: backup state, mutate, restore on failure
- **Blocks 4F.3.1**: No

### AUD-004: Global ID counter diverges from collection CountId

- **Severity**: Medium
- **Component**: Transfer service
- **File/Symbol**: `src/lib/ai/transfer/psc-transfer.ts:42-46` — `generateDsf2Id()`; `src/lib/dsf2/insert.ts:89-98` — `target()`
- **Observed behavior**: `generateDsf2Id()` uses a module-level counter starting at 100000. `insert.ts:target()` reads `CountId` from the collection root element and computes `next = max + 1`
- **Evidence**: `psc-transfer.ts:509` uses `Math.max(currentCountId, elementId)` where elementId comes from the global counter
- **Expected behavior**: ID allocation should be consistent with `insert.ts`'s approach — read CountId from the collection, increment from there
- **Consequence**: Risk of ID collisions if the global counter doesn't match existing collection state after document reload
- **Recommended action**: Align ID allocation with `insert.ts`'s `target()` function — read CountId from the target collection
- **Blocks 4F.3.1**: No

### AUD-005: Generic element creator produces invalid Tp="0" elements

- **Severity**: Low
- **Component**: Transfer service
- **File/Symbol**: `src/lib/ai/transfer/psc-transfer.ts:212-232` — `createGenericElement()`
- **Observed behavior**: Creates elements with `Tp="0"` for non-verified types (measure, equipment, interference)
- **Evidence**: Line 222: `el.setAttribute("Tp", "0")` — Tp "0" is not a valid type code in the DSF2 model
- **Expected behavior**: Non-verified types should not reach element creation; `canTransfer()` already rejects them, but the fallback path exists
- **Consequence**: If type validation is ever bypassed, invalid DSF2 elements with Tp="0" would be created
- **Recommended action**: Remove `createGenericElement()` or make it throw for non-verified types
- **Blocks 4F.3.1**: No

### AUD-006: DOMParser not available during test execution

- **Severity**: High
- **Component**: Test environment
- **File/Symbol**: `src/test/setup.ts`, `vitest.config.ts`, `src/lib/dsf2/xml.ts:6`
- **Observed behavior**: `DOMParser is not defined` ReferenceError in `parseSectionXml`; ~40 DSF2-related tests fail
- **Evidence**: `vitest-baseline.txt` shows `ReferenceError: DOMParser is not defined` at `xml.ts:6` and `gantt.ts:45`; `bun test` and `bun run test` both produce identical results (577 pass, 65 fail, 11 errors)
- **Evidence that setup.ts may not load**: `console.log("SETUP.TS LOADED...")` at setup.ts:11 does not appear in vitest output
- **Expected behavior**: DOMParser should be globally available via the vitest setup file
- **Consequence**: All DSF2 container, store, insert, and transfer tests cannot run; no reliable test baseline
- **Recommended action**: Investigate why vitest setup.ts is not loading DOMParser; verify `setupFiles` path resolution; consider adding DOMParser directly in vitest.config.ts test setup
- **Blocks 4F.3.1**: Yes (blocks test verification)

### AUD-007: vi.hoisted API incompatibility

- **Severity**: Medium
- **Component**: Test environment
- **File/Symbol**: `src/lib/vault/__tests__/vault-state.test.ts:24`
- **Observed behavior**: `TypeError: vi.hoisted is not a function`
- **Evidence**: vitest 4.x removed `vi.hoisted`; 11 errors in vault tests
- **Expected behavior**: Test should use vitest 4.x-compatible API
- **Consequence**: 11 test errors unrelated to 4F.3 but affect overall test health
- **Recommended action**: Update vault tests to use `vi.hoisted` alternative (e.g., `vi.fn()` with `mockImplementationOnce` or module-level mock)
- **Blocks 4F.3.1**: No (pre-existing)

### AUD-008: Temporary diagnostic files committed in 4F.3.1_Part

- **Severity**: Low
- **Component**: Repository hygiene
- **File/Symbol**: Commit `dccb911` includes `domparser-check.test.ts`, `domparser-global.test.ts`, `domparser-local.test.ts`, `minimal-dsf2.test.ts`, `minimal-xml.test.ts`, and multiple `.txt` diagnostic files
- **Observed behavior**: Diagnostic/temporary test files committed as part of 4F.3.1_Part
- **Evidence**: `git show --stat dccb911` shows these files in the commit
- **Expected behavior**: Permanent regression tests should replace temporary diagnostics; diagnostic output should not be committed
- **Consequence**: Repository clutter; diagnostic tests are not permanent regression tests
- **Recommended action**: Replace temporary tests with proper regression tests; remove diagnostic `.txt` files
- **Blocks 4F.3.1**: No

### AUD-009: Debug console.log in setup.ts

- **Severity**: Low
- **Component**: Test setup
- **File/Symbol**: `src/test/setup.ts:11` — `console.log("SETUP.TS LOADED - DOMParser:", ...)`
- **Observed behavior**: Debug output left in setup file
- **Evidence**: setup.ts line 11
- **Expected behavior**: No debug output in shared setup files
- **Consequence**: Test output pollution
- **Recommended action**: Remove console.log
- **Blocks 4F.3.1**: No

### AUD-010: No end-to-end transfer verification through project reload

- **Severity**: High
- **Component**: Transfer service + route
- **File/Symbol**: `src/lib/ai/transfer/psc-transfer.ts` — no test calls `loadFile()` after transfer; `src/routes/ai-assistant.tsx` — no reload verification
- **Observed behavior**: No test verifies that transferred elements are readable after `writeDsf2()` → `parseDsf2()` → `loadFile()` cycle
- **Evidence**: `psc-transfer.test.ts` and `psc-transfer-integrity.test.ts` do not test serialization round-trip or document reload
- **Expected behavior**: End-to-end test should transfer a proposal, export the DSF2, re-parse it, and verify existing consumers (`riskRows()`, phase views) can read the transferred element
- **Consequence**: Cannot confirm transferred data is usable by the application after persistence
- **Recommended action**: Add end-to-end transfer + serialization + reload test
- **Blocks 4F.3.1**: Yes

### AUD-011: Measure/risk generator output not validated against DSF2 structure before transfer

- **Severity**: Medium
- **Component**: Generators + transfer service
- **File/Symbol**: `src/lib/ai/generators/measure-generator.ts`, `src/lib/ai/transfer/psc-transfer.ts`
- **Observed behavior**: MeasureGenerator produces measures with fields like `type`, `relatedRisk`, `referenceStandard` but `PscTransferService` has no verified DSF2 structure for CollectionPrevenzioni
- **Evidence**: `VERIFIED_TRANSFERABLE_TYPES = ["phase", "risk"]`; measure/equipment/interference rejected by `canTransfer()`
- **Expected behavior**: Either verify DSF2 structure for measure types or clearly document them as non-transferable
- **Consequence**: Measure proposals can be generated and approved but cannot be transferred — dead end in workflow
- **Recommended action**: Document measure/equipment/interference as non-transferable until DSF2 structures are verified; or discover and verify DSF2 structures from fixture/project files
- **Blocks 4F.3.1**: No (documented limitation)

## 14. Development Readiness Matrix

| Area | Current status | Evidence | Blocking issue | Recommended action |
|------|---------------|----------|----------------|-------------------|
| Proposal lifecycle | Implemented and verified | proposal-manager.ts:30-240, proposal-manager.test.ts | None | None |
| Approval and checkpoint | Implemented and verified | phase-selection-manager.ts:262-288, pipeline-manager.ts:200-236 | None | None |
| Phase transfer | Partially implemented | psc-transfer.ts:createPhaseElement, verifyTransferStructure() | No write/parse round-trip verification | Implement AUD-002 fix |
| Risk transfer | Partially implemented | psc-transfer.ts:createRiskElement, verifyTransferStructure() | No write/parse round-trip verification | Implement AUD-002 fix |
| Worker/resource transfer | Not implemented | No CollectionLavoratori transfer path in psc-transfer.ts | No verified DSF2 transfer for workers | Verify DSF2 structure; implement transfer |
| Measure transfer | Not implemented | VERIFIED_TRANSFERABLE_TYPES excludes "measure" | No verified DSF2 model for CollectionPrevenzioni | Discover/verify DSF2 structure; implement transfer |
| Equipment transfer | Not implemented | VERIFIED_TRANSFERABLE_TYPES excludes "equipment" | No verified DSF2 model for CollectionAttrezzi | Discover/verify DSF2 structure; implement transfer |
| Interference transfer | Not implemented | VERIFIED_TRANSFERABLE_TYPES excludes "interference" | No verified DSF2 model for CollectionInterferenze | Discover/verify DSF2 structure; implement transfer |
| Gantt transfer | Not implemented | VERIFIED_TRANSFERABLE_TYPES excludes gantt | GanttLavorazioni only as empty shell in fixture | Verify DSF2 structure; implement transfer |
| Document section transfer | Not implemented | No DSF2 section mapping for sections | No DSF2 structure at all | Not applicable (future) |
| DSF2 identifier integrity | Partially implemented | psc-transfer.ts:generateDsf2Id() vs insert.ts:target() | Global counter vs collection CountId | Implement AUD-004 fix |
| Parent-child relationships | Partially implemented | psc-transfer.ts:findRelation(), SUPPORTED_RELATIONS | risk→worker not exercised; measure/equipment have no relations | Document missing relations; implement verified ones |
| Serialization round-trip | Not implemented | serializeAndReload() exists but unused | verifyTransferStructure() doesn't serialize | Implement AUD-002 fix |
| Rollback and atomicity | Partially implemented | psc-transfer.ts:applyMutationPlan() | Diverges from insert.ts pattern | Implement AUD-003 fix |
| Test environment | Blocked | DOMParser not defined in tests | ~40 DSF2 tests fail | Implement AUD-006 fix |

## 15. Recommended Implementation Sequence

Based on the audit evidence, the following sequence is recommended. Existing phase numbering is preserved.

### Phase 4F.3-AUDIT (Current — COMPLETE)

This audit report documents the current state, identifies findings AUD-001 through AUD-011, and establishes the readiness matrix above.

### Phase 4F.3.1 — Complete structural integrity of PSC transfer

**Prerequisites first:**
1. **Fix test environment (AUD-006)**: Ensure DOMParser is available in tests. Investigate why vitest setup.ts is not loading DOMParser. This unblocks ~40 DSF2 test failures and provides a reliable baseline.

2. **Clean up temporary diagnostic files (AUD-008)**: Replace `domparser-*.test.ts`, `minimal-*.test.ts` with proper regression tests. Remove committed `.txt` diagnostic files from commit `dccb911` (do not rewrite history — address in future commits).

3. **Remove debug output (AUD-009)**: Remove `console.log` from `src/test/setup.ts`.

**Then implement:**
4. **Full DSF2 write/parse round-trip verification (AUD-002)**: Call `serializeAndReload()` in `verifyTransferStructure()`; verify element exists in re-parsed document; add end-to-end test with `loadFile()` reload (AUD-010).

5. **Align ID allocation with insert.ts (AUD-004)**: Read CountId from target collection instead of using global counter.

6. **Unify rollback pattern with insert.ts (AUD-003)**: Refactor `applyMutationPlan()` to follow `insert.ts`'s proven atomic mutation pattern.

7. **Remove invalid generic element path (AUD-005)**: Remove or harden `createGenericElement()`.

8. **Fix type mismatch (AUD-001)**: Unify `TransferableProposal` and `Proposal` interfaces.

9. **Add regression tests**: Cover round-trip serialization, idempotency, parent-child validation, conflict detection, rollback reliability.

**4F.3.1 is ready for implementation once the test environment (AUD-006) is fixed.**

### Phase 4F.3.2 — Integrate existing generators progressively

Only where corresponding PSC and DSF2 structures have been verified:

1. **PhaseGenerator**: Already integrated and transferable — no action needed.
2. **RiskGenerator**: Already integrated and transferable — no action needed.
3. **MeasureGenerator**: Integrated for generation but NOT transferable. **Blocked** until DSF2 structure for CollectionPrevenzioni is discovered and verified.
4. **EquipmentGenerator**: Implemented and tested but NOT integrated in route. **Blocked** until DSF2 structure for CollectionAttrezzi is discovered and verified.
5. **InterferenceGenerator**: Implemented and tested but NOT integrated. **Blocked** until DSF2 structure for CollectionInterferenze is discovered.
6. **GanttGenerator**: Implemented and tested but NOT integrated. **Blocked** — GanttLavorazioni exists only as empty shell in fixture.
7. **SectionGenerator**: Implemented and tested but NOT integrated. **Blocked** — no DSF2 section mapping exists.

**4F.3.2 is blocked** on DSF2 structure discovery for measure, equipment, interference, gantt, and section types.

### Phase 4F.3.3 — Verify complete transfer workflow

**Blocked** until 4F.3.1 and 4F.3.2 are complete. Requires:
- End-to-end transfer + serialization + reload test
- Verification that existing consumers (`riskRows()`, phase views) can read transferred elements
- Project persistence and reopening verification

### Phase 4F.4 — AI assistant evolution

**Blocked** until transfer architecture is reliable (4F.3.3 complete).

## 16. Explicitly Deferred Work

Per project constraints (AGENTS.md and task restrictions):

- OpenPSC Cost — deferred
- OpenPSC Vision — deferred
- CAD editor or drawing creation tools — deferred
- DWG/DXF/PDF drawing analysis — deferred
- Price list management — deferred
- PriMus integration — deferred
- ACCA application synchronization — deferred
- External application APIs — deferred
- New companion applications — deferred
- CerTus-to-PriMus or CerTus-to-CAD integration — deferred (no CerTus documents available locally)

## 17. Final Audit Verdict

### Is Phase 4F.3-AUDIT complete?

**Yes.** This report documents the actual local architecture, identifies 11 findings with source-level evidence, distinguishes DSF2 capabilities from TypeScript-only models, separates test-environment issues from application defects, documents the transfer mechanism's limitations, establishes generator readiness individually, and justifies the next development phase.

### Is Phase 4F.3.1 ready for implementation?

**Partially ready.** The structural improvements exist in code (PscTransferService was rewritten in dccb911), but the phase cannot be considered complete until:

1. **Test environment is fixed** (AUD-006): DOMParser must be available in tests. Without this, no transfer integrity can be verified.
2. **Round-trip verification is implemented** (AUD-002, AUD-010): `verifyTransferStructure()` must perform a full `writeDsf2()` → `parseDsf2()` round-trip and an end-to-end reload test must pass.
3. **Temporary diagnostics are cleaned up** (AUD-008, AUD-009).

### What must be fixed first?

**The test environment (AUD-006)** — DOMParser not available during test execution. This is the highest-priority blocker because it prevents ~40 DSF2 tests from running, making it impossible to establish a reliable baseline or verify any transfer integrity work.

### Which capabilities are safe to integrate?

- **Phase transfer** — DSF2 structure verified (CollectionLavorazioni, Tp="31"), generator integrated, parent-child resolution (phase→folder) implemented
- **Risk transfer** — DSF2 structure verified (CollectionRischi, Tp="12"), generator integrated, parent-child resolution (risk→phase) implemented

Both are safe to integrate but still lack full write/parse round-trip verification (AUD-002).

### Which capabilities remain blocked by missing DSF2 evidence?

- **Measure transfer** — No verified DSF2 model for CollectionPrevenzioni/ItemPrevenzione
- **Equipment transfer** — No verified DSF2 model for CollectionAttrezzi/ItemAttrezzo
- **Interference transfer** — No verified DSF2 model for CollectionInterferenze/ItemInterferenza
- **Gantt transfer** — GanttLavorazioni exists only as empty shell in fixture; no ItemLvTaskGantt children verified
- **Document section transfer** — No DSF2 section mapping exists at all

These require DSF2 structure discovery from actual project files or fixture data before transfer can be implemented.

---

**Report location**: `docs/reports/FASE-4F-3-AUDIT-REPORT.md`
**Repository state**: Unchanged at commit `dccb911` ("4F.3.1_Part") on branch `main`
**No source code, tests, configuration, dependencies, or project data were modified during this audit.**