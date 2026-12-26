import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { ApiError, type HealthResponse } from "../api/client";

const mockFetchHealth = vi.fn<() => Promise<HealthResponse>>();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    fetchHealth: () => mockFetchHealth(),
  };
});

function renderApp() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>,
  );
}

describe("App shell", () => {
  beforeEach(() => {
    mockFetchHealth.mockReset();
  });

  it("renders a loading state while the health check is pending", () => {
    mockFetchHealth.mockReturnValue(new Promise<HealthResponse>(() => {}));

    renderApp();

    expect(screen.getByRole("heading", { name: "Habits App" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/checking api & database status/i);
    expect(screen.getByRole("button", { name: /refresh status/i })).toBeDisabled();
  });

  it("renders healthy API and database status when fetchHealth resolves", async () => {
    mockFetchHealth.mockResolvedValue({
      status: "ok",
      version: "0.1.0",
      environment: "development",
      database: "ok",
      timestamp: "2026-12-26T12:00:00Z",
    });

    renderApp();

    expect(await screen.findByText("Healthy")).toBeInTheDocument();
    expect(screen.getByText("0.1.0")).toBeInTheDocument();
    expect(screen.getByText("development")).toBeInTheDocument();
    expect(screen.getAllByText("ok")).toHaveLength(2);
    expect(screen.getByRole("button", { name: /refresh status/i })).toBeEnabled();
  });

  it("renders an accessible error alert on failure and recovers on refresh click", async () => {
    const user = userEvent.setup();

    mockFetchHealth
      .mockRejectedValueOnce(new ApiError("Backend service is degraded (HTTP 503).", 503))
      .mockResolvedValueOnce({
        status: "ok",
        version: "0.1.0",
        environment: "development",
        database: "ok",
        timestamp: "2026-12-26T12:05:00Z",
      });

    renderApp();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/backend health check failed/i);
    expect(alert).toHaveTextContent(/backend service is degraded \(http 503\)/i);

    const refreshButton = screen.getByRole("button", { name: /refresh status/i });
    await user.click(refreshButton);

    await waitFor(() => {
      expect(screen.getByText("Healthy")).toBeInTheDocument();
    });
    expect(mockFetchHealth).toHaveBeenCalledTimes(2);
  });

  it("surfaces an error alert when the backend reports a degraded payload", async () => {
    mockFetchHealth.mockResolvedValue({
      status: "degraded",
      version: "0.1.0",
      environment: "development",
      database: "error",
      timestamp: "2026-12-26T12:10:00Z",
    });

    renderApp();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/backend reported a degraded status/i);
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
  });
});
