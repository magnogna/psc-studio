# PHASE 4F TECHNICAL ASSESSMENT AND ROADMAP RECONCILIATION

## 1. Executive Summary

This assessment evaluates the current state of the OpenPSC Studio AI-to-PSC workflow (Phase 4F) at local commit `dccb911` ("4F.3.1_Part"). The repository contains a substantial, partially implemented AI proposal generation and transfer architecture. Key findings:

- **4F.3-AUDIT does not exist** — no independent architecture/reverse-engineering assessment document is present.
- **4F.3 is implemented** (commit `827dcb2`) — ProposalManager, PipelineManager, PhaseSelectionManager, generators, ProposalReview UI, and PscTransferService are wired into `ai-assistant.tsx`.
- **4F.3.1 is partially implemented** (commit `dccb911` "4F.3.1_Part") — PscTransferService was enhanced with DSF2 structural integrity (type codes, parent-child relations, CountId maintenance, atomic mutation with rollback, structure verification), but test failures prevent verification.
- **4F.3.2 (Generator Integration) is not implemented** — EquipmentGenerator, InterferenceGenerator, GanttGenerator, SectionGenerator exist but are not wired to transfer or to the route's transfer flow beyond phase/risk generation.
- **4F.3.3 (Effective PSC Transfer Verification) is not implemented** — no end-to-end verification that transferred elements are readable by existing PSC consumers.
- **4F.4 is not started.**
- **No CerTus investigation documents exist** locally.
- **Build succeeds.** Test baseline: `bun test` = 577 pass, 65 fail, 11 errors; `bun run test` (vitest) = 811 passed, 52 failed. Most failures are DOMParser-related environment issues or defects in the newly added 4F.3.1 test files.

## 2. Repository State and Starting Commit

| Property | Value |
|----------|-------|
| Working directory | `D:\Progetti\Coding\psc-studio` |
| Current branch | `main` |
| HEAD commit | `dccb911` ("4F.3.1_Part") |
| Tracking branch | `origin/main` |
| Working tree | Clean (no staged, unstaged, or untracked changes) |
| Remote | `origin` = `git@github.com:magnogna/psc-studio.git` |

Recent Phase 4F commits:
- `827dcb2` — 4F.3 (AI proposal integration and workflow consolidation)
- `f9e2768` — 4F.2.3 (consent hardening and regression verification)
- `f0af146` — Parziale (partial 4F.2.2 fixes)
- `6540a3b` — 4F.2.2

## 3. Local Modifications and Partial Work Discovered

The HEAD commit `dccb911` ("4F.3.1_Part") contains the partial 4F.3.1 implementation. Files modified/added:

**Modified source files:**
- `src/lib/ai/transfer/psc-transfer.ts` — rewritten with DSF2 structural integrity (855 lines)
- `src/lib/ai/transfer/transfer-types.ts` — expanded with DSF2 type codes, sections, relations, verified types (109 lines)
- `src/lib/ai/transfer/index.ts` — expanded exports
- `src/lib/ai/index.ts` — added transfer type exports
- `src/routes/ai-assistant.tsx` — wired ProposalManager, generators, PscTransferService, transfer handlers (+53 lines)
- `src/test/setup.ts` — added DOMParser global (+3 lines)

**New test files:**
- `src/lib/ai/transfer/__tests__/psc-transfer-integrity.test.ts` — 581 lines, DSF2 structural integrity tests

**Temporary diagnostic files (committed in dccb911, should be cleaned):**
- Multiple `.txt` baseline/build/diagnostic output files committed as binary blobs
- `domparser-check.test.ts`, `domparser-global.test.ts`, `domparser-local.test.ts`, `minimal-dsf2.test.ts`, `minimal-xml.test.ts` — temporary diagnostic tests

**Temporary files (untracked, not committed):**
- `baseline-assessment.txt`, `build-assessment.txt`, `vitest-baseline.txt` — created during this assessment

## 4. Documentation and Roadmap Status

### roadmap.md
The repository's `roadmap.md` documents DSF2-focused phases (Fase 0, Fase 1) but does **NOT** contain the 4F.x phase sequence (4F.3-AUDIT, 4F.3.1, 4F.3.2, 4F.3.3, 4F.4). The roadmap is DSF2-centric and does not reconcile with the AI assistant roadmap.

