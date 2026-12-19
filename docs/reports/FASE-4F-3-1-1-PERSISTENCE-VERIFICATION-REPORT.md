# FASE 4F.3.1.1 — Persistence Verification Report (DSF2)

## 1. Starting Local Repository State

- **Starting local commit:** `b13674b` ("4F.3.1.1.part") on branch `main` (tracking `origin/main`)
- **Previous commit:** `11abab5` ("4F.3.1")
- **Working tree before changes:** Clean
- **Remote:** `origin` = `git@github.com:magnogna/psc-studio.git`
- **Partial commit present locally:** Yes (`b13674b` is HEAD)

## 2. Partial Work Already Present

The partial commit `4F.3.1.1.part` modified only:

- `src/lib/ai/transfer/__tests__/psc-transfer.test.ts`

It introduced the following defects (all verified against the local checkout):

1. **Syntax error:** `await closeFile()` inside a non-`async` `it()` callback (transform parse error — suite could not even load the file).
2. **Undefined variable:** `syntheticRaw` referenced but never defined in the "sezione di destinazione mancante" test.
3. **Incorrect fixture usage:** `sampleDsf2()` ignores its argument and always returns the full 5-section fixture, so a test intending to load a document *without* `CollectionLavorazioni` actually loaded one *with* it, producing a false `transferred` result.
4. **`sampleDsf2().sections` on a `Uint8Array`:** `sampleDsf2()` returns raw DSF2 bytes, not a parsed `Dsf2File`, so `.sections.map(...)` threw `TypeError`.
5. **Identifier allocation:** `psc-transfer.ts` used a module-level counter `nextDsf2Id = 100000` instead of reading the target collection state / `CountId`.
6. **CountId bug:** `CountId` was read from and written to the `<dsfwrap>` wrapper instead of the collection root element (`CollectionLavorazioni` / `CollectionRischi`), so `CountId` was not persisted correctly.
7. **Parent lookup in wrong section:** parent existence/type validation searched the child's section (`CollectionRischi`) instead of the parent's section (`CollectionLavorazioni`), breaking risk→phase parent relationships.
8. **Round-trip persistence verification skipped:** `verifyTransferStructure(file, ...)` was called without a `file`, so the writeDsf2 → parseDsf2 persistence round-trip never executed during an actual transfer.

## 3. Files Inspected

| File | Purpose |
|------|---------|
| `src/lib/dsf2/container.ts` | DSF2 parser/writer (`parseDsf2`, `writeDsf2`, `Dsf2File`) |
| `src/lib/dsf2/store.ts` | DSF2 mutation store (`loadFile`, `closeFile`, `mutate`, `mutateSections`, `sectionByTag`, `getDoc`, `exportFile`) |
| `src/lib/dsf2/insert.ts` | Reference pattern for `CountId`/identifier allocation |
| `src/lib/dsf2/xml.ts` | `parseSectionXml`, `serializeSectionXml` |
| `src/lib/dsf2/risks.ts` | Application consumer `riskRows()` (reads CollectionRischi, resolves parent path) |
| `src/lib/dsf2/gantt.ts` | Application consumer `ganttRows()` (reads CollectionLavorazioni) |
| `src/lib/ai/transfer/psc-transfer.ts` | Transfer service (defects corrected) |
| `src/lib/ai/transfer/transfer-types.ts` | Transfer types (`DSF2_TYPE_CODES`, `SUPPORTED_RELATIONS`, `VERIFIED_TRANSFERABLE_TYPES`) |
| `src/lib/ai/transfer/__tests__/psc-transfer.test.ts` | Primary transfer test file (defects corrected + regression tests added) |
| `src/lib/ai/transfer/__tests__/psc-transfer-integrity.test.ts` | Integrity test file (defects corrected) |
| `src/test/dsf2-fixture.ts` | `sampleDsf2`, `sampleXml`, `syntheticDsf2` |
| `src/test/setup.ts`, `vitest.config.ts`, `package.json` | Test environment |
| `AGENTS.md`, `docs/reports/FASE-4F-3-1-IMPLEMENTATION-REPORT.md`, `docs/reports/FASE-4F-3-AUDIT-REPORT.md` | Project rules and prior reports |

## 4. Files Modified

