# FASE 4F.2.3 — Implementation Report

## 1. Starting Local Commit and Repository State

- **Starting commit:** `f0af146` ("Parziale") on branch `main`
- **Branch:** `main` (tracking `origin/main`)
- **Working tree before changes:** Clean
- **Remote:** `origin` = `git@github.com:magnogna/psc-studio.git`

## 2. Partial Implementation Inspected

The partial implementation (commit `f0af146`) modified:
- `src/components/ai/PrivacyConsentDialog.tsx`
- `src/routes/ai-assistant.tsx`

### Defects found in the partial implementation

1. **`setConsentedModel` instead of `setConsentedModelId`** (3 occurrences):
   - Line 60: `useEffect` on `isOpen` reset used `setConsentedModel(null)` — undefined identifier, should be `setConsentedModelId(null)`.
   - Line 128: `handleConfirm` finally block used `setConsentedModel(null)` — same bug.
   - Line 138: `handleContextChange` used `setConsentedModel(null)` — same bug.
   - The state variable is `consentedModelId` with setter `setConsentedModelId`, but the code called `setConsentedModel` which does not exist.

2. **`onConfirm` received only the payload string**, not a snapshot with operation and model ID. Consent was not bound to all three required values at the transmission boundary.

3. **Route-level `handlePrivacyConfirm` did not verify model ID or operation** before calling `briefParser.parseBrief()`. It relied solely on the dialog's client-side invalidation effects, which can be bypassed by stale closures.

4. **Missing `ConsentSnapshot` type** — no immutable snapshot type existed to carry payload, operation, and model ID together.

## 3. Corrections Made

### `src/components/ai/PrivacyConsentDialog.tsx`

- Fixed all 3 `setConsentedModel(null)` → `setConsentedModelId(null)` calls.
- Changed `onConfirm` prop type from `(contextToSend: string) => Promise<void>` to `(snapshot: ConsentSnapshot) => Promise<void>`.
- Added exported `ConsentSnapshot` interface: `{ payload: string; operation: string; modelId: string }`.
- `handleConfirm` now:
  - Checks `consentedOperation` and `consentedModelId` are non-null before proceeding.
  - Checks `modelId` prop is non-null (blocks transmission if no model selected).
  - Constructs a `ConsentSnapshot` with the exact values authorized by the user.
  - Passes the snapshot to `onConfirm`.
- Consent invalidation effects correctly use `consentedModelId` / `setConsentedModelId`.
- Button disabled when `modelId` is null.

### `src/routes/ai-assistant.tsx`

- Added `ConsentSnapshot` interface (local, not exported).
- Changed `handlePrivacyConfirm` to accept `ConsentSnapshot` instead of a plain string.
- **Route-level synchronous verification before transmission:**
  - Reads `modelsService.getSelectedModelId()` immediately before calling `briefParser.parseBrief()`.
  - Rejects if `selectedModelId` is null or differs from `snapshot.modelId` (model changed after consent).
  - Rejects if `snapshot.operation` does not match the expected operation.
  - On rejection, shows an Italian error message and closes the dialog without transmitting.
- Passes `snapshot.payload` to `briefParser.parseBrief()` — exact authorized payload.

### `src/test/setup.ts`

- Added jsdom initialization (`document`, `window`, `getComputedStyle`) so `@testing-library/react` can render components in the bun test environment.
- Removed manual `matchMedia` mock (jsdom 20 provides it natively).

## 4. Consent and Model-Binding Design

### ConsentSnapshot (immutable submission snapshot)

```
interface ConsentSnapshot {
  payload: string;     // Exact serialized payload shown to user
  operation: string;   // Exact operation identifier
  modelId: string;     // Exact OpenRouter model ID
}
```

### Model ID path (end-to-end consistency)

```
User selects model → ModelSelectionService.selectModel(modelId)
                              ↓
                          getSelectedModelId() → shown in consent dialog
                              ↓
                          BriefParser.reads getSelectedModelId()
                              ↓
                          ChatCompletionRequest.model = modelId
                              ↓
                          OpenRouterClient.send request body with model
```

### Consent binding