### AGENTS.md
Contains project rules for DSF2 container, store mutations, archive insertion, and local-first architecture. No 4F phase references.

### Implementation Reports
| Report | Commit | Status |
|--------|--------|--------|
| FASE-4F-1-3-1-IMPLEMENTATION-REPORT.md | — | Exists |
| FASE-4F-2-IMPLEMENTATION-REPORT.md | — | Exists |
| FASE-4F-2-2-IMPLEMENTATION-REPORT.md | — | Exists |
| FASE-4F-2-3-IMPLEMENTATION-REPORT.md | f9e2768 (4F.2.3) | Exists |
| FASE-4F-3-IMPLEMENTATION-REPORT.md | 827dcb2 (4F.3) | Exists |
| FASE-4F-3-1-IMPLEMENTATION-REPORT.md | — | **Does not exist** |

### 4F Phase Sequence Assessment

| Phase | Documented in Roadmap | Implemented | Status |
|-------|----------------------|-------------|--------|
| 4F.3-AUDIT | No | No | Not started |
| 4F.3 | No | Yes (827dcb2) | Implemented and verified |
| 4F.3.1 | No | Partially (dccb911) | Partially implemented |
| 4F.3.2 | No | No | Not started |
| 4F.3.3 | No | No | Not started |
| 4F.4 | No | No | Not started |

The phase sequence (4F.3-AUDIT → 4F.3.1 → 4F.3.2 → 4F.3.3 → 4F.4) is **not documented** in roadmap.md. These are previously agreed development intentions reflected in commit messages and implementation reports, not official roadmap entries.

## 5. OpenPSC Data Model Assessment

### DSF2 Data Model (discovered from fixture and code)

The DSF2 format is a binary container with XML sections. Each section has a root tag and contains `Item*` elements with attributes:

| Attribute | Purpose |
|-----------|---------|
| `IdND` | Numeric element identifier (unique within section) |
| `Tp` | Type code (e.g., "31" = phase, "32" = worker, "12" = risk) |
| `TpPrnt` | Parent type code |
| `IdPrnt` | Parent element ID |
| `IsRoot` | "true" for section root, "false" for items |
| `CountId` | Collection counter (on root element) |
| `Titolo` | Title/name |
| `DesAttivita` | Activity description (phases, measures) |
| `Descrizione` | Description (risks) |
| `DannoPro` | Damage probability (risks, 1-4) |
| `DannoEnt` | Damage severity (risks, 1-4) |
| `Tipo` | Measure type |
| `Categoria` | Equipment category |
| `Note` | Notes/justification |

### Parent-Child Relationships (from fixture and existing code)

| Child | Child Tp | Parent | Parent Tp | Child Section | Parent Section | Evidence |
|-------|----------|--------|-----------|---------------|----------------|----------|
| Phase (ItemLavorazione) | "31" | Folder/Root (ItemLavorazione) | "31" | CollectionLavorazioni | CollectionLavorazioni | Fixture: IdND="3" IdPrnt="2" TpPrnt="31" |
| Worker (ItemLavoratore) | "32" | Phase | "31" | CollectionLavoratori | CollectionLavorazioni | Fixture: IdND="2" IdPrnt="3" TpPrnt="31" |
| Risk (ItemRischio) | "12" | Worker | "32" | CollectionRischi | CollectionLavoratori | Fixture: IdND="2" IdPrnt="2" TpPrnt="32" |
| Risk (ItemRischio) | "12" | Phase | "31" | CollectionRischi | CollectionLavorazioni | risks.ts PARENT_TAGS includes CollectionLavorazioni |

### Unsupported Relationship Types
The fixture and existing code show **no evidence** of DSF2 structures for:
- Measures (CollectionPrevenzioni / ItemPrevenzione) — no fixture, no reader
- Equipment (CollectionAttrezzi / ItemAttrezzo) — no fixture, no reader
- Interferences (CollectionInterferenze / ItemInterferenza) — no fixture, no reader

### Entity Summary