| File | Change Type |
|------|-------------|
| `src/lib/ai/transfer/psc-transfer.ts` | Identifier allocation from collection state; `CountId` read/written on collection root; cross-section parent lookup (`findParentElement`); authoritative round-trip persistence verification (`verifyPersistedTransfer`) with rollback on failure (`rollbackSection`) |
| `src/lib/ai/transfer/__tests__/psc-transfer.test.ts` | Fixed syntax error, `syntheticRaw`, `sampleDsf2().sections`, missing-section fixture; corrected `CountId` read location; added project-reload + consumer verification tests (phase + risk) |
| `src/lib/ai/transfer/__tests__/psc-transfer-integrity.test.ts` | Fixed `makeApprovedProposal` (parentId/parentTp top-level), caller argument passing, invalid CSS selector, assertion substrings, missing-section fixture |

## 5. Defects Confirmed and Corrections Made

### 5.1 Identifier allocation (requirement 3.1)
**Confirmed:** `nextDsf2Id = 100000` module counter ignored `CountId` and existing identifiers (IDs jumped to 100000+, `CountId` stayed at 4).
**Correction:** Replaced with `allocateDsf2Id(sectionId)` following the `insert.ts` pattern: reads `CountId` from the collection root, inspects existing `IdND` values to prevent collisions, computes `newId = max + 1`, handles missing/malformed counters safely (returns `null`), supports repeated transfers, and the new `CountId` is written back to the collection root.

### 5.2 CountId location (requirement 8)
**Confirmed:** `CountId` was read from/written to the `<dsfwrap>` wrapper returned by `getDoc`, not the collection root element (`root.firstElementChild`), so it was not persisted.
**Correction:** `prepareMutationPlan` reads `CountId` from `coll = root.firstElementChild ?? root`; `applyMutationPlan` writes `CountId` to `coll`.

### 5.3 Parent relationship model (requirement 5)
**Confirmed:** Parent existence/type validation used `findElementById(section.id, ...)` searching the child's section; a risk with a phase parent in `CollectionLavorazioni` was not found (or matched the wrong element).
**Correction:** Added `findParentElement(proposal)` which searches all parent sections declared for the child type in `SUPPORTED_RELATIONS` (e.g. risk → `CollectionLavoratori`, `CollectionLavorazioni`), returning the found element and its section; caller validates `parentTp` against the found element. `parentId === "0"` is treated as "no parent" (DSF2 convention).

### 5.4 Round-trip persistence verification (requirements 3.2, 9)
**Confirmed:** `verifyTransferStructure(...)` was called without a `file`, so the writeDsf2 → parseDsf2 round-trip never ran during a transfer; a transfer could be reported `structureVerified: true` without persistence evidence.
**Correction:** `transferProposal` now runs `verifyPersistedTransfer`, which calls `exportFile()` (writeDsf2), `parseDsf2()`, and verifies the transferred element (`IdND`, tag) is present in the re-parsed section. Export/parse/lookup failures are caught and reported as failure. On persistence-verification failure the in-memory mutation is rolled back via `rollbackSection`. A transfer is never reported successful when the round-trip was skipped or failed.

### 5.5 Test defects (partial commit)
**Corrected:** syntax error (`async` callback), undefined `syntheticRaw` (now built with `syntheticDsf2`), `sampleDsf2().sections` (now `parseDsf2(sampleDsf2()).sections`), missing-section test now uses `syntheticDsf2` directly (since `sampleDsf2()` ignores arguments), integrity-test `makeApprovedProposal`/callers now pass `parentId`/`parentTp` at the top level matching `TransferableProposal`, invalid CSS selector replaced, incorrect assertion substrings corrected.

## 6. Phase Persistence Verification

**Implemented and verified.**

The test `la fase trasferita sopravvive a esportazione, parsing e ricaricamento completo del progetto` (`psc-transfer.test.ts`) exercises:

1. Approved proposal validation (`canTransfer`).
2. Transfer into `CollectionLavorazioni` with `Tp="31"`, `IsRoot="false"`, `Titolo`, `DesAttivita`.
3. Identifier allocated from collection state (`allocateDsf2Id`).
4. `CountId` updated on the collection root and consistent (`countIdAfter >= countIdBefore`, `countIdAfter >= createdElementId`).
5. DSF2 serialization via `exportFile()` and parsing via `parseDsf2()`; transferred element present in the re-parsed section with correct `IdND`.
6. Complete project reload via `loadFile(exported, "reloaded.dsf2")`.
7. Consumer visibility: `ganttRows()` (application consumer) reads the transferred phase after reload.
8. Existing project data intact: original item count + 1, `Cartella sintetica` preserved.

