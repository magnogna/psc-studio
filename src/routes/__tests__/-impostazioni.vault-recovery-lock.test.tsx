"use client";

/**
 * Regression test for FASE 4D.6.14: Recovery route rendering and Vault lock action.
 *
 * Verifies:
 * - Direct navigation to /impostazioni/vault/recupera renders the recovery page.
 * - Recovery page renders without invoking recovery/restore mutation methods.
 * - Dashboard recovery action navigates to the recovery page.
 * - Lock button handler has access to a valid navigation function.
 * - Successful lock invokes mocked lock service exactly once.
 * - Successful lock navigates to /impostazioni/vault/sblocca.
 * - Success notification is displayed only after successful locking.
 * - Failed locking does not navigate as if successful.
 * - Failed locking displays an Italian error.
 *
 * Uses real TanStack Router with mocked Vault services.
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
import { RecoveryKeyPage } from "@/routes/impostazioni.vault.recupera";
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

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
  Toaster: () => null,
}));

import { toast } from "sonner";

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

describe("Recovery route rendering (FASE 4D.6.14)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient();
    router = createRouter({
      routeTree,
      context: { queryClient },
      history: createMemoryHistory({ initialEntries: ["/impostazioni/vault/recupera"] }),
    });
  });

  afterEach(() => {
    queryClient.clear();
  });

  const renderWithRouter = (status: any, initialPath: string) => {
    (vaultInitialization.awaitInitialized as any).mockResolvedValue(undefined);
    (vaultService.getStatus as any).mockResolvedValue(status);
    (vaultService.isVaultUnlocked as any).mockReturnValue(status.state === "unlocked");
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

  it("recovery route is registered in route tree", () => {
    const matches = router.matchRoutes("/impostazioni/vault/recupera");
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.at(-1)?.routeId).toBe("/impostazioni/vault/recupera");
  });

  it("recovery route renders Outlet at /impostazioni/vault/recupera", async () => {
    renderWithRouter(statuses.unlocked, "/impostazioni/vault/recupera");

    // VaultPage renders <Outlet /> for child routes
    await waitFor(() => {
      expect(screen.getByTestId("router-outlet")).toBeInTheDocument();
    });

    // Router location should be /impostazioni/vault/recupera
    expect(router.state.location.pathname).toBe("/impostazioni/vault/recupera");
  });

  it("recovery page component renders directly", async () => {
    (vaultInitialization.awaitInitialized as any).mockResolvedValue(undefined);
    (vaultService.isVaultUnlocked as any).mockReturnValue(true);

    render(
      <RouterContextProvider router={router}>
        <RecoveryKeyPage />
      </RouterContextProvider>
    );

    // Recovery page heading should appear
    await waitFor(() => {
      expect(screen.getByText(/Chiave di recupero|Recupero accesso/)).toBeInTheDocument();
    });
  });

  it("recovery page renders recovery form fields", async () => {
    (vaultInitialization.awaitInitialized as any).mockResolvedValue(undefined);
    (vaultService.isVaultUnlocked as any).mockReturnValue(false);

    render(
      <RouterContextProvider router={router}>
        <RecoveryKeyPage />
      </RouterContextProvider>
    );

    // Recovery page heading should appear after initialization
    await screen.findByText("Recupero accesso");

    // Recovery key input field should be present (matched by placeholder)
    expect(screen.getByPlaceholderText(/Incolla qui/)).toBeInTheDocument();

    // Recovery password field should be present
    expect(screen.getByPlaceholderText(/Password usata/)).toBeInTheDocument();
  });

  it("recovery route does not invoke recovery/restore mutation methods", async () => {
    renderWithRouter(statuses.unlocked, "/impostazioni/vault/recupera");

    await waitFor(() => {
      expect(screen.getByTestId("router-outlet")).toBeInTheDocument();
    });

    // No vault mutation methods should be called during rendering
    expect(vaultService.lockVault).not.toHaveBeenCalled();
    expect(vaultService.unlockVault).not.toHaveBeenCalled();
    expect(vaultService.createVault).not.toHaveBeenCalled();
  });

  it("dashboard recovery action navigates to /impostazioni/vault/recupera", async () => {
    renderWithRouter(statuses.unlocked, "/impostazioni/vault");

    // Click the "Chiave di recupero" button (the one in Azioni disponibili)
    await screen.findByRole("button", { name: /Chiave di recupero/ });
    fireEvent.click(screen.getByRole("button", { name: /Chiave di recupero/ }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/impostazioni/vault/recupera");
    });
  });
});

describe("Lock action (FASE 4D.6.14)", () => {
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
    (vaultService.isVaultUnlocked as any).mockReturnValue(status.state === "unlocked");
    return render(
      <RouterContextProvider router={router}>
        <VaultPage />
      </RouterContextProvider>
    );
  };

  it("lock button has access to navigation function", async () => {
    renderWithRouter(statuses.unlocked);

    await screen.findByText("Blocca Vault");

    // The button should be clickable without throwing "navigate is not defined"
    const buttons = screen.getAllByText("Blocca Vault");
    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons[0]).not.toBeDisabled();
  });

  it("successful lock invokes lockVault exactly once and navigates to /sblocca", async () => {
    (vaultService.lockVault as any).mockResolvedValue(undefined);

    renderWithRouter(statuses.unlocked);

    await screen.findByText("Blocca Vault");
    fireEvent.click(screen.getAllByText("Blocca Vault")[0]);

    await waitFor(() => {
      expect(vaultService.lockVault).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/impostazioni/vault/sblocca");
    });

    // Success notification should be shown
    expect(toast.success).toHaveBeenCalledWith("Vault bloccato", {
      description: "La chiave del Vault è stata rimossa dalla memoria.",
    });
  });

  it("failed lock does not navigate and shows Italian error", async () => {
    const lockError = new Error("Impossibile bloccare il Vault.");
    (vaultService.lockVault as any).mockRejectedValue(lockError);

    renderWithRouter(statuses.unlocked);

    await screen.findByText("Blocca Vault");
    fireEvent.click(screen.getAllByText("Blocca Vault")[0]);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        "Impossibile bloccare il Vault",
        expect.objectContaining({ description: "Impossibile bloccare il Vault." })
      );
    });

    // Router should NOT navigate to /sblocca on failure
    expect(router.state.location.pathname).toBe("/impostazioni/vault");

    // No success notification on failure
    expect(toast.success).not.toHaveBeenCalled();
  });
});
