import { fireEvent, screen } from "@solidjs/testing-library";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { describe, expect, it, vi } from "vitest";
import { ja } from "~/i18n/dictionaries/ja";
import { toast } from "~/lib/toast";
import { renderWithI18n } from "~/test/helpers";
import UpdateCheck from "../UpdateCheck";

vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));

vi.mock("~/lib/toast", () => ({ toast: { error: vi.fn() } }));

describe("UpdateCheck", () => {
  it("tells the user when the releases page could not be opened", async () => {
    vi.mocked(invoke).mockResolvedValue("v99.0.0");
    vi.mocked(openUrl).mockRejectedValue("no browser");
    renderWithI18n(() => <UpdateCheck />);
    fireEvent.click(
      screen.getByRole("button", { name: ja.settings.appUpdateCheck }),
    );

    fireEvent.click(
      await screen.findByRole("button", {
        name: ja.settings.appUpdateOpenReleases,
      }),
    );

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        ja.common.openBrowserFailedToast,
      ),
    );
  });
});