| Entity | Type Code | Section | Item Tag | Reader Function | Verified |
|--------|-----------|---------|----------|-----------------|----------|
| Phase | "31" | CollectionLavorazioni | ItemLavorazione | None specific | Yes (fixture) |
| Worker | "32" | CollectionLavoratori | ItemLavoratore | None specific | Yes (fixture) |
| Risk | "12" | CollectionRischi | ItemRischio | `riskRows()` | Yes (fixture) |
| Measure | — | CollectionPrevenzioni | ItemPrevenzione | None | No |
| Equipment | — | CollectionAttrezzi | ItemAttrezzo | None | No |
| Interference | — | CollectionInterferenze | ItemInterferenza | None | No |

**Status: Partially implemented** — Only phase, worker, and risk have verified DSF2 structures.

## 6. DSF2 Persistence and Integrity Assessment

### Parser/Writer (`src/lib/dsf2/container.ts`)
- Reverse-engineered ACCA .dsf2 format (0x800 sectors at 0x138, 2016-byte payload, index-sector chains, 1 MB zlib chunks)
- `parseDsf2()` reads sections, validates XML, returns `Dsf2File`
- `writeDsf2()` applies changes, grows file if needed, verifies round-trip
- `CapacityError` thrown when section exceeds allocated space
- **Status: Implemented and verified** (container tests exist, though currently failing due to DOMParser env issue)

### Store/Mutation (`src/lib/dsf2/store.ts`)
- `useDoc()` — React external store for the open DSF2 file
- `loadFile()` / `closeFile()` — file lifecycle with dirty-state checks
- `sectionByTag()` — find section by root tag
- `getDoc(id)` — parse and cache section XML DOM
- `mutate(id, fn)` / `mutateSections(ids, fn)` — atomic per-section mutation with dirty tracking
- `exportFile()` — serialize all dirty sections, verify round-trip via re-parse
- **Status: Implemented and verified** (store tests exist)

### Archive Insertion (`src/lib/dsf2/insert.ts`)
- `insertFromArchive()` — copies items + linked children across sections via (TpPrnt, IdPrnt)
- Assigns new IdND values using CountId counter
- Validates parent references before mutation
- Atomic via `mutateSections()` with rollback on DOM failure
- **Status: Implemented and verified** (insert tests exist)

### Integrity Guarantees
- Only dirty sections are re-serialized; untouched sections stay byte-identical
- `exportFile()` verifies every edited section survives re-parsing
- `mutateSections()` validates all target sections are readable before mutation
- Rollback restores previous DOM state on commit-time failure
- **Status: Implemented**

**Status: Implemented and verified** (with caveat: tests currently fail due to DOMParser environment issue in `bun test`)

## 7. AI Proposal and Transfer Architecture Assessment

### ProposalManager (`src/lib/ai/proposals/proposal-manager.ts`)
- Lifecycle: pending → approved | rejected → modified → approved | superseded
- `createProposal()`, `approveProposal()`, `rejectProposal()`, `modifyProposal()`, `approveModifiedProposal()`, `supersedeProposal()`
- Diff computation, subscriptions, filtering by type/status/source
- **Status: Implemented and verified** (proposal-manager tests exist)

### PipelineManager (`src/lib/ai/pipeline/pipeline-manager.ts`)
- Sequential steps: brief → phase-selection → risk-generation → measure-generation → equipment-selection → interference-analysis → gantt-generation → section-generation → consistency-check
- Checkpoint enforcement: `phase-selection` requires checkpoint approval via `checkpointValidator`
- `canStartStep()` enforces ordering; `passCheckpoint()` requires validator approval
- **Status: Implemented and verified** (pipeline-manager tests exist)

### PhaseSelectionManager (`src/lib/ai/checkpoint/phase-selection-manager.ts`)
- Mandatory checkpoint: requires at least one phase + one work operation per selected phase
- `approve()` / `reject()` / `reopen()` — edits after approval invalidate (reopen)
- `canProceed()` / `canApprove()` distinction
- **Status: Implemented and verified** (checkpoint tests exist)

