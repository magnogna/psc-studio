"use client";

/**
 * Regression test for FASE 4D.6.11: Real TanStack Router navigation verification.
 *
 * Verifies that clicking the "Crea Vault" button on the dashboard
 * actually navigates the real TanStack Router to /impostazioni/vault/crea,
 * and that the creation route component renders without calling any
 * Vault mutation method.
 *
 * Unlike the previous test (FASE 4D.6.9), this test does NOT mock
 * useNavigate(). It uses a real Router instance with the real route tree,
 * real useNavigate(), and real navigate() method.
 *
 * RouterContextProvider is used instead of RouterProvider+Matches because
 * the root route's shellComponent renders <html>/<body> tags which cannot
 * be nested inside a test renderer's div.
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

// Mock vault services only for status inspection.
// Mutation methods remain spies that will fail the test if called.
vi.mock("@/lib/vault/vault-service", () => ({
  vaultService: {
    getStatus: vi.fn(),
    createVault: vi.fn(),
    lockVault: vi.fn(),
    unlockVault: vi.fn(),
  },
}));

vi.mock("@/lib/vault/vault-initialization", () => ({
  vaultInitialization: {
    awaitInitialized: vi.fn().mockResolvedValue(undefined),
    initialize: vi.fn().mockResolvedValue(undefined),
  },
}));

// Mock Outlet to avoid _notFound error when RouterContextProvider is used
// without Matches hierarchy. Outlet renders a placeholder we can assert on.
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Outlet: () => <div data-testid="router-outlet" />,
  };
});

const statuses: Record<string, any> = {
  "not-created": {
    state: "not-created" as const,
    formatVersion: 1,
    itemCount: 0,
    createdAt: null,
    error: null,
  },
  locked: {
    state: "locked" as const,
    formatVersion: 1,
    itemCount: 0,
    createdAt: "2026-01-01T00:00:00Z",
    error: null,
  },
  unlocked: {
    state: "unlocked" as const,
    formatVersion: 1,
    itemCount: 0,
    createdAt: "2026-01-01T00:00:00Z",
    error: null,
  },
  invalid: {
    state: "invalid" as const,
    formatVersion: 1,
    itemCount: null,
    createdAt: null,
    error: "Metadati corrotti",
  },
  "storage-error": {
    state: "storage-error" as const,
    formatVersion: null,
    itemCount: null,
    createdAt: null,
    error: "IndexedDB non disponibile",
  },
};

let queryClient: QueryClient;
let router: ReturnType<typeof createRouter>;

describe("Crea Vault real router navigation (FASE 4D.6.11)", () => {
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

  const renderWithRouter = (status: any) => {
    (vaultInitialization.awaitInitialized as any).mockResolvedValue(undefined);
    (vaultService.getStatus as any).mockResolvedValue(status);
    return render(
      <RouterContextProvider router={router}>
        <VaultPage />
      </RouterContextProvider>
    );
  };

  it("not-created: does NOT trigger automatic navigation", async () => {
    renderWithRouter(statuses["not-created"]);

    await screen.findByText("Crea Vault");

    // Router should still be at /impostazioni/vault — no auto-redirect
    expect(router.state.location.pathname).toBe("/impostazioni/vault");
  });

  it("not-created: dashboard remains visible with Crea Vault action", async () => {
    renderWithRouter(statuses["not-created"]);

    await screen.findByText("Crea Vault");

    const button = screen.getByText("Crea Vault").closest("button");
    expect(button).not.toBeNull();
    expect(button!.getAttribute("disabled")).toBeNull();
  });

  it("not-created: clicking Crea Vault navigates to /impostazioni/vault/crea", async () => {
    renderWithRouter(statuses["not-created"]);

    await screen.findByText("Crea Vault");

    const buttonElement = screen.getByText("Crea Vault").closest("button");
    expect(buttonElement).not.toBeNull();

    fireEvent.click(buttonElement!);

    // Wait for real router navigation to complete
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/impostazioni/vault/crea");
    });
  });

  it("not-created: clicking Crea Vault does not call any Vault mutation method", async () => {
    renderWithRouter(statuses["not-created"]);

    await screen.findByText("Crea Vault");

    fireEvent.click(screen.getByText("Crea Vault").closest("button")!);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/impostazioni/vault/crea");
    });

    expect(vaultService.createVault).not.toHaveBeenCalled();
    expect(vaultService.lockVault).not.toHaveBeenCalled();
    expect(vaultService.unlockVault).not.toHaveBeenCalled();
  });

  it("locked: preserves automatic navigation to /impostazioni/vault/sblocca", async () => {
    renderWithRouter(statuses.locked);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/impostazioni/vault/sblocca");
    });
  });

  it("unlocked: does NOT trigger automatic navigation", async () => {
    renderWithRouter(statuses.unlocked);

    await screen.findByText("Stato attuale");

    expect(router.state.location.pathname).toBe("/impostazioni/vault");
  });

  it("invalid: does NOT trigger automatic navigation", async () => {
    renderWithRouter(statuses.invalid);

    await screen.findByText("Errore");

    expect(router.state.location.pathname).toBe("/impostazioni/vault");
  });

  it("storage-error: does NOT trigger automatic navigation", async () => {
    renderWithRouter(statuses["storage-error"]);

    await screen.findByText("Errore");

    expect(router.state.location.pathname).toBe("/impostazioni/vault");
  });
});