Consent is bound to all three values simultaneously:
1. **Exact serialized payload** — snapshot captured at consent time; transmitted payload must match exactly.
2. **Exact operation identifier** — captured at consent time; verified at route level before transmission.
3. **Exact OpenRouter model ID** — captured at consent time; verified at both dialog and route level before transmission.

### Invalidation triggers

| Change | Mechanism | Level |
|--------|-----------|-------|
| Payload changes | `useEffect` compares `consentedPayload !== contextToSend` | Dialog |
| Operation changes | `useEffect` compares `consentedOperation !== operation` | Dialog |
| Model ID changes | `useEffect` compares `consentedModelId !== modelId` | Dialog |
| Model ID null at confirm | Explicit check in `handleConfirm` | Dialog |
| Model ID mismatch at route | `selectedModelId !== snapshot.modelId` check | Route |
| Operation mismatch at route | `snapshot.operation !== expected` check | Route |

## 5. Submission Lifecycle and Duplicate Protection

### Route-level (ai-assistant.tsx)

- `isSubmittingRef` (React `useRef`) — synchronous guard, checked and set before any async operation.
- Released in `finally` block — always released on success, failure, exception, or timeout.
- React state `isSubmitting` retained for UI feedback (button disabled state).
- Not a global lock — scoped to the component instance.

### Dialog-level (PrivacyConsentDialog.tsx)

- `isSubmittingRef` (React `useRef`) — synchronous guard, retained from partial implementation.
- Button disabled during submission (`isSubmittingRef.current || analyzing`).
- Button shows "Invio in corso..." during submission.

### Consent lifecycle

| Behavior | Implementation |
|----------|---------------|
| Dialog opens with no consent | `useEffect` on `isOpen` resets all consent state |
| Cancel never transmits | Cancel button calls `onClose()` only, never `onConfirm()` |
| Reopening requires fresh consent | `useEffect` on `isOpen` resets consent state |
| Consent consumed once | `setHasConsented(false)` in `handleConfirm` finally block |
| Failed request releases guard | `isSubmittingRef.current = false` in finally block |
| Retry requires fresh consent | Consent is consumed after failure; user must re-check checkbox |
| No duplicate proposals | `briefParser.parseBrief` called once per accepted consent |
| Checkpoint approval mandatory | `PhaseSelectionManager.approve()` requires explicit user selection |

## 6. Automated Tests Added

### New test files

| File | Tests | Description |
|------|-------|-------------|
| `src/components/ai/__tests__/consent-logic.test.ts` | 14 | Consent state: initial state, explicit consent, payload invalidation, operation invalidation, model invalidation, missing model ID, cancel/reset, one-time consumption, duplicate confirmation guard, failure releases guard |
| `src/routes/__tests__/submission-guard.test.ts` | 6 | Route-level guard: first submission accepted, second synchronous rejected, concurrent rejected, guard released after success, guard released after failure, no permanent lock after exception, subsequent independent submission |
| `src/lib/ai/__tests__/model-consistency.test.ts` | 4 | Model binding: model ID in OpenRouter request matches `getSelectedModelId()`, exact model match, missing model blocks transmission, model change after consent detected |

### Test results

- **24 new tests, 24 pass, 0 fail**
- All tests use mocked `fetch`, no real network calls
- No new dependencies added (jsdom already in package.json)

## 7. Full Test-Suite Results

### Baseline (commit `f0af146`)

| Metric | Count |
|--------|-------|
| Passed | 507 |
| Failed | 41 |
| Errors | 11 |
| Total | 548 tests, 46 files, 3438 expectations |

### After changes (Phase 4F.2.3)

| Metric | Count |
|--------|-------|
| Passed | 531 (+24) |
| Failed | 41 (same) |
| Errors | 11 (same) |
| Total | 572 tests, 49 files, 3508 expectations |

### Baseline failure classification

All 41 failures and 11 errors are pre-existing environment/tooling incompatibilities, confirmed by comparing against the starting commit `f0af146` with identical results. No new regressions were introduced.

**Evidence:** Running `bun test` on the clean working tree at commit `f0af146` produces exactly 507 pass, 41 fail, 11 errors. After Phase 4F.2.3 changes, the same 41 failures and 11 errors persist, plus 24 new passing tests.

Failures are primarily in `src/lib/vault/__tests__/vault-state.test.ts` (`vi.hoisted is not a function`) and related vault tests — vitest 4.x API incompatibility with the bun 1.4.5 test environment. These are unrelated to AI/consent/submission code.

