import { open } from "@tauri-apps/plugin-dialog";
import type { DictionaryKey } from "~/i18n/types";
import { AUDIO_EXTENSIONS } from "~/lib/constants";
import { toast } from "~/lib/toast";

/** Resolves to null when nothing was picked or the dialog failed, which it reports. */
export function pickAudio<T extends boolean>(
  multiple: T,
  t: (key: DictionaryKey) => string,
) {
  return open({
    multiple,
    title: t("dialog.openAudioTitle"),
    filters: [{ name: t("dialog.audioFilter"), extensions: AUDIO_EXTENSIONS }],
  }).catch((e) => {
    console.error("Failed to open the file dialog:", e);
    toast.error(t("dialog.openFailedToast"));
    return null;
  });
}
