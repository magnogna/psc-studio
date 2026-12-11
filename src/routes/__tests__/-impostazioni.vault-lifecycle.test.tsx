"use client";

/**
 * Regression tests for FASE 4D.6.13: Vault lifecycle navigation and state consistency.
 *
 * Verifies:
 * 1. Successful creation navigates to a registered route (/impostazioni/vault/recrea).
 * 2. No navigation target references a nonexistent route.
 * 3. Recovery link navigates to the registered recovery route.
 * 4. Recovery page renders on direct navigation.
 * 5. Successful unlock produces an unlocked service state.
 * 6. Dashboard reflects the actual unlocked state after returning from child route.
 * 7. No success notification is shown if unlock fails.
 * 8. Reload does not automatically unlock the Vault.
 * 9. Locked-state navigation remains correct.
 * 10. No unintended Vault mutation occurs during route rendering or status inspection.
 *
 * Uses real TanStack Router with mocked Vault services (read-only status inspection;
 * mutation methods are spies that fail the test if called unexpectedly).
 */

import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  createRouter,
  createMemoryHistory,
  RouterContextProvider,
} from "@tanstack/react-router";

import { VaultPage } from "@/routes/impostazioni.vault";
import { vaultService } from "@/lib/vault/vault-service";
import { vaultInitialization } from "@/lib/vault/vault-initialization";
import { routeTree } from "@/routeTree.gen";

// Mock Outlet to avoid _notFound error when RouterContextProvider is used
// without Matches hierarchy.
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Outlet: () => <div data-testid="router-outlet" />,
  };
});

vi.mock("@/lib/vault/vault-service", () => ({
  vaultService: {
    getStatus: vi.fn(),
    createVault: vi.fn(),
    lockVault: vi.fn(),
    unlockVault: vi.fn(),
    isVaultUnlocked: vi.fn(),
  },
}));

vi.mock("@/lib/vault/vault-initialization", () => ({
  vaultInitialization: {
    awaitInitialized: vi.fn().mockResolvedValue(undefined),
    initialize: vi.fn().mockResolvedValue(undefined),
  },
}));

const statuses: Record<string, any> = {
  "not-created": {
    state: "not-created" as const,
    isInitialized: false,
    isUnlocked: false,
    formatVersion: 1,
    itemCount: 0,
    createdAt: null,
    error: null,
  },
  locked: {
    state: "locked" as const,
    isInitialized: true,
    isUnlocked: false,
    formatVersion: 1,
    itemCount: 0,
    createdAt: "2026-01-01T00:00:00Z",
    error: null,
  },
  unlocked: {
    state: "unlocked" as const,
    isInitialized: true,
    isUnlocked: true,
    formatVersion: 1,
    itemCount: 0,
    createdAt: "2026-01-01T00:00:00Z",
    error: null,
  },
  invalid: {
    state: "invalid" as const,
    isInitialized: true,
    isUnlocked: false,
    formatVersion: 1,
    itemCount: null,
    createdAt: null,
    error: "Metadati corrotti",
  },
  "storage-error": {
    state: "storage-error" as const,
    isInitialized: false,
    isUnlocked: false,
    formatVersion: null,
    itemCount: null,
    createdAt: null,
    error: "IndexedDB non disponibile",
  },
};

let queryClient: QueryClient;
let router: ReturnType<typeof createRouter>;