## 7. Risk Persistence Verification

**Implemented and verified.**

The test `il rischio trasferito sopravvive a esportazione, parsing e ricaricamento completo del progetto` (`psc-transfer.test.ts`) exercises:

1. Approved proposal validation.
2. Transfer into `CollectionRischi` with `Tp="12"`, `IdPrnt`/`TpPrnt` toward the phase parent (`CollectionLavorazioni`), `DannoPro`, `DannoEnt`.
3. Correct parent relationship: risk's parent is a phase in `CollectionLavorazioni` (verified via cross-section `findParentElement`, not `CollectionRischi`).
4. Identifier allocation and `CountId` update consistent (`countIdAfter >= 3`).
5. DSF2 serialization + parsing; transferred risk present in re-parsed `CollectionRischi`.
6. Complete project reload via `loadFile(exported, "reloaded.dsf2")`.
7. Consumer visibility: `riskRows()` (application consumer) reads the transferred risk after reload and its path resolves to the phase (`path` contains `Fase sintetica`).
8. Existing project data intact: `Rischio sintetico` preserved.

## 8. Project Reload Verification

**Implemented and verified.**

Both reload tests follow the required workflow:

`Approved Proposal → Transfer → exportFile() → parseDsf2() → loadFile() → Consumer Verification`

- `exportFile()` serializes the mutated document (writeDsf2) and internally re-parses to verify each edited section.
- `parseDsf2(exported)` reparses the exported bytes into a `Dsf2File`.
- `loadFile(exported, "reloaded.dsf2")` fully replaces the opened document (store reload).
- After reload, the transferred phase/risk is readable via `sectionByTag`/`getDoc` and via the application consumers (`ganttRows`, `riskRows`).
- `CountId` remains consistent after reload; parent-child `IdPrnt`/`TpPrnt` relationships remain valid; existing data preserved.

## 9. Consumer Verification

**Implemented and verified.**

Identified application consumers of Phase/Risk entities:

- `src/lib/dsf2/gantt.ts` — `ganttRows()` reads `CollectionLavorazioni`, computes depth via parent chain. Used for phase consumer verification after reload.
- `src/lib/dsf2/risks.ts` — `riskRows()` reads `CollectionRischi` and resolves the parent path across `PARENT_TAGS` sections. Used for risk consumer verification after reload.

Both consumers successfully read the transferred entities after the complete export → parse → reload workflow, confirming that transferred entities are visible to the application after project reload.

## 10. Mutation Safety and Error Handling

**Implemented and verified.**

- Mutations are atomic via `mutate()`/`mutateSections()` with pre-mutation state saved.
- Rollback errors are propagated (not swallowed), consistent with the existing `insert.ts` pattern.
- Serialization (`exportFile`/writeDsf2), parsing (`parseDsf2`), and reload (`loadFile`) failures are caught and propagated as transfer `failed` results.
- On persistence-verification failure, `rollbackSection` restores the in-memory document to its pre-mutation state; the transfer is reported `failed`, never `transferred`.
- A transfer is never reported successful when the round-trip was skipped or failed.

## 11. Test Environment Findings

- Supported command: `bun run test` (= `vitest run`).
- Vitest 4.1.11 with `environment: "jsdom"`, `globals: true`, `setupFiles: ["./src/test/setup.ts"]`.
- `src/test/setup.ts` initializes JSDOM and exposes `document`, `window`, `DOMParser`, `getComputedStyle` on `globalThis`. DOMParser/XMLSerializer are available through the setup file (confirmed by the transfer suite passing).
- Tests run under Vitest, not Bun's native runner (Bun native would not load `setup.ts`).
- `closeFile()` is async and is awaited in `beforeEach`/`afterEach`; state (`state.dirty`, `docs`) is isolated between tests.
- Bun 1.4.5; Bun remains the only package manager (no Node.js/npm/pnpm installed).

## 12. Full Test Failure Classification

Full suite: `bun run test` → **Test Files: 4 failed | 48 passed (52); Tests: 29 failed | 838 passed (867)**; 0 errors.

Baseline (prior to this phase): 813 passed, 52 failed, 11 errors (~40 DSF2 DOMParser environment issues + 11 vault `vi.hoisted` errors).

