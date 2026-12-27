import { openUrl } from "@tauri-apps/plugin-opener";
import type { DictionaryKey } from "~/i18n/types";
import { toast } from "~/lib/toast";

export function openInBrowser(
  url: string,
  t: (key: DictionaryKey) => string,
): void {
  openUrl(url).catch((e) => {
    console.error("Failed to open the browser:", e);
    toast.error(t("common.openBrowserFailedToast"));
  });
}
