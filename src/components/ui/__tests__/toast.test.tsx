import { fireEvent, screen } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";
import { renderWithI18n } from "~/test/helpers";
import { showToast, Toaster } from "../toast";

describe("showToast", () => {
  it("shows the title and description", async () => {
    renderWithI18n(() => <Toaster />);

    showToast({ title: "保存しました", description: "meeting.txt" });

    expect(await screen.findByText("保存しました")).toBeInTheDocument();
    expect(screen.getByText("meeting.txt")).toBeInTheDocument();
  });

  it("runs an action and dismisses the toast it belongs to", async () => {
    const onClick = vi.fn();
    renderWithI18n(() => <Toaster />);
    showToast({ title: "送信しました", actions: [{ label: "開く", onClick }] });

    fireEvent.click(await screen.findByRole("button", { name: "開く" }));

    expect(onClick).toHaveBeenCalledTimes(1);
    await vi.waitFor(() =>
      expect(screen.queryByText("送信しました")).not.toBeInTheDocument(),
    );
  });
});
