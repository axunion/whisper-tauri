import { MemoryRouter, Route } from "@solidjs/router";
import { fireEvent, screen } from "@solidjs/testing-library";
import { open } from "@tauri-apps/plugin-dialog";
import { describe, expect, it, vi } from "vitest";
import { ja } from "~/i18n/dictionaries/ja";
import { toast } from "~/lib/toast";
import { renderWithI18n } from "~/test/helpers";
import { Dashboard } from "../Dashboard";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(() => Promise.resolve([])),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn(() => Promise.resolve(null)),
}));

vi.mock("~/lib/toast", () => ({ toast: { error: vi.fn() } }));

function renderWithRouter() {
  return renderWithI18n(() => (
    <MemoryRouter>
      <Route path="/" component={Dashboard} />
    </MemoryRouter>
  ));
}

describe("Dashboard", () => {
  it("shows QuickActions cards", () => {
    renderWithRouter();
    expect(screen.getByText(ja.dashboard.quickActionFile)).toBeInTheDocument();
    expect(
      screen.getByText(ja.dashboard.quickActionRecord),
    ).toBeInTheDocument();
  });

  it("hides Recent Activity when no history entries", () => {
    renderWithRouter();
    expect(
      screen.queryByText(ja.dashboard.recentActivity),
    ).not.toBeInTheDocument();
  });

  it("tells the user when the file dialog could not be opened", async () => {
    vi.mocked(open).mockRejectedValueOnce("dialog.open not allowed");
    renderWithRouter();

    fireEvent.click(screen.getByText(ja.dashboard.quickActionFile));

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(ja.dialog.openFailedToast),
    );
  });
});
