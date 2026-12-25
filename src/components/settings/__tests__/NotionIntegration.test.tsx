import { fireEvent, screen, within } from "@solidjs/testing-library";
import { invoke } from "@tauri-apps/api/core";
import { describe, expect, it, vi } from "vitest";
import { ja } from "~/i18n/dictionaries/ja";
import { createNotionSettings } from "~/primitives/createNotionSettings";
import { renderWithI18n } from "~/test/helpers";
import type { NotionSettings } from "~/types";
import NotionIntegration from "../NotionIntegration";

const disconnected: NotionSettings = {
  enabled: false,
  token: null,
  databaseId: null,
  titleProperty: null,
};

const connected: NotionSettings = {
  enabled: true,
  token: "secret-token",
  databaseId: "db-1",
  titleProperty: "Name",
};

/** Puts the settings singleton in a known state, then installs the backend. */
async function setUp(
  settings: NotionSettings,
  handlers: Record<string, () => unknown> = {},
) {
  vi.mocked(invoke).mockReset();
  vi.mocked(invoke).mockResolvedValue(settings);
  const notion = createNotionSettings();
  await notion.load();
  await notion.update(settings);
  notion.clearError();
  vi.mocked(invoke).mockReset();
  vi.mocked(invoke).mockImplementation(async (command: string) =>
    handlers[command]?.(),
  );
  renderWithI18n(() => <NotionIntegration />);
}

const tokenField = () =>
  screen.getByLabelText(new RegExp(ja.settings.notionToken));
const databaseField = () =>
  screen.getByLabelText(new RegExp(ja.settings.notionDatabaseId));
const submitButton = () =>
  screen.getByRole("button", { name: ja.settings.notionConnectAndTest });

function openFormAndFill(token: string, databaseId: string) {
  fireEvent.click(
    screen.getByRole("button", { name: ja.settings.notionConnect }),
  );
  fireEvent.input(tokenField(), { target: { value: token } });
  fireEvent.input(databaseField(), { target: { value: databaseId } });
}

describe("NotionIntegration", () => {
  it("saves the trimmed credentials after the connection test passes", async () => {
    await setUp(disconnected, {
      notion_test_connection: () => ({
        id: "db-1",
        title: "Notes",
        titleProperty: "Name",
      }),
    });
    openFormAndFill("  secret-token ", " db-1 ");

    fireEvent.click(submitButton());

    expect(
      await screen.findByText(ja.settings.notionConnected),
    ).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith("notion_set_settings", {
      settings: connected,
    });
  });

  it("shows why the connection failed and saves nothing", async () => {
    await setUp(disconnected, {
      notion_test_connection: () => {
        throw { code: "NETWORK_ERROR", message: "Unauthorized" };
      },
    });
    openFormAndFill("wrong-token", "db-1");

    fireEvent.click(submitButton());

    expect(await screen.findByText(/Unauthorized/)).toBeInTheDocument();
    expect(invoke).not.toHaveBeenCalledWith(
      "notion_set_settings",
      expect.anything(),
    );
    expect(tokenField()).toHaveValue("wrong-token");
  });

  it("keeps the entered credentials on screen when saving them fails", async () => {
    await setUp(disconnected, {
      notion_test_connection: () => ({
        id: "db-1",
        title: "Notes",
        titleProperty: "Name",
      }),
      notion_set_settings: () => {
        throw { code: "NETWORK_ERROR", message: "disk full" };
      },
    });
    openFormAndFill("secret-token", "db-1");

    fireEvent.click(submitButton());

    expect(await screen.findByText(/disk full/)).toBeInTheDocument();
    expect(tokenField()).toHaveValue("secret-token");
    expect(databaseField()).toHaveValue("db-1");
  });

  it("requires both fields to be more than whitespace", async () => {
    await setUp(disconnected);

    openFormAndFill("secret-token", "   ");

    expect(submitButton()).toBeDisabled();
  });

  it("masks the token until the user asks to see it", async () => {
    await setUp(connected);
    fireEvent.click(
      screen.getByRole("button", { name: ja.settings.notionEditConnection }),
    );
    expect(tokenField()).toHaveAttribute("type", "password");

    fireEvent.click(
      screen.getByRole("button", { name: ja.settings.notionShowToken }),
    );

    expect(tokenField()).toHaveAttribute("type", "text");
  });

  it("clears the stored credentials only after the disconnect is confirmed", async () => {
    await setUp(connected);
    fireEvent.click(
      screen.getByRole("button", { name: ja.settings.notionDisconnect }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(invoke).not.toHaveBeenCalledWith(
      "notion_set_settings",
      expect.anything(),
    );

    fireEvent.click(
      within(dialog).getByRole("button", {
        name: ja.settings.notionDisconnect,
      }),
    );

    expect(
      await screen.findByText(ja.settings.notionNotConnected),
    ).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith("notion_set_settings", {
      settings: disconnected,
    });
  });
});
