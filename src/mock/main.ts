/**
 * Entry point of `pnpm dev:mock`: runs the UI in a plain browser against an
 * in-memory backend, for looking at screens and driving them with a browser
 * tool. `vite.config.ts` loads this ahead of the app in that mode only, so it
 * never reaches a build.
 *
 * Everything resets on page load. The URL picks the starting point:
 * - `?scenario=ready` (default), `empty` (set up, no history), or `onboarding`
 * - `?lang=en`
 * - `?fail=<command>[:<ErrorCode>],...` makes commands fail, named as on the
 *   wire: `transcribe_audio:TRANSCRIPTION_ERROR`, `plugin:dialog|open`
 *
 * While running, `window.mockBackend` can `fail` and `restore` commands and
 * `emit` events, such as a file drop:
 * `emit("tauri://drag-drop", { paths: ["/a.mp3"], position: { x: 0, y: 0 } })`
 */
import { installMockBackend, parseMockOptions } from "./install";

try {
  window.mockBackend = installMockBackend(
    parseMockOptions(window.location.search),
  );
} catch (e) {
  // Without a backend the app would still render, and pass for the setup wizard.
  document.body.textContent = String(e);
  throw e;
}