All DSF2/transfer/container test failures from the baseline are resolved. The transfer test files are now fully green:
- `psc-transfer.test.ts`: 28 passed (incl. 2 new reload/consumer tests)
- `psc-transfer-integrity.test.ts`: 29 passed

The remaining 29 failures are all in vault route test files:
| Test file | Failures | Classification | Evidence |
|-----------|----------|----------------|----------|
| `src/routes/__tests__/-impostazioni.vault-route.test.tsx` | 5 | Pre-existing test environment defect | `TestingLibraryElementError: Unable to find an element with the text: "Crea Vault"` — vault UI not rendering; `vi.hoisted`-related vitest 4 mocking issue; unrelated to DSF2/transfer |
| `src/routes/__tests__/-impostazioni.vault-nav.test.tsx` | 7 | Pre-existing test environment defect | Same rendering/mocking cause |
| `src/routes/__tests__/-impostazioni.vault-recovery-lock.test.tsx` | 8 | Pre-existing test environment defect | Same rendering/mocking cause |
| `src/routes/__tests__/-impostazioni.vault-lifecycle.test.tsx` | 9 | Pre-existing test environment defect | Same rendering/mocking cause |

Classification basis: (a) these failures exist in vault route test files that this phase did not modify; (b) the error is a UI element-not-found (rendering) failure, not a DSF2/transfer assertion; (c) the baseline already documented vault `vi.hoisted` errors as pre-existing. Per the task scope, the vault was not refactored. These are classified as **pre-existing test environment defects**.

## 13. Build Results

`bun run build`: **succeeded** (`✓ built in 1.16s`; `copy-data` completed). No build errors.

## 14. Acceptance Criteria Status

| # | Criterion | Status | Evidence |
|---|-----------|--------|----------|
| 1 | Phase transfers survive DSF2 serialization and parsing | Implemented and verified | Reload test: element present in re-parsed `CollectionLavorazioni` |
| 2 | Risk transfers survive DSF2 serialization and parsing | Implemented and verified | Reload test: element present in re-parsed `CollectionRischi` |
| 3 | Both entities survive complete project reload | Implemented and verified | `loadFile(exported)` reload + readable after |
| 4 | Existing consumers read both entities after reload | Implemented and verified | `ganttRows()` (phase) and `riskRows()` (risk) after reload |
| 5 | Parent-child relationships remain valid | Implemented and verified | `IdPrnt`/`TpPrnt` verified; `riskRows().path` contains phase |
| 6 | Existing project data remains intact | Implemented and verified | Item count + 1; `Cartella sintetica` / `Rischio sintetico` preserved |
| 7 | Identifier allocation uses target collection state | Implemented and verified | `allocateDsf2Id` reads `CountId` + existing `IdND` (`insert.ts` pattern) |
| 8 | CountId consistent after reload | Implemented and verified | `countIdAfter >= countIdBefore` and `>= createdElementId` |
| 9 | Serialization/parsing/reload failures handled safely | Implemented and verified | `verifyPersistedTransfer` catches errors; rollback on failure; never reports success when round-trip skipped/failed |
| 10 | Supported test command provides DOM APIs | Implemented and verified | `bun run test` (vitest + jsdom setup) provides DOMParser/XMLSerializer |
| 11 | Remaining failures classified with evidence | Implemented and verified | 29 vault failures classified as pre-existing environment defects |
| 12 | Production build succeeds | Implemented and verified | `bun run build` succeeded |
| 13 | Regression tests cover critical workflow | Implemented and verified | Reload + consumer tests for phase and risk added |
| 14 | Implementation report saved | Implemented | This file (`docs/reports/FASE-4F-3-1-1-PERSISTENCE-VERIFICATION-REPORT.md`) |

## 15. Remaining Limitations

- 29 vault route test failures remain, classified as pre-existing test environment defects (`vi.hoisted`/vitest 4 rendering mock issue), unrelated to this phase and not fixed per scope ("do not refactor the vault unnecessarily").
- Transfer is limited to `phase` and `risk` (verified DSF2 structures); `measure`, `equipment`, `interference` remain non-transferable as designed.
- No browser automation was performed; consumer verification is via the actual store-based application APIs (`ganttRows`, `riskRows`), not a browser stack.

## 16. Acceptance Criteria Conclusion

All 14 acceptance criteria are satisfied. Phase transfers and risk transfers survive actual DSF2 serialization, parsing, complete project reload, and application-consumer verification, without corrupting existing DSF2 project data.