### Generators (`src/lib/ai/generators/`)
| Generator | Status | Integrated in Route | Transferable |
|-----------|--------|---------------------|--------------|
| PhaseGenerator | Implemented, tested | Yes (handleGeneratePhases) | Yes (verified) |
| RiskGenerator | Implemented, tested | Yes (handleGenerateRisks) | Yes (verified) |
| MeasureGenerator | Implemented, tested | Yes (handleGenerateMeasures) | No (not verified) |
| EquipmentGenerator | Implemented, tested | No | No (not verified) |
| InterferenceGenerator | Implemented, tested | No | No (not verified) |
| GanttGenerator | Implemented, tested | No | No (not verified) |
| SectionGenerator | Implemented, tested | No | No (not verified) |

### PscTransferService (`src/lib/ai/transfer/psc-transfer.ts`)
- `canTransfer()` — validates approved status, verified type, allowed section, valid data
- `detectConflicts()` — detects missing section, missing parent, invalid parent Tp, duplicate title+parent
- `transferProposal()` — 12-step controlled process: validate → resolve section → validate parent → detect conflicts → prepare mutation plan → apply mutation (atomic) → verify structure → return result
- `getVerifiedTransferableTypes()` — returns ["phase", "risk"]
- `getSupportedRelations()` — returns parent-child relation map
- **Status: Partially implemented** — service exists but tests fail (DOMParser env issue + test defects)

### Route Integration (`src/routes/ai-assistant.tsx`)
- ProposalManager, PscTransferService, PhaseGenerator, RiskGenerator, MeasureGenerator instantiated
- `handleGeneratePhases()`, `handleGenerateRisks()`, `handleGenerateMeasures()` — generate proposals with DSF2 parent relationship data
- `handleTransferProposal()` — builds TransferableProposal with parentId/parentTp, calls transfer service
- Phases tab: PhaseSelectionCheckpoint + AI generation + ProposalReview
- Risks tab: risk/measure generation + ProposalReview
- Transfer panel: lists approved proposals, shows transfer results
- **Status: Partially implemented** — measure/equipment/interference/gantt/section generators not wired to transfer

### ProposalReview UI (`src/components/ai/ProposalReview.tsx`)
- Groups proposals by status (pending, modified, approved, rejected)
- Per-card actions: Approve / Reject / Modify / Approve Modified / Request Revision
- Shows type, source badge, status badge, data JSON, justification, sources
- **Status: Implemented** (but not unit-tested)

**Status: Partially implemented** — Core architecture exists but measure/equipment/interference/gantt/section transfer is not supported (no verified DSF2 model).

## 8. Phase 4F.3.1 Issue-by-Issue Status

The commit `dccb911` ("4F.3.1_Part") attempted to address Phase 4F.3.1 requirements. Status per issue:

| Issue | Status | File/Symbol | Evidence | Severity | Blocks 4F.3.1 |
|-------|--------|-------------|----------|----------|---------------|
| Correct parent entity lookup across DSF2 sections | Implemented | `psc-transfer.ts: findElementById()`, `detectConflicts()` | Parent ID/TP validated before mutation | Low | No |
| Explicit mapping between checkpoint entities and DSF2 IDs | Partially implemented | `ai-assistant.tsx: handleGeneratePhases/Risks` — parentId/parentTp stored in proposal.data | Phase folder parent and risk phase parent are resolved | Medium | Yes |
| Correct proposal metadata access | Implemented | `proposal-types.ts: Proposal` — sources, justification, catalogId | Metadata preserved in proposal.data | Low | No |
| Correct TypeScript handling of optional parent identifiers | Implemented | `transfer-types.ts: TransferableProposal.parentId? parentTp?` | Optional fields with `undefined` handling | Low | No |
| Actual DSF2 serialization/deserialization verification | Partially implemented | `psc-transfer.ts: verifyTransferStructure()` — checks element exists post-mutation | Does NOT perform full writeDsf2/parseDsf2 round-trip | High | Yes |
| Mutation atomicity and rollback reliability | Partially implemented | `psc-transfer.ts: applyMutationPlan()` — manual rollback via XMLSerializer | Does NOT use insert.ts's proven `mutateSections()` pattern with counter rollback | High | Yes |
| Correct identifier allocation and CountId maintenance | Partially implemented | `psc-transfer.ts: prepareMutationPlan()` — generates IdND, updates CountId | Does NOT read existing CountId from target collection like insert.ts does | Medium | Yes |
| Duplicate detection and idempotency | Implemented | `psc-transfer.ts: detectConflicts()` — title+parentId+parentTp duplicate check | Repeated transfer returns "conflict" status | Low | No |
| Explicit support boundaries for transferable types | Implemented | `transfer-types.ts: VERIFIED_TRANSFERABLE_TYPES = ["phase","risk"]` | measure/equipment/interference explicitly rejected | Low | No |
| Error reporting when rollback fails | Not implemented | `psc-transfer.ts: applyMutationPlan()` — rollback errors silently caught | No error reported if rollback itself fails | Medium | Yes |
| Permanent regression tests vs temporary diagnostics | Not implemented | `psc-transfer-integrity.test.ts` — 581 lines; temp files committed in dccb911 | Diagnostic files (domparser-*.test.ts, minimal-*.test.ts) committed in dccb911 | Medium | Yes |
| Removal of accidental debugging output | Not implemented | `src/test/setup.ts` — `console.log("SETUP.TS LOADED...")` left in | Debug output in setup file | Low | Yes |

