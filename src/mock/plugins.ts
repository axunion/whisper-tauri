import type { State } from "./state";

interface MessageArgs {
  message: string;
  buttons?: string | { ok: string; cancel?: string };
}

/** Effects that leave the app are only written to the console. */
function report(effect: string, detail: string): null {
  console.info(`[mock backend] ${effect}: ${detail}`);
  return null;
}

const done = () => null;

/** Commands of the Tauri plugins and core APIs that the app calls. */
export function createPlugins(state: State) {
  return {
    "plugin:app|version": () => "0.1.0",

    "plugin:window|show": done,
    "plugin:window|center": done,
    "plugin:window|set_size": done,
    "plugin:window|set_min_size": done,
    "plugin:window|is_focused": () => document.hasFocus(),
    "plugin:window|destroy": () => report("closed the window", "main"),

    "plugin:store|load": () => 1,
    "plugin:store|get": ({ key }: { key: string }) => [
      state.settings[key],
      key in state.settings,
    ],
    "plugin:store|set": ({ key, value }: { key: string; value: unknown }) => {
      state.settings[key] = value;
      return null;
    },
    "plugin:store|save": done,

    "plugin:dialog|open": ({ options }: { options: { multiple?: boolean } }) =>
      options.multiple
        ? ["/mock/企画会議.mp3", "/mock/講義 第2回.m4a"]
        : "/mock/企画会議.mp3",
    "plugin:dialog|save": ({
      options,
    }: {
      options: { defaultPath?: string };
    }) => `/mock/${options.defaultPath ?? "untitled"}`,
    // The browser's own dialog, so that a person or a browser tool answers it.
    "plugin:dialog|message": ({ message, buttons }: MessageArgs) => {
      const custom = typeof buttons === "object" ? buttons : undefined;
      return window.confirm(message)
        ? (custom?.ok ?? "Ok")
        : (custom?.cancel ?? "Cancel");
    },

    "plugin:fs|copy_file": ({ toPath }: { toPath: string }) =>
      report("copied a file to", toPath),
    // The contents travel as raw bytes, and the path in a header the mocked
    // IPC does not pass on.
    "plugin:fs|write_text_file": (data: Uint8Array) =>
      report("wrote a text file", new TextDecoder().decode(data)),
    "plugin:clipboard-manager|write_text": ({ text }: { text: string }) =>
      report("copied to the clipboard", text),
    "plugin:opener|open_url": ({ url }: { url: string }) =>
      report("opened in the browser", url),
  };
}