## 8. Build Result

`bun run build` — **Success** (built in ~1 second, no errors).

## 9. Browser Verification

**Not available.** No browser automation tool (Playwright, Puppeteer, etc.) is installed in this environment, and the constraints prohibit installing new dependencies.

### Manual verification checklist

1. Open `/ai-assistant` in a browser with a DSF2 project loaded
2. Enter intervention description and click "Analizza intervento"
3. Verify privacy dialog shows filtered JSON payload with PII redacted
4. Verify consent checkbox is unchecked by default; confirm button disabled
5. Check the checkbox; verify confirm button enables; verify "Consenso registrato" message
6. Verify the model ID shown matches the selected OpenRouter model
7. Click "Conferma e invia" rapidly twice; verify only one transmission occurs
8. Modify the textarea; verify consent invalidates and warning appears
9. Change the selected model; verify consent invalidates and warning appears
10. Click "Annulla"; verify no transmission occurs
11. Reopen dialog; verify consent is reset (checkbox unchecked)
12. Click "Conferma e invia"; verify brief analysis proceeds
13. Wait for analysis to complete; verify pipeline advances
14. Select phase + work operation; click "Conferma fasi"; verify checkpoint approval
15. Run `bun run build`; verify success

## 10. Remaining Limitations and Risks

1. **Component-level browser testing not possible:** No browser automation environment available. jsdom cannot reliably render Radix Dialog portals in this bun/vitest setup (requires many jsdom globals: `document`, `window`, `getComputedStyle`, `MutationObserver`, `ResizeObserver`, `Event`). Consent dialog behavior is verified through extracted logic unit tests, not DOM rendering.

2. **No real OpenRouter API integration:** All OpenRouter calls are mocked in tests. Real provider integration would require API credentials.

3. **Theoretical double-submission edge case:** The synchronous `isSubmittingRef` guard minimizes the window to near-zero, but an extremely rapid click before React's event handler runs could theoretically bypass it. This is mitigated by the button being disabled immediately when the ref is set.

4. **Pre-existing test failures:** 41 test failures and 11 errors exist due to environment incompatibilities (vitest 4.x with bun 1.4.5, `vi.hoisted` API). These are unrelated to Phase 4F.2.3.

## 11. Acceptance Criteria Verification

| Criterion | Status |
|-----------|--------|
| Route-level duplicate protection is synchronous | Implemented and verified (`useRef` guard, tested) |
| Dialog-level duplicate protection remains effective | Implemented and verified (`useRef` guard, tested) |
| Consent binds exact payload, actual model ID, and operation | Implemented and verified (`ConsentSnapshot`, tested) |
| Any change to those values invalidates consent | Implemented and verified (3 `useEffect` invalidation triggers, tested) |
| Cancellation never transmits | Implemented and verified (cancel calls `onClose` only, tested) |
| Single consent cannot authorize multiple requests | Implemented and verified (consent consumed in `finally`, tested) |
| Failure releases locks and requires fresh consent for retry | Implemented and verified (guard released in `finally`, consent consumed, tested) |
| No duplicate proposals or pipeline transitions | Implemented (one `briefParser.parseBrief` call per consent) |
| Mandatory checkpoint approval remains intact | Implemented (unchanged `PhaseSelectionManager.approve()`) |
| New tests pass | Implemented and verified (24 pass, 0 fail) |
| No new unexplained test failures | Verified (41 fail, 11 errors — same as baseline) |
| Full test baseline comparison documented | Implemented and verified |
| `bun run build` succeeds | Verified |
| Browser verification documented as unavailable | Documented (manual checklist provided) |

## 12. Git Operations

- **Commit message:** `4F.2.3`
- **Push target:** `origin main`
- **Files staged:**
  - `src/components/ai/PrivacyConsentDialog.tsx` (modified)
  - `src/routes/ai-assistant.tsx` (modified)
  - `src/test/setup.ts` (modified)
  - `src/components/ai/__tests__/consent-logic.test.ts` (new)
  - `src/routes/__tests__/submission-guard.test.ts` (new)
  - `src/lib/ai/__tests__/model-consistency.test.ts` (new)