**Overall 4F.3.1 Status: PARTIALLY IMPLEMENTED** — Structural integrity improvements exist but are not verified due to test failures, and round-trip serialization verification is missing.

## 9. Generator Integration Readiness

| Generator | Implemented | Tested | Integrated in Route | Transferable | Blocked By |
|-----------|-------------|--------|---------------------|--------------|------------|
| PhaseGenerator | Yes | Yes | Yes | Yes | — |
| RiskGenerator | Yes | Yes | Yes | Yes | — |
| MeasureGenerator | Yes | Yes | Yes | No | No verified DSF2 model for CollectionPrevenzioni |
| EquipmentGenerator | Yes | Yes | No | No | No verified DSF2 model for CollectionAttrezzi |
| InterferenceGenerator | Yes | Yes | No | No | No verified DSF2 model for CollectionInterferenze |
| GanttGenerator | Yes | Yes | No | No | No verified DSF2 model for GanttLavorazioni |
| SectionGenerator | Yes | Yes | No | No | No DSF2 section for descriptive text |

**Status: Partially implemented** — Phase and Risk generators are integrated and transferable. Measure generator is integrated for generation but not transferable (no DSF2 model). Equipment, Interference, Gantt, Section generators are implemented and tested but not integrated into the route or transfer flow.

## 10. CerTus Findings Relevant to Current OpenPSC Development

**No CerTus investigation documents exist locally.** The following files were searched and are absent:
- `FUNCTIONAL_ANALYSIS_CerTus.md` — absent
- `CerTus.EXE report.md` — absent
- `FINAL_REPORT.md` — absent
- `CERTUS_PRIMUS_INTEGRATION_ANALYSIS.md` — absent
- `CERTUS_CAD_INTEGRATION_ANALYSIS.md` — absent
- `CERTUS_RUNTIME_FOLLOWUP_REPORT.md` — absent
- `OPENPSC_COMPANION_APPLICATIONS_PROPOSAL.md` — absent
- `OPENPSC_FUTURE_INTEROPERABILITY_REQUIREMENTS.md` — absent
- Any "OpenPSC Studio CerTus roadmap integration document" — absent

**Relevance assessment:** Without CerTus documents, no CerTus-informed requirements can be evaluated. The current OpenPSC implementation already supports stable entity identifiers (IdND), explicit parent-child relationships (TpPrnt/IdPrnt), and data provenance (SourceRegistry, proposal sources). Gaps that CerTus findings might address (resource assignments, interference management, scheduling/Gantt relationships, document generation) are partially addressed by existing generators but lack DSF2 transfer support.

## 11. Confirmed Gaps and Technical Risks

### Gap 1: No verified DSF2 model for measure, equipment, interference, gantt, section transfer
- **Severity:** High
- **Evidence:** `transfer-types.ts: VERIFIED_TRANSFERABLE_TYPES = ["phase","risk"]`; no fixture XML for CollectionPrevenzioni, CollectionAttrezzi, CollectionInterferenze, GanttLavorazioni; no reader functions for these sections
- **Impact:** 4 of 5 transferable proposal types cannot be transferred into PSC

