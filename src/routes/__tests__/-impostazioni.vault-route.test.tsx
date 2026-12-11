"use client";

/**
 * Regression test for FASE 4D.6.12: Vault child route rendering.
 *
 * Verifies that:
 * - At /impostazioni/vault (no child route), the dashboard renders.
 * - At /impostazioni/vault/crea (child route active), the dashboard does NOT render
 *   and <Outlet /> is rendered instead (so the creation page can mount via Matches).
 * - At /impostazioni/vault/sblocca, locked state redirects to unlock page.
 * - At /impostazioni/vault (unlocked), dashboard remains.
 * - No Vault mutation method is called during rendering.
 *
 * Outlet is mocked to render a placeholder since full RouterProvider+Matches
 * stack cannot be used in jsdom due to RootShell rendering <html> tags.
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

// Mock Outlet to avoid the _notFound error when RouterContextProvider is used
// without Matches hierarchy. Outlet renders a placeholder we can assert on.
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
};

let queryClient: QueryClient;
let router: ReturnType<typeof createRouter>;

describe("Vault child route rendering (FASE 4D.6.12)", () => {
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

  it("vault: dashboard visible at /impostazioni/vault (no child route)", async () => {
    renderWithRouter(statuses["not-created"], "/impostazioni/vault");

    await screen.findByText("Sicurezza del Vault");
    await screen.findByText("Crea Vault");
    expect(router.state.location.pathname).toBe("/impostazioni/vault");
    expect(screen.queryByTestId("router-outlet")).not.toBeInTheDocument();
  });

  it("crea: dashboard NOT shown at /impostazioni/vault/crea (child route active)", async () => {
    renderWithRouter(statuses["not-created"], "/impostazioni/vault/crea");

    // Dashboard content should NOT be visible when child route is active
    await waitFor(() => {
      expect(screen.queryByText("Sicurezza del Vault")).not.toBeInTheDocument();
    });

    // Outlet placeholder should be rendered (child route will mount here)
    await waitFor(() => {
      expect(screen.getByTestId("router-outlet")).toBeInTheDocument();
    });

    expect(router.state.location.pathname).toBe("/impostazioni/vault/crea");
  });

  it("crea: no Vault mutation method called during rendering", async () => {
    renderWithRouter(statuses["not-created"], "/impostazioni/vault/crea");

    await waitFor(() => {
      expect(screen.getByTestId("router-outlet")).toBeInTheDocument();
    });

    expect(vaultService.createVault).not.toHaveBeenCalled();
    expect(vaultService.lockVault).not.toHaveBeenCalled();
    expect(vaultService.unlockVault).not.toHaveBeenCalled();
  });

  it("sblocca: locked state navigates to /impostazioni/vault/sblocca", async () => {
    renderWithRouter(statuses.locked, "/impostazioni/vault");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/impostazioni/vault/sblocca");
    });
  });

  it("unlocked: dashboard remains at /impostazioni/vault", async () => {
    renderWithRouter(statuses.unlocked, "/impostazioni/vault");

    await screen.findByText("Stato attuale");
    expect(router.state.location.pathname).toBe("/impostazioni/vault");
  });

  it("clicking Crea Vault calls navigate with correct destination", async () => {
    renderWithRouter(statuses["not-created"], "/impostazioni/vault");

    await screen.findByText("Crea Vault");

    const buttonElement = screen.getByText("Crea Vault").closest("button");
    expect(buttonElement).not.toBeNull();

    fireEvent.click(buttonElement!);

    // Navigation call should have been made to /impostazioni/vault/crea
    expect(router.state.location.pathname).toBe("/impostazioni/vault/crea");
  });
});