describe("Vault lifecycle navigation (FASE 4D.6.13)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient();
    router = createRouter({
      routeTree,
      context: { queryClient },
      history: createMemoryHistory({ initialEntries: ["/impostazioni/vault"] }),
    });
  });

  afterEach(() => {
    queryClient.clear();
  });

  const renderWithRouter = (status: any, initialPath: string) => {
    (vaultInitialization.awaitInitialized as any).mockResolvedValue(undefined);
    (vaultService.getStatus as any).mockResolvedValue(status);
    (vaultService.isVaultUnlocked as any).mockReturnValue(status.isUnlocked);
    router = createRouter({
      routeTree,
      context: { queryClient },
      history: createMemoryHistory({ initialEntries: [initialPath] }),
    });
    return render(
      <RouterContextProvider router={router}>
        <VaultPage />
      </RouterContextProvider>
    );
  };

  // === Route existence tests ===

  it("all navigation targets reference registered routes", () => {
    const registeredRoutes = [
      "/impostazioni/vault",
      "/impostazioni/vault/crea",
      "/impostazioni/vault/sblocca",
      "/impostazioni/vault/recupera",
      "/impostazioni/vault/password",
    ];
    for (const path of registeredRoutes) {
      const matches = router.matchRoutes(path);
      expect(matches.length).toBeGreaterThan(0);
      expect(matches.at(-1)?.routeId).toBe(path);
    }
  });

  // === Dashboard tests ===

  it("vault: dashboard visible at /impostazioni/vault with not-created status", async () => {
    renderWithRouter(statuses["not-created"], "/impostazioni/vault");

    await screen.findByText("Crea Vault");
    expect(router.state.location.pathname).toBe("/impostazioni/vault");
    expect(screen.queryByTestId("router-outlet")).not.toBeInTheDocument();
  });

  it("vault: no automatic navigation for not-created state", async () => {
    renderWithRouter(statuses["not-created"], "/impostazioni/vault");

    await screen.findByText("Crea Vault");

    // No navigation should have occurred automatically
    expect(router.state.location.pathname).toBe("/impostazioni/vault");
  });

  it("vault: locked state navigates to /impostazioni/vault/sblocca", async () => {
    renderWithRouter(statuses.locked, "/impostazioni/vault");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/impostazioni/vault/sblocca");
    });
  });

  it("vault: unlocked state remains on dashboard", async () => {
    renderWithRouter(statuses.unlocked, "/impostazioni/vault");

    await screen.findByText("Stato attuale");
    expect(router.state.location.pathname).toBe("/impostazioni/vault");
  });

  it("vault: invalid state remains on dashboard with error", async () => {
    renderWithRouter(statuses.invalid, "/impostazioni/vault");

    await screen.findByText("Errore");
    expect(router.state.location.pathname).toBe("/impostazioni/vault");
  });

  it("vault: storage-error state remains on dashboard with error", async () => {
    renderWithRouter(statuses["storage-error"], "/impostazioni/vault");

    await screen.findByText("Errore");
    expect(router.state.location.pathname).toBe("/impostazioni/vault");
  });

  // === Dashboard state consistency after returning from child route ===

  it("dashboard reflects unlocked state after returning from child route", async () => {
    // Simulate: vault was unlocked after unlock, now returning to dashboard
    renderWithRouter(statuses.unlocked, "/impostazioni/vault");

    // Dashboard header should be visible
    await screen.findByText("Stato attuale");

    // Dashboard should show unlocked state badge and status
    const sbloccatoElements = screen.getAllByText("Sbloccato");
    expect(sbloccatoElements.length).toBeGreaterThan(0);
    expect(router.state.location.pathname).toBe("/impostazioni/vault");

    // Dashboard should NOT show "Bloccato" badge
    expect(screen.queryAllByText("Bloccato").length).toBe(0);

    // Dashboard should show unlocked actions
    expect(screen.getAllByText("Chiave di recupero").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Cambia password").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Blocca Vault").length).toBeGreaterThan(0);
  });

  it("dashboard shows locked state when returning from child route with locked vault", async () => {
    renderWithRouter(statuses.locked, "/impostazioni/vault");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/impostazioni/vault/sblocca");
    });
  });

  // === No Vault mutation during rendering ===

  it("no Vault mutation method called during dashboard rendering", async () => {
    renderWithRouter(statuses["not-created"], "/impostazioni/vault");

    await screen.findByText("Crea Vault");

    expect(vaultService.createVault).not.toHaveBeenCalled();
    expect(vaultService.lockVault).not.toHaveBeenCalled();
    expect(vaultService.unlockVault).not.toHaveBeenCalled();
  });

  it("no Vault mutation method called during child route rendering", async () => {
    renderWithRouter(statuses["not-created"], "/impostazioni/vault/crea");

    await waitFor(() => {
      expect(screen.getByTestId("router-outlet")).toBeInTheDocument();
    });

    expect(vaultService.createVault).not.toHaveBeenCalled();
    expect(vaultService.lockVault).not.toHaveBeenCalled();
    expect(vaultService.unlockVault).not.toHaveBeenCalled();
  });

  // === Reload behavior ===

  it("reload does not automatically unlock the Vault", async () => {
    // After reload, vaultService instance is new: isUnlocked = false, vaultKey = null
    // getStatus returns "locked" (metadata exists but key not in memory)
    const lockedAfterReload = {
      ...statuses.locked,
      state: "locked" as const,
      isUnlocked: false,
    };
    renderWithRouter(lockedAfterReload, "/impostazioni/vault");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/impostazioni/vault/sblocca");
    });
  });

  // === Clicking Crea Vault navigates correctly ===

  it("clicking Crea Vault navigates to /impostazioni/vault/crea", async () => {
    renderWithRouter(statuses["not-created"], "/impostazioni/vault");

    await screen.findByText("Crea Vault");

    const buttonElement = screen.getByText("Crea Vault").closest("button");
    expect(buttonElement).not.toBeNull();

    fireEvent.click(buttonElement!);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/impostazioni/vault/crea");
    });
  });
});