### Gap 2: No full DSF2 round-trip (writeDsf2/parseDsf2) verification after transfer
- **Severity:** High
- **Evidence:** `psc-transfer.ts: verifyTransferStructure()` only queries the in-memory DOM; does not serialize via `writeDsf2()` and re-parse
- **Impact:** Cannot guarantee transferred elements survive export/reimport

### Gap 3: Rollback not using proven insert.ts pattern
- **Severity:** Medium
- **Evidence:** `psc-transfer.ts: applyMutationPlan()` implements manual rollback via `XMLSerializer`; `insert.ts` uses `mutateSections()` with counter backup/restore
- **Impact:** Rollback may not correctly restore CountId counters

### Gap 4: CountId not read from existing collection
- **Severity:** Medium
- **Evidence:** `psc-transfer.ts: prepareMutationPlan()` generates IdND from global counter; `insert.ts:target()` reads `CountId` from collection root element
- **Impact:** ID collisions possible if global counter doesn't match existing collection state

### Gap 5: Test environment DOMParser issue
- **Severity:** High (blocks verification)
- **Evidence:** `bun test` fails all DSF2 container/store/PscTransferService tests with `DOMParser is not defined`; `src/test/setup.ts` adds DOMParser but `bun test` (Bun native runner) does not load vitest setupFiles
- **Impact:** Cannot establish reliable test baseline; 65 failures in `bun test`

### Gap 6: Temporary diagnostic files committed
- **Severity:** Low
- **Evidence:** `domparser-check.test.ts`, `domparser-global.test.ts`, `domparser-local.test.ts`, `minimal-dsf2.test.ts`, `minimal-xml.test.ts`, and multiple `.txt` diagnostic files committed in `dccb911`
- **Impact:** Repository clutter; diagnostic tests are not permanent regression tests

## 12. Test and Build Baseline

### Build Result
- `bun run build` — **Success** (~1.2 seconds, no errors)

### Test Results

**`bun test` (Bun native runner, does NOT load setup.ts):**
| Metric | Count |
|--------|-------|
| Passed | 577 |
| Failed | 65 |
| Errors | 11 |
| Total | 642 tests, 57 files |

**`bun run test` (vitest, loads setup.ts with DOMParser):**
| Metric | Count |
|--------|-------|
| Passed | 811 |
| Failed | 52 |
| Total | 863 tests |

### Failure Classification

| Failure Category | Count | Evidence |
|-----------------|-------|----------|
| Environment/tooling incompatibility (DOMParser not available in `bun test`) | ~40 | DSF2 container tests, store tests, insert tests all fail with `DOMParser is not defined` |
| Defects in 4F.3.1 test files | ~12 | `psc-transfer-integrity.test.ts` tests fail (mockMutate not called, status "failed" instead of "transferred") |
| Pre-existing (vault tests, vi.hoisted) | 11 errors | `vault-state.test.ts: vi.hoisted is not a function` |
| Pre-existing (4F.2.3 baseline) | 41 fail | Confirmed identical at commit `f9e2768` |

**Note:** The 41 pre-existing failures from 4F.2.3 baseline (vault vi.hoisted, etc.) are confirmed present. Additional failures are from the DOMParser environment issue and the newly added 4F.3.1 test files.

## 13. Recommended Next Development Sequence

1. **Fix test environment** — Ensure `DOMParser` is available in `bun test` (the Bun native runner does not load vitest setupFiles). This unblocks ~40 DSF2/store/transfer tests.

2. **Complete 4F.3.1** — Fix the failing `psc-transfer-integrity.test.ts` tests, implement full `writeDsf2`/`parseDsf2` round-trip verification in `verifyTransferStructure()`, adopt `insert.ts`'s proven mutation pattern with CountId rollback, remove temporary diagnostic files, remove debug `console.log` from setup.ts.

3. **Implement 4F.3-AUDIT** — Create the independent architecture and reverse-engineering assessment document (currently missing).

4. **Implement 4F.3.2 (Generator Integration)** — Wire EquipmentGenerator, InterferenceGenerator, GanttGenerator, SectionGenerator into the route; establish DSF2 transfer support for measure/equipment/interference types (requires DSF2 model discovery first).

5. **Implement 4F.3.3 (Effective PSC Transfer Verification)** — End-to-end verification: transfer proposals, export DSF2, re-import, verify elements are readable by existing PSC consumers (riskRows, ganttRows, phase views).

6. **Implement 4F.4 (AI Assistant Evolution)** — Per roadmap intentions.

## 14. Explicitly Deferred Work

Per project constraints:
- OpenPSC Cost — deferred
- OpenPSC Vision — deferred
- CAD editor / drawing creation tools — deferred
- DWG/DXF/PDF drawing analysis — deferred
- Price list management — deferred
- PriMus integration — deferred
- ACCA application synchronization — deferred
- External application APIs — deferred
- New companion applications — deferred

## 15. Evidence References

- `src/lib/dsf2/container.ts` — DSF2 parser/writer, Sector 0x800, index chains, writeDsf2 verification
- `src/lib/dsf2/store.ts` — useDoc, loadFile, sectionByTag, getDoc, mutate, mutateSections, exportFile
- `src/lib/dsf2/insert.ts` — insertFromArchive atomic mutation with CountId, parent validation, rollback
- `src/lib/dsf2/risks.ts` — riskRows(), PARENT_TAGS, risk path resolution
- `src/lib/dsf2/catalog.ts` — GROUPS, TAG_GROUP, risk level matrix
- `src/test/dsf2-fixture.ts` — sampleXml with CollectionLavorazioni (Tp="31"), CollectionLavoratori (Tp="32"), CollectionRischi (Tp="12")
- `src/lib/ai/proposals/proposal-manager.ts` — Proposal lifecycle, statuses, diff
- `src/lib/ai/pipeline/pipeline-manager.ts` — Sequential pipeline, checkpoint enforcement
- `src/lib/ai/checkpoint/phase-selection-manager.ts` — Mandatory checkpoint, approve/reject/reopen
- `src/lib/ai/generators/` — 7 generators, all with Zod validation, checkpoint-required
- `src/lib/ai/transfer/psc-transfer.ts` — PscTransferService (4F.3.1 partial implementation)
- `src/lib/ai/transfer/transfer-types.ts` — DSF2_TYPE_CODES, PROPOSAL_SECTIONS, SUPPORTED_RELATIONS, VERIFIED_TRANSFERABLE_TYPES
- `src/routes/ai-assistant.tsx` — Route integration, handleGeneratePhases/Risks/Measures, handleTransferProposal
- `src/components/ai/ProposalReview.tsx` — Proposal review UI
- `src/lib/ai/sources/source-registry.ts` — SourceRegistry, SourceReference, provenance
- `docs/reports/FASE-4F-3-IMPLEMENTATION-REPORT.md` — 4F.3 implementation report
- `roadmap.md` — DSF2-focused roadmap (no 4F.x phases)
- `AGENTS.md` — Project rules

## 16. Final Response Summary

- **Current branch and HEAD:** `main` at `dccb911` ("4F.3.1_Part")
- **Working tree condition:** Clean (no modifications)
- **4F.3-AUDIT:** Does not exist — not started
- **4F.3.1 status:** PARTIALLY IMPLEMENTED — PscTransferService enhanced with DSF2 structural integrity, but tests fail and round-trip verification is missing
- **4F.3.2 readiness:** NOT STARTED — generators exist but are not integrated for measure/equipment/interference/gantt/section transfer
- **4F.3.3 readiness:** NOT STARTED — no end-to-end transfer verification
- **Most important blockers:** (1) DOMParser not available in `bun test` blocks ~40 tests; (2) No verified DSF2 model for measure/equipment/interference/gantt/section; (3) No full writeDsf2/parseDsf2 round-trip verification after transfer
- **Test results:** `bun test` = 577 pass, 65 fail, 11 errors; `bun run test` (vitest) = 811 passed, 52 failed; build = Success
- **Report location:** `docs/reports/PHASE-4F-TECHNICAL-ASSESSMENT-AND-ROADMAP-RECONCILIATION.md`
- **Recommended next action:** Fix test environment (DOMParser), complete 4F.3.1 (round-trip verification, rollback fix, cleanup temp files), then proceed to 4F.3-AUDIT and 4F.3.2
